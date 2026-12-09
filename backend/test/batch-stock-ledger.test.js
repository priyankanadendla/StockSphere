const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-batch-ledger-${process.pid}-${Date.now()}.db`);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const productService = require('../src/services/productService');
const ledger = require('../src/services/batchStockLedger');
const { ValidationError } = require('../src/utils/errors');

test('increases existing batch quantities and allocates decreases by earliest expiry', () => {
  const product = productService.createProduct({ sku: `LEDGER-${Date.now()}`, name: 'Batch ledger fixture', quantity: 0, unit_price: 1 });
  ledger.recordStockIncrease(product.id, 3, 'LOT-A');
  ledger.recordStockIncrease(product.id, 2, 'LOT-A');
  ledger.recordStockIncrease(product.id, 4, 'LOT-B');
  db.prepare("UPDATE product_batches SET expiry_date='2027-01-10' WHERE product_id=? AND batch_number='LOT-A'").run(product.id);
  db.prepare("UPDATE product_batches SET expiry_date='2027-02-10' WHERE product_id=? AND batch_number='LOT-B'").run(product.id);
  ledger.recordStockDecrease(product.id, 6);
  const rows = db.prepare('SELECT batch_number,quantity_received,quantity_available FROM product_batches WHERE product_id=? ORDER BY batch_number').all(product.id);
  assert.deepEqual(rows, [
    { batch_number: 'LOT-A', quantity_received: 5, quantity_available: 0 },
    { batch_number: 'LOT-B', quantity_received: 4, quantity_available: 3 }
  ]);
  assert.throws(() => ledger.recordStockDecrease(product.id, 4), ValidationError);
});

test('represents legacy untracked quantity before applying a stock increase', () => {
  const product = productService.createProduct({ sku: `LEGACY-${Date.now()}`, name: 'Legacy ledger fixture', quantity: 5, unit_price: 1 });
  db.prepare('DELETE FROM product_batches WHERE product_id=?').run(product.id);
  ledger.applyStockDelta(product.id, 1);
  const legacy = db.prepare("SELECT * FROM product_batches WHERE product_id=? AND batch_number='LEGACY-UNTRACKED'").get(product.id);
  assert.equal(legacy.quantity_available, 5);
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(product.id).quantity, 5);
});