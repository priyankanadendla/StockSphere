const db = require('../db');
const { ValidationError } = require('../utils/errors');

function recordStockIncrease(productId, amount, batchNumber = 'MANUAL-ADJUSTMENT') {
  if (!Number.isSafeInteger(amount) || amount <= 0) return;
  const existing = db.prepare('SELECT id FROM product_batches WHERE product_id=? AND batch_number=?')
    .get(productId, batchNumber);
  if (existing) {
    db.prepare(`
      UPDATE product_batches
      SET quantity_received=quantity_received+?, quantity_available=quantity_available+?,
          updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(amount, amount, existing.id);
  } else {
    db.prepare(`
      INSERT INTO product_batches(product_id,batch_number,quantity_received,quantity_available,unit_cost)
      VALUES(?,?,?,?,0)
    `).run(productId, batchNumber, amount, amount);
  }
}

function recordStockDecrease(productId, amount) {
  if (!Number.isSafeInteger(amount) || amount <= 0) return;
  const batches = db.prepare(`
    SELECT id, quantity_available
    FROM product_batches
    WHERE product_id=? AND quantity_available>0
    ORDER BY CASE WHEN expiry_date IS NULL THEN 1 ELSE 0 END, expiry_date, id
  `).all(productId);
  const totalAvailable = batches.reduce((sum, batch) => sum + batch.quantity_available, 0);
  if (totalAvailable < amount) {
    throw new ValidationError('Insufficient batch-tracked stock for this adjustment');
  }
  let remaining = amount;
  const update = db.prepare(`
    UPDATE product_batches
    SET quantity_available=quantity_available-?, updated_at=CURRENT_TIMESTAMP
    WHERE id=?
  `);
  for (const batch of batches) {
    if (!remaining) break;
    const take = Math.min(remaining, batch.quantity_available);
    update.run(take, batch.id);
    remaining -= take;
  }
}

function ensureBatchCoverage(productId) {
  const product = db.prepare('SELECT quantity, sku FROM products WHERE id=?').get(productId);
  if (!product) return;
  const available = db.prepare('SELECT COALESCE(SUM(quantity_available),0) AS total FROM product_batches WHERE product_id=?').get(productId).total;
  const untracked = product.quantity - available;
  if (untracked > 0) recordStockIncrease(productId, untracked, 'LEGACY-UNTRACKED');
}

function applyStockDelta(productId, delta, increaseBatch = 'MANUAL-ADJUSTMENT') {
  if (!Number.isSafeInteger(delta) || delta === 0) return;
  ensureBatchCoverage(productId);
  if (delta > 0) recordStockIncrease(productId, delta, increaseBatch);
  else recordStockDecrease(productId, Math.abs(delta));
}

module.exports = { recordStockIncrease, recordStockDecrease, applyStockDelta };
