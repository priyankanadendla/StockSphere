const db = require('../db');
const { ValidationError, NotFoundError, ConflictError } = require('../utils/errors');

function list() {
  return {
    disposals: db.prepare(`
      SELECT d.*, b.batch_number, p.sku, p.name AS product_name
      FROM inventory_disposals d
      JOIN product_batches b ON b.id = d.batch_id
      JOIN products p ON p.id = b.product_id
      ORDER BY d.id DESC
    `).all()
  };
}

function create(payload = {}, userId = null) {
  const batchId = Number(payload.batch_id);
  const quantity = Number(payload.quantity);
  const reason = String(payload.reason || '').trim().toUpperCase();
  if (!Number.isSafeInteger(batchId) || batchId < 1 || !Number.isSafeInteger(quantity) || quantity < 1 || !['EXPIRED', 'DAMAGED', 'RECALLED', 'OTHER'].includes(reason)) {
    throw new ValidationError('Valid batch, positive quantity and disposal reason are required');
  }
  const notes = String(payload.notes || '').trim();
  if (notes.length > 1000) throw new ValidationError('Notes must be 1000 characters or fewer');

  return db.transaction(() => {
    const batch = db.prepare('SELECT id, product_id, quantity_available FROM product_batches WHERE id = ?').get(batchId);
    if (!batch) throw new NotFoundError('Batch not found');
    if (quantity > batch.quantity_available) throw new ConflictError('Disposal quantity exceeds available batch stock');
    db.prepare('UPDATE product_batches SET quantity_available = quantity_available - ? WHERE id = ?').run(quantity, batchId);
    db.prepare('UPDATE products SET quantity = quantity - ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(quantity, batch.product_id);
    const inserted = db.prepare(`
      INSERT INTO inventory_disposals (batch_id, quantity, reason, notes, recorded_by)
      VALUES (?, ?, ?, ?, ?)
    `).run(batchId, quantity, reason, notes, userId);
    return db.prepare('SELECT * FROM inventory_disposals WHERE id = ?').get(inserted.lastInsertRowid);
  })();
}

module.exports = { list, create };
