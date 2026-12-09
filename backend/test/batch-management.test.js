const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-batches-${process.pid}-${Date.now()}.db`);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const batchService = require('../src/services/batchService');
const productService = require('../src/services/productService');
const { ValidationError, ConflictError } = require('../src/utils/errors');

function createProduct(sku, quantity = 0) {
  return productService.createProduct({ sku, name: `Batch test ${sku}`, quantity, unit_price: 4 });
}
function dateOffset(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0,10);
}
function insertAlreadyExpiredBatch(productId, batchNumber, quantity) {
  const result = db.prepare(`INSERT INTO product_batches(product_id,batch_number,quantity_received,quantity_available,expiry_date) VALUES(?,?,?,?,?)`)
    .run(productId,batchNumber,quantity,quantity,dateOffset(-3));
  db.prepare('UPDATE products SET quantity=quantity+? WHERE id=?').run(quantity,productId);
  return Number(result.lastInsertRowid);
}

test('batch receipt, issue and disposal keep aggregate product stock and movement ledger aligned', () => {
  const suffix = `${Date.now()}-${process.pid}`;
  const product = createProduct(`BATCH-${suffix}`, 0);
  const received = batchService.receiveBatch({
    product_id: product.id, batch_number: 'LOT-A', quantity: 20,
    expiry_date: dateOffset(100), unit_cost: 5.25
  });
  assert.equal(received.quantity_available, 20);
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(product.id).quantity, 20);

  const issued = batchService.issueBatch(received.id, { quantity: 7, note: 'Customer dispatch' });
  assert.equal(issued.quantity_available, 13);
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(product.id).quantity, 13);

  const disposed = batchService.disposeBatch(received.id, { quantity: 3, reason: 'DAMAGED', note: 'Packaging damaged' });
  assert.equal(disposed.quantity_available, 10);
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(product.id).quantity, 10);

  const movements = db.prepare('SELECT change_amount,reason FROM stock_movements WHERE product_id=? ORDER BY id').all(product.id);
  assert.deepEqual(movements.map(row=>row.change_amount), [20,-7,-3]);
  assert.equal(movements[1].reason, 'Batch issue');
  assert.equal(movements[2].reason, 'Batch disposal: DAMAGED');
});

test('expiry filters distinguish expired, expiring soon, active and unknown batches', () => {
  const suffix = `${Date.now()}-${process.pid}`;
  const product = createProduct(`EXPIRY-${suffix}`, 0);
  insertAlreadyExpiredBatch(product.id,'LOT-OLD',2);
  batchService.receiveBatch({product_id:product.id,batch_number:'LOT-SOON',quantity:3,expiry_date:dateOffset(10)});
  batchService.receiveBatch({product_id:product.id,batch_number:'LOT-LATER',quantity:4,expiry_date:dateOffset(90)});
  const expired = batchService.listBatches({status:'EXPIRED'}).batches;
  const soon = batchService.listBatches({status:'EXPIRING_SOON'}).batches;
  const active = batchService.listBatches({status:'ACTIVE'}).batches;
  assert.ok(expired.some(row=>row.batch_number==='LOT-OLD'));
  assert.ok(soon.some(row=>row.batch_number==='LOT-SOON'));
  assert.ok(active.some(row=>row.batch_number==='LOT-LATER'));
  assert.equal(batchService.listBatches({expiringInDays:10}).summary.expired_batches >= 1, true);
  assert.throws(()=>batchService.listBatches({status:'INVALID'}),ValidationError);
});

test('expired batches cannot be issued and only expired stock can be disposed as expired', () => {
  const suffix = `${Date.now()}-${process.pid}`;
  const product = createProduct(`EXPIRED-${suffix}`, 0);
  const expiredId = insertAlreadyExpiredBatch(product.id,'LOT-EXPIRED',5);
  assert.throws(()=>batchService.issueBatch(expiredId,{quantity:1}),ConflictError);
  const fresh = batchService.receiveBatch({product_id:product.id,batch_number:'LOT-FRESH',quantity:2,expiry_date:dateOffset(30)});
  assert.throws(()=>batchService.disposeBatch(fresh.id,{quantity:1,reason:'EXPIRED'}),ConflictError);
  assert.throws(()=>batchService.disposeBatch(expiredId,{quantity:6,reason:'DAMAGED'}),ValidationError);
  const disposed = batchService.disposeBatch(expiredId,{quantity:5,reason:'EXPIRED'});
  assert.equal(disposed.quantity_available,0);
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(product.id).quantity,0);
});

test('batch validation rejects duplicate numbers, invalid dates and quantities', () => {
  const suffix = `${Date.now()}-${process.pid}`;
  const product = createProduct(`VALID-${suffix}`, 0);
  const payload = {product_id:product.id,batch_number:'LOT-UNIQUE',quantity:2,expiry_date:dateOffset(50)};
  batchService.receiveBatch(payload);
  assert.throws(()=>batchService.receiveBatch(payload),/batch number already exists/i);
  assert.throws(()=>batchService.receiveBatch({...payload,batch_number:'LOT-BAD-DATE',expiry_date:'2026-02-30'}),ValidationError);
  assert.throws(()=>batchService.receiveBatch({...payload,batch_number:'LOT-ZERO',quantity:0}),ValidationError);
  assert.throws(()=>batchService.receiveBatch({...payload,batch_number:'LOT-NO-PRODUCT',product_id:999999999}),/Product not found/);
});

test('manual stock changes and cycle-count deltas remain represented in batch balances', () => {
  const suffix = `${Date.now()}-${process.pid}`;
  const product = createProduct(`SYNC-${suffix}`, 9);
  let total = db.prepare('SELECT COALESCE(SUM(quantity_available),0) AS total FROM product_batches WHERE product_id=?').get(product.id).total;
  assert.equal(total, 9);
  productService.adjustStock(product.id,{change_amount:4,reason:'Restock'});
  productService.adjustStock(product.id,{change_amount:-3,reason:'Manual correction'});
  total = db.prepare('SELECT COALESCE(SUM(quantity_available),0) AS total FROM product_batches WHERE product_id=?').get(product.id).total;
  assert.equal(total, db.prepare('SELECT quantity FROM products WHERE id=?').get(product.id).quantity);
  assert.equal(total,10);
  productService.updateProduct(product.id,{quantity:15});
  total = db.prepare('SELECT COALESCE(SUM(quantity_available),0) AS total FROM product_batches WHERE product_id=?').get(product.id).total;
  assert.equal(total,15);
  productService.updateProduct(product.id,{quantity:7});
  total = db.prepare('SELECT COALESCE(SUM(quantity_available),0) AS total FROM product_batches WHERE product_id=?').get(product.id).total;
  assert.equal(total,7);
  assert.throws(()=>productService.adjustStock(product.id,{change_amount:-50,reason:'Invalid'}),ValidationError);
  assert.throws(()=>productService.updateProduct(product.id,{quantity:10.5}),ValidationError);
  assert.throws(()=>productService.deleteProduct(product.id),ConflictError);
});
