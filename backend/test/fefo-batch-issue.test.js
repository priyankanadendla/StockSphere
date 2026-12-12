const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-fefo-issue-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const batchService = require('../src/services/batchService');
const { ValidationError, ConflictError, NotFoundError } = require('../src/utils/errors');

function addProduct(suffix, quantity) {
  return Number(db.prepare('INSERT INTO products(sku,name,quantity,unit_price) VALUES(?,?,?,?)')
    .run('FEFO-' + suffix + '-' + Date.now(), 'FEFO product ' + suffix, quantity, 4).lastInsertRowid);
}
function addBatch(productId, suffix, expiry, quantity) {
  return Number(db.prepare('INSERT INTO product_batches(product_id,batch_number,quantity_received,quantity_available,expiry_date,unit_cost) VALUES(?,?,?,?,?,?)')
    .run(productId, 'FEFO-B-' + suffix + '-' + Date.now(), quantity, quantity, expiry, 2).lastInsertRowid);
}

test('allocates across eligible batches in earliest-expiry-first order', () => {
  const productId = addProduct('ALLOC', 20);
  const soon = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const later = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  const expired = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
  addBatch(productId, 'LATER', later, 5);
  addBatch(productId, 'UNKNOWN', null, 5);
  addBatch(productId, 'EXPIRED', expired, 5);
  addBatch(productId, 'SOON', soon, 5);

  const result = batchService.issueProductQuantityFefo({ product_id: productId, quantity: 8 });
  assert.equal(result.issued_quantity, 8);
  assert.equal(result.allocations[0].expiry_date, soon);
  assert.equal(result.allocations[0].quantity_issued, 5);
  assert.equal(result.allocations[1].expiry_date, later);
  assert.equal(result.allocations[1].quantity_issued, 3);
  assert.equal(result.remaining_product_quantity, 12);
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(productId).quantity, 12);
});

test('does not mutate stock when eligible batches cannot satisfy the issue', () => {
  const productId = addProduct('SHORT', 10);
  const future = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  addBatch(productId, 'ONLY', future, 4);
  assert.throws(() => batchService.issueProductQuantityFefo({ product_id: productId, quantity: 5 }), ConflictError);
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(productId).quantity, 10);
  assert.equal(db.prepare('SELECT quantity_available FROM product_batches WHERE product_id=?').get(productId).quantity_available, 4);
});

test('validates product, quantity and warehouse identifiers', () => {
  assert.throws(() => batchService.issueProductQuantityFefo({ product_id: 0, quantity: 1 }), ValidationError);
  assert.throws(() => batchService.issueProductQuantityFefo({ product_id: 1, quantity: 0 }), ValidationError);
  assert.throws(() => batchService.issueProductQuantityFefo({ product_id: 999999, quantity: 1 }), NotFoundError);
  assert.throws(() => batchService.issueProductQuantityFefo({ product_id: 1, quantity: 1, warehouse_id: -1 }), ValidationError);
});
