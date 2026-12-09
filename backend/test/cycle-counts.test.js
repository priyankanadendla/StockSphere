const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-cycle-count-${process.pid}-${Date.now()}.db`);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/cycleCountService');
const productService = require('../src/services/productService');
const { ValidationError, ConflictError } = require('../src/utils/errors');

function createProduct(sku, quantity) {
  return Number(db.prepare(`
    INSERT INTO products(sku,name,category,quantity,reorder_level,unit_price)
    VALUES(?, ?, 'Cycle Count Test', ?, 5, 10)
  `).run(sku, `Product ${sku}`, quantity).lastInsertRowid);
}

test('cycle count snapshots stock, records physical counts, and reconciles with ledger movements', () => {
  const suffix = `${Date.now()}-${process.pid}`;
  const firstId = createProduct(`CC-A-${suffix}`, 20);
  const secondId = createProduct(`CC-B-${suffix}`, 8);

  const created = service.createCycleCount({ title: 'Monthly shelf count', productIds: [firstId, secondId] });
  assert.equal(created.status, 'IN_PROGRESS');
  assert.equal(created.summary.totalItems, 2);
  assert.deepEqual(created.items.map((item) => item.expected_quantity).sort((a,b)=>a-b), [8,20]);

  assert.throws(() => service.reconcileCycleCount(created.id), ValidationError);
  const counted = service.recordCounts(created.id, { items: [
    { productId: firstId, countedQuantity: 17 },
    { productId: secondId, countedQuantity: 8 }
  ] });
  assert.equal(counted.summary.countedItems, 2);
  assert.equal(counted.summary.varianceItems, 1);
  assert.equal(counted.items.find((item) => item.product_id === firstId).variance, -3);

  // A separate stock movement after the snapshot must be preserved in the reconciliation delta.
  productService.adjustStock(firstId, { change_amount: 2, reason: 'Restock' });
  const reconciled = service.reconcileCycleCount(created.id);
  assert.equal(reconciled.status, 'RECONCILED');
  assert.equal(reconciled.adjustedItems, 1);
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(firstId).quantity, 17);
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(secondId).quantity, 8);

  const movement = db.prepare(`
    SELECT change_amount, reason, note FROM stock_movements
    WHERE product_id=? AND reason='Cycle count reconciliation'
  `).get(firstId);
  assert.equal(movement.change_amount, -5);
  assert.match(movement.note, /snapshot 20, counted 17/);
  assert.throws(() => service.recordCounts(created.id, {
    items: [{ productId: firstId, countedQuantity: 10 }]
  }), ConflictError);
  assert.throws(() => service.reconcileCycleCount(created.id), ConflictError);
});

test('cycle counts validate products and counted quantities', () => {
  const suffix = `${Date.now()}-${process.pid}`;
  const productId = createProduct(`CC-VALID-${suffix}`, 4);
  assert.throws(() => service.createCycleCount({ title: '' }), ValidationError);
  assert.throws(() => service.createCycleCount({ title: 'Bad product', productIds: [999999999] }), ValidationError);
  assert.throws(() => service.createCycleCount({ title: 'Duplicate IDs', productIds: [productId, productId] }), ValidationError);

  const count = service.createCycleCount({ title: 'Validation count', productIds: [productId] });
  assert.throws(() => service.recordCounts(count.id, {
    items: [{ productId, countedQuantity: -1 }]
  }), ValidationError);
  assert.throws(() => service.recordCounts(count.id, {
    items: [{ productId: 999999999, countedQuantity: 3 }]
  }), ValidationError);
});

test('cycle count can be cancelled and cannot be reconciled after cancellation', () => {
  const suffix = `${Date.now()}-${process.pid}`;
  const productId = createProduct(`CC-CANCEL-${suffix}`, 6);
  const count = service.createCycleCount({ title: 'Cancelled count', productIds: [productId] });
  const cancelled = service.cancelCycleCount(count.id);
  assert.equal(cancelled.status, 'CANCELLED');
  assert.throws(() => service.reconcileCycleCount(count.id), ConflictError);
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(productId).quantity, 6);
});

test('cycle count listing includes item progress and variance totals', () => {
  const suffix = `${Date.now()}-${process.pid}`;
  const productId = createProduct(`CC-LIST-${suffix}`, 2);
  const count = service.createCycleCount({ title: 'List summary', productIds: [productId] });
  const listed = service.listCycleCounts().find((item) => item.id === count.id);
  assert.equal(listed.total_items, 1);
  assert.equal(listed.counted_items, 0);
  assert.equal(listed.variance_items, 0);
});
