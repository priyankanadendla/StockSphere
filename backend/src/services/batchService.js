const db = require('../db');
const { ValidationError, NotFoundError, ConflictError, mapDatabaseError } = require('../utils/errors');

function isDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}
function getBatchOrThrow(id) {
  const batch = db.prepare(`
    SELECT b.*, p.sku, p.name AS product_name, s.name AS supplier_name, w.name AS warehouse_name
    FROM product_batches b
    JOIN products p ON p.id=b.product_id
    LEFT JOIN suppliers s ON s.id=b.supplier_id
    LEFT JOIN warehouses w ON w.id=b.warehouse_id
    WHERE b.id=?
  `).get(Number(id));
  if (!batch) throw new NotFoundError('Batch not found');
  return batch;
}
function listBatches(options = {}) {
  const days = options.expiringInDays === undefined ? 30 : Number(options.expiringInDays);
  if (!Number.isInteger(days) || days < 0 || days > 365) throw new ValidationError('expiringInDays must be between 0 and 365');
  const status = String(options.status || '').toUpperCase();
  if (status && !['ACTIVE','EXPIRING_SOON','EXPIRED','DEPLETED','UNKNOWN'].includes(status)) {
    throw new ValidationError('Invalid batch status filter');
  }
  const params = { days };
  const conditions = [];
  if (options.warehouse_id !== undefined) {
    const warehouseId = Number(options.warehouse_id);
    if (!Number.isSafeInteger(warehouseId) || warehouseId <= 0) throw new ValidationError('Invalid warehouse_id');
    conditions.push('b.warehouse_id=@warehouseId');
    params.warehouseId = warehouseId;
  }
  if (options.product_id !== undefined) {
    const productId = Number(options.product_id);
    if (!Number.isSafeInteger(productId) || productId <= 0) throw new ValidationError('Invalid product_id');
    conditions.push('b.product_id=@productId');
    params.productId = productId;
  }
  if (status === 'DEPLETED') conditions.push('b.quantity_available=0');
  if (status === 'UNKNOWN') conditions.push('b.quantity_available>0 AND b.expiry_date IS NULL');
  if (status === 'EXPIRED') conditions.push("b.quantity_available>0 AND b.expiry_date < date('now')");
  if (status === 'EXPIRING_SOON') conditions.push("b.quantity_available>0 AND b.expiry_date >= date('now') AND b.expiry_date <= date('now', '+' || @days || ' days')");
  if (status === 'ACTIVE') conditions.push("b.quantity_available>0 AND b.expiry_date IS NOT NULL AND b.expiry_date > date('now', '+' || @days || ' days')");
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const batches = db.prepare(`
    SELECT b.*, p.sku, p.name AS product_name, s.name AS supplier_name, w.name AS warehouse_name,
      CASE
        WHEN b.quantity_available=0 THEN 'DEPLETED'
        WHEN b.expiry_date IS NULL THEN 'UNKNOWN'
        WHEN b.expiry_date < date('now') THEN 'EXPIRED'
        WHEN b.expiry_date <= date('now', '+' || @days || ' days') THEN 'EXPIRING_SOON'
        ELSE 'ACTIVE'
      END AS expiry_status
    FROM product_batches b
    JOIN products p ON p.id=b.product_id
    LEFT JOIN suppliers s ON s.id=b.supplier_id
    LEFT JOIN warehouses w ON w.id=b.warehouse_id
    ${where}
    ORDER BY CASE WHEN b.expiry_date IS NULL THEN 1 ELSE 0 END, b.expiry_date, p.name, b.batch_number
  `).all(params);
  const summary = db.prepare(`
    SELECT COUNT(*) AS total_batches,
      COALESCE(SUM(CASE WHEN b.quantity_available>0 AND b.expiry_date < date('now') THEN 1 ELSE 0 END),0) AS expired_batches,
      COALESCE(SUM(CASE WHEN b.quantity_available>0 AND b.expiry_date >= date('now') AND b.expiry_date <= date('now', '+' || @days || ' days') THEN 1 ELSE 0 END),0) AS expiring_soon_batches,
      COALESCE(SUM(b.quantity_available),0) AS units_in_batches
    FROM product_batches b
    ${where}
  `).get(params);
  return { batches, summary, expiringInDays: days };
}
function receiveBatch(payload = {}) {
  const productId = Number(payload.product_id);
  const batchNumber = String(payload.batch_number || '').trim();
  const quantity = Number(payload.quantity);
  const expiryDate = payload.expiry_date;
  const manufactureDate = payload.manufacture_date || null;
  const supplierId = payload.supplier_id ? Number(payload.supplier_id) : null;
  const warehouseId = payload.warehouse_id === undefined ? 1 : Number(payload.warehouse_id);
  const unitCost = Number(payload.unit_cost ?? 0);
  if (!Number.isSafeInteger(productId) || productId <= 0) throw new ValidationError('A valid product_id is required');
  if (!Number.isSafeInteger(warehouseId) || warehouseId <= 0 || !db.prepare('SELECT id FROM warehouses WHERE id=? AND is_active=1').get(warehouseId)) throw new ValidationError('A valid active warehouse_id is required');
  if (!batchNumber || batchNumber.length > 80) throw new ValidationError('Batch number is required and must be 80 characters or fewer');
  if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new ValidationError('Received quantity must be a positive whole number');
  if (!isDate(expiryDate) || expiryDate < new Date().toISOString().slice(0,10)) throw new ValidationError('A valid non-expired expiry_date (YYYY-MM-DD) is required');
  if (manufactureDate && (!isDate(manufactureDate) || manufactureDate > expiryDate)) throw new ValidationError('manufacture_date must be a valid date no later than expiry_date');
  if (!Number.isFinite(unitCost) || unitCost < 0) throw new ValidationError('unit_cost must be a non-negative number');
  const product = db.prepare('SELECT id FROM products WHERE id=?').get(productId);
  if (!product) throw new NotFoundError('Product not found');
  const run = db.transaction(() => {
    const result = db.prepare(`
      INSERT INTO product_batches(product_id,batch_number,quantity_received,quantity_available,manufacture_date,expiry_date,supplier_id,unit_cost,warehouse_id)
      VALUES(?,?,?,?,?,?,?,?,?)
    `).run(productId,batchNumber,quantity,quantity,manufactureDate,expiryDate,supplierId,unitCost,warehouseId);
    db.prepare('UPDATE products SET quantity=quantity+?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(quantity,productId);
    db.prepare('INSERT INTO stock_movements(product_id,change_amount,reason,note) VALUES(?,?,?,?)')
      .run(productId,quantity,'Batch receipt',`Batch ${batchNumber} received`);
    return Number(result.lastInsertRowid);
  });
  try { return getBatchOrThrow(run()); }
  catch (err) {
    const mapped = mapDatabaseError(err, { unique: 'This batch number already exists for the product', foreignKey: 'Referenced supplier does not exist' });
    if (mapped) throw mapped;
    throw err;
  }
}
function issueBatch(rawId, payload = {}) {
  const id = Number(rawId);
  const quantity = Number(payload.quantity);
  if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new ValidationError('Issue quantity must be a positive whole number');
  const batch = getBatchOrThrow(id);
  if (batch.expiry_date && batch.expiry_date < new Date().toISOString().slice(0,10)) {
    throw new ConflictError('Expired stock cannot be issued');
  }
  if (quantity > batch.quantity_available) throw new ValidationError('Issue quantity exceeds available quantity in this batch');
  const run = db.transaction(() => {
    db.prepare('UPDATE product_batches SET quantity_available=quantity_available-?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
      .run(quantity,id);
    db.prepare('UPDATE products SET quantity=quantity-?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
      .run(quantity,batch.product_id);
    db.prepare('INSERT INTO stock_movements(product_id,change_amount,reason,note) VALUES(?,?,?,?)')
      .run(batch.product_id,-quantity,'Batch issue',`Batch ${batch.batch_number}: ${String(payload.note || 'Stock issued').slice(0,400)}`);
  });
  run();
  return getBatchOrThrow(id);
}
function disposeBatch(rawId, payload = {}) {
  const id = Number(rawId);
  const quantity = Number(payload.quantity);
  const reason = String(payload.reason || '').toUpperCase();
  if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new ValidationError('Disposal quantity must be a positive whole number');
  if (!['EXPIRED','DAMAGED','RECALLED'].includes(reason)) throw new ValidationError('reason must be EXPIRED, DAMAGED or RECALLED');
  const batch = getBatchOrThrow(id);
  if (quantity > batch.quantity_available) throw new ValidationError('Disposal quantity exceeds available batch quantity');
  if (reason === 'EXPIRED' && (!batch.expiry_date || batch.expiry_date >= new Date().toISOString().slice(0,10))) {
    throw new ConflictError('Only stock past its expiry date can be disposed as EXPIRED');
  }
  const run = db.transaction(() => {
    db.prepare('UPDATE product_batches SET quantity_available=quantity_available-?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
      .run(quantity,id);
    db.prepare('UPDATE products SET quantity=quantity-?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
      .run(quantity,batch.product_id);
    db.prepare('INSERT INTO stock_movements(product_id,change_amount,reason,note) VALUES(?,?,?,?)')
      .run(batch.product_id,-quantity,`Batch disposal: ${reason}`,`Batch ${batch.batch_number}: ${String(payload.note || '').slice(0,400)}`);
  });
  run();
  return getBatchOrThrow(id);
}
module.exports = { listBatches, getBatchOrThrow, receiveBatch, issueBatch, disposeBatch };
