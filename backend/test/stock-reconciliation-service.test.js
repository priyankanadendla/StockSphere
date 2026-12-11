const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-reconciliation-' + process.pid + '-' + Date.now() + '.db');

const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const productService = require('../src/services/productService');
const service = require('../src/services/stockReconciliationService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function createProduct(suffix, quantity) {
  return productService.createProduct({
    sku: 'RECON-' + suffix + '-' + Date.now(),
    name: 'Reconciliation fixture ' + suffix,
    category: 'Reconciliation Test',
    quantity,
    unit_price: 4
  });
}

test('reports matched product, batch and warehouse quantities', () => {
  const product = createProduct('MATCH', 12);
  db.prepare('INSERT INTO product_batches(product_id,batch_number,quantity_received,quantity_available,unit_cost) VALUES(?,?,?,?,?)')
    .run(product.id, 'MATCH-' + Date.now(), 12, 12, 2);
  const result = service.getStockReconciliation({ product_id: product.id });
  assert.equal(result.products.length, 1);
  assert.equal(result.products[0].product_quantity, 12);
  assert.equal(result.products[0].batch_quantity, 12);
  assert.equal(result.products[0].warehouse_quantity, 12);
  assert.equal(result.products[0].reconciliation_status, 'MATCHED');
  assert.equal(result.products[0].warehouses[0].batch_quantity, 12);
  assert.equal(result.summary.product_batch_mismatches, 0);
  assert.equal(result.summary.batch_warehouse_mismatches, 0);
});

test('flags quantity mismatches without mutating source records', () => {
  const product = createProduct('MISMATCH', 20);
  db.prepare('INSERT INTO product_batches(product_id,batch_number,quantity_received,quantity_available,unit_cost) VALUES(?,?,?,?,?)')
    .run(product.id, 'PARTIAL-' + Date.now(), 15, 15, 2);
  const result = service.getStockReconciliation({ product_id: product.id });
  assert.equal(result.products[0].reconciliation_status, 'MISMATCH');
  assert.equal(result.products[0].product_batch_delta, 5);
  assert.equal(result.summary.product_batch_mismatches, 1);
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(product.id).quantity, 20);
});

test('supports pagination and validates filters', () => {
  createProduct('PAGE-A', 1);
  createProduct('PAGE-B', 2);
  const page = service.getStockReconciliation({ category: 'Reconciliation Test', limit: 1, offset: 1 });
  assert.equal(page.products.length, 1);
  assert.equal(page.pagination.returned, 1);
  assert.throws(() => service.getStockReconciliation({ limit: 0 }), ValidationError);
  assert.throws(() => service.getStockReconciliation({ offset: -1 }), ValidationError);
  assert.throws(() => service.getStockReconciliation({ product_id: 'bad' }), ValidationError);
  assert.throws(() => service.getStockReconciliation({ product_id: 999999 }), NotFoundError);
  assert.throws(() => service.getStockReconciliation({ warehouse_id: 999999 }), NotFoundError);
});
