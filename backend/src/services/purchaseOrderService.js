const db = require('../db');
const { ValidationError, NotFoundError, ConflictError, mapDatabaseError } = require('../utils/errors');

const STATUSES = ['DRAFT', 'SENT', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'];

function getOrderOrThrow(rawId) {
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) throw new ValidationError('Invalid purchase order ID');
  const order = db.prepare(`
    SELECT po.*, s.name AS supplier_name, s.company AS supplier_company
    FROM purchase_orders po JOIN suppliers s ON s.id=po.supplier_id WHERE po.id=?
  `).get(id);
  if (!order) throw new NotFoundError('Purchase order not found');
  const items = db.prepare(`
    SELECT * FROM purchase_order_items WHERE purchase_order_id=? ORDER BY id
  `).all(id);
  return { ...order, items };
}

function normalizeItems(items) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 200) {
    throw new ValidationError('A purchase order must contain between 1 and 200 line items');
  }
  const seen = new Set();
  return items.map((item) => {
    const productId = Number(item.product_id);
    const quantity = Number(item.quantity_ordered);
    const unitCost = Number(item.unit_cost);
    if (!Number.isSafeInteger(productId) || productId <= 0) throw new ValidationError('Each line requires a valid product_id');
    if (seen.has(productId)) throw new ValidationError('A product can only appear once in a purchase order');
    seen.add(productId);
    if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new ValidationError('Ordered quantities must be positive whole numbers');
    if (!Number.isFinite(unitCost) || unitCost < 0 || unitCost > 1000000000) throw new ValidationError('Unit cost must be a non-negative valid amount');
    const product = db.prepare('SELECT id, sku, name FROM products WHERE id=?').get(productId);
    if (!product) throw new NotFoundError('A purchase order product was not found');
    return { ...product, product_id: productId, quantity_ordered: quantity, unit_cost: unitCost, line_total: Number((quantity * unitCost).toFixed(2)) };
  });
}

function insertItems(orderId, items) {
  const insert = db.prepare(`
    INSERT INTO purchase_order_items(
      purchase_order_id, product_id, product_sku, product_name,
      quantity_ordered, unit_cost, line_total
    ) VALUES(?,?,?,?,?,?,?)
  `);
  for (const item of items) {
    insert.run(orderId, item.product_id, item.sku, item.name, item.quantity_ordered, item.unit_cost, item.line_total);
  }
  const subtotal = Number(items.reduce((sum, item) => sum + item.line_total, 0).toFixed(2));
  db.prepare('UPDATE purchase_orders SET subtotal=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(subtotal, orderId);
}

function listPurchaseOrders(options = {}) {
  const status = String(options.status || '').toUpperCase();
  if (status && !STATUSES.includes(status)) throw new ValidationError('Invalid purchase order status');
  const supplierId = options.supplier_id === undefined ? null : Number(options.supplier_id);
  if (supplierId !== null && (!Number.isSafeInteger(supplierId) || supplierId <= 0)) throw new ValidationError('Invalid supplier_id');
  const conditions = [];
  const params = [];
  if (status) { conditions.push('po.status=?'); params.push(status); }
  if (supplierId !== null) { conditions.push('po.supplier_id=?'); params.push(supplierId); }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const orders = db.prepare(`
    SELECT po.*, s.name AS supplier_name,
      COUNT(poi.id) AS line_count,
      COALESCE(SUM(poi.quantity_ordered),0) AS units_ordered
    FROM purchase_orders po JOIN suppliers s ON s.id=po.supplier_id
    LEFT JOIN purchase_order_items poi ON poi.purchase_order_id=po.id
    ${where}
    GROUP BY po.id ORDER BY po.id DESC
  `).all(...params);
  return { purchaseOrders: orders };
}

function createPurchaseOrder(payload = {}) {
  const supplierId = Number(payload.supplier_id);
  if (!Number.isSafeInteger(supplierId) || supplierId <= 0) throw new ValidationError('A valid supplier_id is required');
  if (!db.prepare('SELECT id FROM suppliers WHERE id=?').get(supplierId)) throw new NotFoundError('Supplier not found');
  const items = normalizeItems(payload.items);
  const expectedDate = payload.expected_date || null;
  if (expectedDate && (!/^\d{4}-\d{2}-\d{2}$/.test(expectedDate) || Number.isNaN(Date.parse(expectedDate)) || new Date(expectedDate).toISOString().slice(0,10) !== expectedDate)) {
    throw new ValidationError('expected_date must use YYYY-MM-DD');
  }
  const run = db.transaction(() => {
    const date = new Date().toISOString().slice(0,10).replace(/-/g,'');
    const count = db.prepare("SELECT COUNT(*) AS n FROM purchase_orders WHERE po_number LIKE ?").get(`PO-${date}-%`).n + 1;
    const poNumber = `PO-${date}-${String(count).padStart(4,'0')}`;
    const result = db.prepare(`
      INSERT INTO purchase_orders(po_number,supplier_id,expected_date,notes)
      VALUES(?,?,?,?)
    `).run(poNumber, supplierId, expectedDate, String(payload.notes || '').slice(0,2000));
    insertItems(Number(result.lastInsertRowid), items);
    return Number(result.lastInsertRowid);
  });
  try { return getOrderOrThrow(run()); }
  catch (err) {
    const mapped = mapDatabaseError(err, { unique: 'Purchase order number already exists', foreignKey: 'Referenced supplier or product does not exist' });
    if (mapped) throw mapped;
    throw err;
  }
}

function updateDraftPurchaseOrder(rawId, payload = {}) {
  const current = getOrderOrThrow(rawId);
  if (current.status !== 'DRAFT') throw new ConflictError('Only draft purchase orders can be edited');
  const supplierId = payload.supplier_id === undefined ? current.supplier_id : Number(payload.supplier_id);
  if (!Number.isSafeInteger(supplierId) || supplierId <= 0 || !db.prepare('SELECT id FROM suppliers WHERE id=?').get(supplierId)) {
    throw new ValidationError('A valid supplier_id is required');
  }
  const items = payload.items === undefined
    ? current.items.map(item => ({ product_id:item.product_id, quantity_ordered:item.quantity_ordered, unit_cost:item.unit_cost, sku:item.product_sku, name:item.product_name, line_total:item.line_total }))
    : normalizeItems(payload.items);
  const expectedDate = payload.expected_date === undefined ? current.expected_date : (payload.expected_date || null);
  if (expectedDate && (!/^\d{4}-\d{2}-\d{2}$/.test(expectedDate) || Number.isNaN(Date.parse(expectedDate)) || new Date(expectedDate).toISOString().slice(0,10) !== expectedDate)) {
    throw new ValidationError('expected_date must use YYYY-MM-DD');
  }
  const run = db.transaction(() => {
    db.prepare('UPDATE purchase_orders SET supplier_id=?,expected_date=?,notes=?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
      .run(supplierId, expectedDate, payload.notes === undefined ? current.notes : String(payload.notes).slice(0,2000), current.id);
    db.prepare('DELETE FROM purchase_order_items WHERE purchase_order_id=?').run(current.id);
    insertItems(current.id, items);
  });
  run();
  return getOrderOrThrow(current.id);
}

function submitPurchaseOrder(rawId) {
  const current = getOrderOrThrow(rawId);
  if (current.status !== 'DRAFT') throw new ConflictError('Only draft purchase orders can be submitted');
  if (!current.items.length) throw new ValidationError('Add at least one line item before submitting');
  db.prepare("UPDATE purchase_orders SET status='SENT',updated_at=CURRENT_TIMESTAMP WHERE id=?").run(current.id);
  return getOrderOrThrow(current.id);
}

function cancelPurchaseOrder(rawId) {
  const current = getOrderOrThrow(rawId);
  if (['RECEIVED','CANCELLED'].includes(current.status) || current.items.some(item => item.quantity_received > 0)) {
    throw new ConflictError('A received or partially received purchase order cannot be cancelled');
  }
  db.prepare("UPDATE purchase_orders SET status='CANCELLED',updated_at=CURRENT_TIMESTAMP WHERE id=?").run(current.id);
  return getOrderOrThrow(current.id);
}

module.exports = { STATUSES, listPurchaseOrders, getOrderOrThrow, createPurchaseOrder, updateDraftPurchaseOrder, submitPurchaseOrder, cancelPurchaseOrder };
