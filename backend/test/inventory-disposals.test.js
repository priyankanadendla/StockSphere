const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-disposals-${process.pid}-${Date.now()}.db`);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const productService = require('../src/services/productService');
const batchService = require('../src/services/batchService');
const disposalService = require('../src/services/inventoryDisposalsService');
const { ValidationError, NotFoundError, ConflictError } = require('../src/utils/errors');

function createProduct() {
  return productService.createProduct({
    sku: `DISPOSAL-${process.pid}-${Date.now()}-${Math.random()}`,
    name: 'Disposal test product',
    quantity: 0,
    unit_price: 12
  });
}

function futureDate(days = 90) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

test('creating a disposal reduces batch and product stock and records its audit data', () => {
  const product = createProduct();
  const batch = batchService.receiveBatch({
    product_id: product.id,
    batch_number: 'DISPOSAL-LOT-1',
    quantity: 12,
    expiry_date: futureDate()
  });

  const disposal = disposalService.create({
    batch_id: batch.id,
    quantity: 4,
    reason: 'damaged',
    notes: 'Outer packaging was damaged'
  });

  assert.equal(disposal.batch_id, batch.id);
  assert.equal(disposal.quantity, 4);
  assert.equal(disposal.reason, 'DAMAGED');
  assert.equal(disposal.notes, 'Outer packaging was damaged');
  assert.equal(disposal.recorded_by, null);
  assert.equal(db.prepare('SELECT quantity_available FROM product_batches WHERE id=?').get(batch.id).quantity_available, 8);
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(product.id).quantity, 8);

  const listed = disposalService.list().disposals;
  assert.ok(listed.some(row => row.id === disposal.id));
  const record = listed.find(row => row.id === disposal.id);
  assert.equal(record.batch_number, 'DISPOSAL-LOT-1');
  assert.equal(record.sku, product.sku);
  assert.equal(record.product_name, product.name);
});

test('disposal validation rejects invalid batch IDs, quantities and reasons', () => {
  const product = createProduct();
  const batch = batchService.receiveBatch({
    product_id: product.id,
    batch_number: 'DISPOSAL-LOT-2',
    quantity: 5,
    expiry_date: futureDate()
  });

  const disposalCountBefore = disposalService.list().disposals.length;

  assert.throws(() => disposalService.create({ batch_id: 0, quantity: 1, reason: 'DAMAGED' }), ValidationError);
  assert.throws(() => disposalService.create({ batch_id: batch.id, quantity: 0, reason: 'DAMAGED' }), ValidationError);
  assert.throws(() => disposalService.create({ batch_id: batch.id, quantity: 1.5, reason: 'DAMAGED' }), ValidationError);
  assert.throws(() => disposalService.create({ batch_id: batch.id, quantity: 1, reason: 'UNKNOWN' }), ValidationError);
  assert.throws(() => disposalService.create({ batch_id: 999999, quantity: 1, reason: 'DAMAGED' }), NotFoundError);
  assert.equal(db.prepare('SELECT quantity_available FROM product_batches WHERE id=?').get(batch.id).quantity_available, 5);
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(product.id).quantity, 5);
  assert.equal(disposalService.list().disposals.length, disposalCountBefore);
});

test('over-disposal is rejected without changing stock or creating a record', () => {
  const product = createProduct();
  const batch = batchService.receiveBatch({
    product_id: product.id,
    batch_number: 'DISPOSAL-LOT-3',
    quantity: 3,
    expiry_date: futureDate()
  });

  assert.throws(() => disposalService.create({
    batch_id: batch.id,
    quantity: 4,
    reason: 'RECALLED'
  }), ConflictError);

  assert.equal(db.prepare('SELECT quantity_available FROM product_batches WHERE id=?').get(batch.id).quantity_available, 3);
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(product.id).quantity, 3);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM inventory_disposals WHERE batch_id=?').get(batch.id).count, 0);
});

test('notes are safely truncated to the supported length and optional user is nullable', () => {
  const product = createProduct();
  const batch = batchService.receiveBatch({
    product_id: product.id,
    batch_number: 'DISPOSAL-LOT-4',
    quantity: 2,
    expiry_date: futureDate()
  });

  const disposal = disposalService.create({
    batch_id: batch.id,
    quantity: 1,
    reason: 'OTHER',
    notes: 'x'.repeat(1200)
  });

  assert.equal(disposal.notes.length, 1000);
  assert.equal(disposal.recorded_by, null);
});
