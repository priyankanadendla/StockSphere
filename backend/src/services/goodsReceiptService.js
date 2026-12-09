const db = require('../db');
const { ValidationError, NotFoundError, ConflictError, mapDatabaseError } = require('../utils/errors');

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
}

function getReceiptOrThrow(rawId) {
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id <= 0) throw new ValidationError('Invalid goods receipt ID');
  const receipt = db.prepare(`
    SELECT gr.*, po.po_number, s.name AS supplier_name
    FROM goods_receipts gr
    JOIN purchase_orders po ON po.id=gr.purchase_order_id
    JOIN suppliers s ON s.id=gr.supplier_id
    WHERE gr.id=?
  `).get(id);
  if (!receipt) throw new NotFoundError('Goods receipt not found');
  const items = db.prepare('SELECT * FROM goods_receipt_items WHERE goods_receipt_id=? ORDER BY id').all(id);
  return { ...receipt, items };
}

function listGoodsReceipts(options = {}) {
  const poId = options.purchase_order_id === undefined ? null : Number(options.purchase_order_id);
  if (poId !== null && (!Number.isSafeInteger(poId) || poId <= 0)) throw new ValidationError('Invalid purchase_order_id');
  const rows = db.prepare(`
    SELECT gr.*, po.po_number, s.name AS supplier_name,
      COUNT(gri.id) AS line_count, COALESCE(SUM(gri.quantity_received),0) AS units_received
    FROM goods_receipts gr
    JOIN purchase_orders po ON po.id=gr.purchase_order_id
    JOIN suppliers s ON s.id=gr.supplier_id
    LEFT JOIN goods_receipt_items gri ON gri.goods_receipt_id=gr.id
    WHERE (@poId IS NULL OR gr.purchase_order_id=@poId)
    GROUP BY gr.id ORDER BY gr.id DESC
  `).all({ poId });
  return { goodsReceipts: rows };
}

function receiveAgainstPurchaseOrder(rawId, payload = {}, userId = null) {
  const poId = Number(rawId);
  if (!Number.isSafeInteger(poId) || poId <= 0) throw new ValidationError('Invalid purchase order ID');
  const po = db.prepare('SELECT * FROM purchase_orders WHERE id=?').get(poId);
  if (!po) throw new NotFoundError('Purchase order not found');
  const warehouseId = payload.warehouse_id === undefined ? 1 : Number(payload.warehouse_id);
  if (!Number.isSafeInteger(warehouseId) || warehouseId <= 0 || !db.prepare('SELECT id FROM warehouses WHERE id=? AND is_active=1').get(warehouseId)) throw new ValidationError('A valid active warehouse_id is required');
  if (!['SENT', 'PARTIALLY_RECEIVED'].includes(po.status)) {
    throw new ConflictError('Only submitted, outstanding purchase orders can receive goods');
  }
  if (!Array.isArray(payload.items) || payload.items.length === 0 || payload.items.length > 200) {
    throw new ValidationError('Provide between 1 and 200 receipt lines');
  }
  const seen = new Set();
  const lines = payload.items.map((line) => {
    const poItemId = Number(line.purchase_order_item_id);
    const quantity = Number(line.quantity_received);
    const batchNumber = String(line.batch_number || '').trim();
    const expiryDate = line.expiry_date || null;
    if (!Number.isSafeInteger(poItemId) || poItemId <= 0 || seen.has(poItemId)) {
      throw new ValidationError('Each receipt line must reference a unique valid purchase order item');
    }
    seen.add(poItemId);
    if (!Number.isSafeInteger(quantity) || quantity <= 0) throw new ValidationError('Received quantities must be positive whole numbers');
    if (!batchNumber || batchNumber.length > 80) throw new ValidationError('A batch number (max 80 characters) is required');
    if (expiryDate && (!validDate(expiryDate) || expiryDate < new Date().toISOString().slice(0, 10))) {
      throw new ValidationError('expiry_date must be a valid date today or later');
    }
    const item = db.prepare(`
      SELECT poi.*, p.id AS current_product_id
      FROM purchase_order_items poi JOIN products p ON p.id=poi.product_id
      WHERE poi.id=? AND poi.purchase_order_id=?
    `).get(poItemId, poId);
    if (!item) throw new ValidationError('A receipt line does not belong to this purchase order');
    const outstanding = item.quantity_ordered - item.quantity_received;
    if (quantity > outstanding) throw new ConflictError(`Received quantity exceeds the outstanding quantity for ${item.product_sku} (${outstanding} remaining)`);
    return { ...item, quantity_received: quantity, batch_number: batchNumber, expiry_date: expiryDate };
  });

  const run = db.transaction(() => {
    const temporary = `GRN-PENDING-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const receiptResult = db.prepare(`
      INSERT INTO goods_receipts(receipt_number,purchase_order_id,supplier_id,received_by,notes,warehouse_id)
      VALUES(?,?,?,?,?,?)
    `).run(temporary, poId, po.supplier_id, userId || null, String(payload.notes || '').slice(0, 2000), warehouseId);
    const receiptId = Number(receiptResult.lastInsertRowid);
    const receiptNumber = `GRN-${new Date().toISOString().slice(0,10).replace(/-/g,'')}-${String(receiptId).padStart(6,'0')}`;
    db.prepare('UPDATE goods_receipts SET receipt_number=? WHERE id=?').run(receiptNumber, receiptId);

    const insertReceiptItem = db.prepare(`
      INSERT INTO goods_receipt_items(
        goods_receipt_id,purchase_order_item_id,product_id,product_sku,product_name,
        batch_number,expiry_date,quantity_received,unit_cost
      ) VALUES(?,?,?,?,?,?,?,?,?)
    `);
    for (const line of lines) {
      const existingBatch = db.prepare('SELECT * FROM product_batches WHERE product_id=? AND batch_number=?')
        .get(line.product_id, line.batch_number);
      if (existingBatch && (existingBatch.warehouse_id !== warehouseId || existingBatch.expiry_date !== line.expiry_date ||
          existingBatch.supplier_id !== po.supplier_id ||
          Number(existingBatch.unit_cost) !== Number(line.unit_cost))) {
        throw new ConflictError('This batch number already exists with different expiry, supplier or unit cost details');
      }
      if (existingBatch) {
        db.prepare(`
          UPDATE product_batches SET quantity_received=quantity_received+?,
            quantity_available=quantity_available+?, updated_at=CURRENT_TIMESTAMP WHERE id=?
        `).run(line.quantity_received, line.quantity_received, existingBatch.id);
      } else {
        db.prepare(`
          INSERT INTO product_batches(product_id,batch_number,quantity_received,quantity_available,
            expiry_date,supplier_id,unit_cost,warehouse_id)
          VALUES(?,?,?,?,?,?,?,?)
        `).run(line.product_id,line.batch_number,line.quantity_received,line.quantity_received,
          line.expiry_date,po.supplier_id,line.unit_cost,warehouseId);
      }
      db.prepare('UPDATE products SET quantity=quantity+?,updated_at=CURRENT_TIMESTAMP WHERE id=?')
        .run(line.quantity_received, line.product_id);
      db.prepare('INSERT INTO stock_movements(product_id,change_amount,reason,note) VALUES(?,?,?,?)')
        .run(line.product_id,line.quantity_received,'Goods receipt',`${receiptNumber} · ${line.batch_number}`);
      const receivedUpdate = db.prepare('UPDATE purchase_order_items SET quantity_received=quantity_received+? WHERE id=? AND quantity_received+?<=quantity_ordered')
        .run(line.quantity_received,line.id,line.quantity_received);
      if (receivedUpdate.changes !== 1) throw new ConflictError('The purchase order line no longer has enough outstanding quantity');
      insertReceiptItem.run(receiptId,line.id,line.product_id,line.product_sku,line.product_name,
        line.batch_number,line.expiry_date,line.quantity_received,line.unit_cost);
    }
    const totals = db.prepare(`
      SELECT COUNT(*) AS line_count,
        SUM(CASE WHEN quantity_received >= quantity_ordered THEN 1 ELSE 0 END) AS completed_lines
      FROM purchase_order_items WHERE purchase_order_id=?
    `).get(poId);
    const status = totals.line_count === totals.completed_lines ? 'RECEIVED' : 'PARTIALLY_RECEIVED';
    db.prepare('UPDATE purchase_orders SET status=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(status,poId);
    return receiptId;
  });

  try { return getReceiptOrThrow(run()); }
  catch (error) {
    const mapped = mapDatabaseError(error, { unique: 'This goods receipt or product batch already exists', foreignKey: 'A referenced purchase order, product or supplier does not exist' });
    if (mapped) throw mapped;
    throw error;
  }
}

module.exports = { listGoodsReceipts, getReceiptOrThrow, receiveAgainstPurchaseOrder };
