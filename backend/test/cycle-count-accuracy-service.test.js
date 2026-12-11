const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-cycle-accuracy-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/cycleCountAccuracyService');
const { ValidationError } = require('../src/utils/errors');

function addCount(suffix, expected, counted, status = 'RECONCILED') {
  const product = db.prepare('INSERT INTO products(sku,name,quantity,unit_price) VALUES(?,?,?,?)')
    .run('CC-' + suffix + '-' + Date.now(), 'Count product ' + suffix, expected, 2);
  const count = db.prepare('INSERT INTO cycle_counts(reference,title,status) VALUES(?,?,?)')
    .run('CC-REF-' + suffix + '-' + Date.now(), 'Count ' + suffix, status);
  db.prepare('INSERT INTO cycle_count_items(cycle_count_id,product_id,expected_quantity,counted_quantity,counted_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP)')
    .run(Number(count.lastInsertRowid), Number(product.lastInsertRowid), expected, counted);
  return Number(count.lastInsertRowid);
}

test('summarizes count accuracy and product variance using recorded physical counts', () => {
  addCount('EXACT', 10, 10);
  addCount('SHORT', 10, 7);
  const result = service.getCycleCountAccuracy({ status: 'RECONCILED' });
  assert.equal(result.summary.cycle_counts, 2);
  assert.equal(result.summary.total_items_counted, 2);
  assert.equal(result.summary.total_variance_items, 1);
  assert.equal(result.summary.absolute_unit_variance, 3);
  assert.equal(result.summary.net_unit_variance, -3);
  assert.equal(result.summary.accuracy_percent, 50);
  assert.equal(result.product_variances[0].estimated_variance_value, 6);
});

test('supports date and status filters and validates pagination', () => {
  addCount('INPROGRESS', 4, null, 'IN_PROGRESS');
  const result = service.getCycleCountAccuracy({ status: 'IN_PROGRESS', limit: 10 });
  assert.equal(result.summary.in_progress_counts, 1);
  assert.throws(() => service.getCycleCountAccuracy({ from: 'invalid' }), ValidationError);
  assert.throws(() => service.getCycleCountAccuracy({ from: '2026-03-01', to: '2026-02-01' }), ValidationError);
  assert.throws(() => service.getCycleCountAccuracy({ status: 'UNKNOWN' }), ValidationError);
  assert.throws(() => service.getCycleCountAccuracy({ limit: 0 }), ValidationError);
});
