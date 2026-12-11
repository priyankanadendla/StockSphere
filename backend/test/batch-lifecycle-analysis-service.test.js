const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-batch-lifecycle-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/batchLifecycleAnalysisService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function addBatch(suffix, manufacture, expiry, received, available) {
  const product = db.prepare('INSERT INTO products(sku,name,category,quantity,unit_price) VALUES(?,?,?,?,?)')
    .run('LIFE-' + suffix + '-' + Date.now(), 'Lifecycle product ' + suffix, 'Lifecycle Test', available, 10);
  db.prepare('INSERT INTO product_batches(product_id,batch_number,quantity_received,quantity_available,manufacture_date,expiry_date,received_at,unit_cost) VALUES(?,?,?,?,?,?,?,?)')
    .run(Number(product.lastInsertRowid), 'LIFE-B-' + suffix + '-' + Date.now(), received, available, manufacture, expiry, '2026-01-01 00:00:00', 2);
  return Number(product.lastInsertRowid);
}

test('calculates shelf-life progress, stock age and remaining batch cost', () => {
  addBatch('NEAR', '2025-01-01', '2026-12-20', 10, 4);
  addBatch('UNKNOWN', null, null, 8, 8);
  const result = service.getBatchLifecycleAnalysis({ category: 'Lifecycle Test' });
  const near = result.batches.find((batch) => batch.batch_number.startsWith('LIFE-B-NEAR'));
  const unknown = result.batches.find((batch) => batch.batch_number.startsWith('LIFE-B-UNKNOWN'));
  assert.equal(near.lifecycle_status, 'NEAR_EXPIRY');
  assert.equal(near.remaining_cost_value, 8);
  assert.equal(near.remaining_quantity_percent, 40);
  assert.ok(near.shelf_life_elapsed_percent > 95 && near.shelf_life_elapsed_percent < 100);
  assert.equal(unknown.lifecycle_status, 'UNKNOWN_EXPIRY');
  assert.equal(result.summary.available_units, 12);
});

test('validates batch lifecycle filters and pagination', () => {
  addBatch('FILTER', '2025-01-01', '2027-01-01', 5, 5);
  assert.throws(() => service.getBatchLifecycleAnalysis({ product_id: -1 }), ValidationError);
  assert.throws(() => service.getBatchLifecycleAnalysis({ warehouse_id: 999999 }), NotFoundError);
  assert.throws(() => service.getBatchLifecycleAnalysis({ limit: 0 }), ValidationError);
});
