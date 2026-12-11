const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-transfer-performance-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/warehouseTransferPerformanceService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function fixture(status, suffix, createdAt, updatedAt) {
  const product = db.prepare('INSERT INTO products(sku,name,quantity,unit_price) VALUES(?,?,?,?)')
    .run('TR-' + suffix + '-' + Date.now(), 'Transfer product ' + suffix, 20, 2);
  const result = db.prepare('INSERT INTO warehouse_transfers(source_warehouse_id,destination_warehouse_id,product_id,quantity,status,reference,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)')
    .run(1, 1, Number(product.lastInsertRowid), 7, status, 'TR-REF-' + suffix + '-' + Date.now(), createdAt, updatedAt);
  return Number(result.lastInsertRowid);
}

test('summarizes transfer statuses, routes, completion interval and aging', () => {
  fixture('RECEIVED', 'DONE', '2026-01-01 08:00:00', '2026-01-03 08:00:00');
  fixture('PENDING', 'OPEN', '2026-01-01 08:00:00', '2026-01-01 08:00:00');
  const result = service.getWarehouseTransferPerformance({ aging_days: 2 });
  assert.equal(result.summary.total_transfers, 2);
  assert.equal(result.summary.received, 1);
  assert.equal(result.summary.pending, 1);
  assert.equal(result.summary.average_recorded_completion_days, 2);
  assert.equal(result.summary.aging_transfers, 1);
  assert.equal(result.routes[0].total_units, 14);
  assert.equal(result.transfers[0].performance_status, 'AGING');
});

test('filters transfer records and validates identifiers and pagination', () => {
  const product = db.prepare('INSERT INTO products(sku,name,quantity,unit_price) VALUES(?,?,?,?)')
    .run('TR-FILTER-' + Date.now(), 'Transfer filter', 5, 2);
  db.prepare('INSERT INTO warehouse_transfers(source_warehouse_id,destination_warehouse_id,product_id,quantity,status,reference) VALUES(?,?,?,?,?,?)')
    .run(1, 1, Number(product.lastInsertRowid), 3, 'DISPATCHED', 'TR-FILTER-' + Date.now());
  const result = service.getWarehouseTransferPerformance({ product_id: Number(product.lastInsertRowid), status: 'DISPATCHED' });
  assert.equal(result.transfers.length, 1);
  assert.throws(() => service.getWarehouseTransferPerformance({ status: 'UNKNOWN' }), ValidationError);
  assert.throws(() => service.getWarehouseTransferPerformance({ limit: 501 }), ValidationError);
  assert.throws(() => service.getWarehouseTransferPerformance({ product_id: 999999 }), NotFoundError);
});
