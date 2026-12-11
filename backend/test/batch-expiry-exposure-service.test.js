const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-expiry-exposure-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/batchExpiryExposureService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function addBatch(suffix, expiryDate, quantity, cost, supplierId = null) {
  const product = db.prepare('INSERT INTO products(sku,name,category,quantity,unit_price) VALUES(?,?,?,?,?)')
    .run('EXP-' + suffix + '-' + Date.now(), 'Expiry product ' + suffix, 'Expiry Test', quantity, 8);
  const batch = db.prepare('INSERT INTO product_batches(product_id,batch_number,quantity_received,quantity_available,expiry_date,unit_cost,supplier_id) VALUES(?,?,?,?,?,?,?)')
    .run(Number(product.lastInsertRowid), 'B-' + suffix + '-' + Date.now(), quantity, quantity, expiryDate, cost, supplierId);
  return { productId: Number(product.lastInsertRowid), batchId: Number(batch.lastInsertRowid) };
}

test('calculates expiry cost exposure and classifies actual batch dates', () => {
  const today = new Date().toISOString().slice(0, 10);
  const soon = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  const later = new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10);
  const expired = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
  addBatch('EXPIRED', expired, 10, 2);
  addBatch('SOON', soon, 5, 3);
  addBatch('LATER', later, 4, 4);
  addBatch('UNKNOWN', null, 6, 5);
  const result = service.getBatchExpiryExposure({ horizon_days: 30 });
  assert.equal(result.summary.active_batches, 4);
  assert.equal(result.summary.expired, 1);
  assert.equal(result.summary.next_7_days, 1);
  assert.equal(result.summary.next_30_days, 1);
  assert.equal(result.summary.unknown, 1);
  assert.equal(result.summary.at_risk_units, 15);
  assert.equal(result.summary.at_risk_cost, 55);
});

test('filters by product and validates filters and pagination', () => {
  const fixture = addBatch('FILTER', new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10), 3, 7);
  const result = service.getBatchExpiryExposure({ product_id: fixture.productId, limit: 1 });
  assert.equal(result.batches.length, 1);
  assert.equal(result.batches[0].cost_exposure, 21);
  assert.throws(() => service.getBatchExpiryExposure({ horizon_days: 0 }), ValidationError);
  assert.throws(() => service.getBatchExpiryExposure({ limit: 501 }), ValidationError);
  assert.throws(() => service.getBatchExpiryExposure({ product_id: 999999 }), NotFoundError);
});
