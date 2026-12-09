const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-supplier-performance-${process.pid}-${Date.now()}.db`);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/services/supplierAnalyticsService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

test('validates calendar dates, date range ordering, and supplier filters', () => {
  assert.throws(() => service.listSupplierPerformance({ from: '2026-02-30' }), ValidationError);
  assert.throws(() => service.listSupplierPerformance({ to: 'not-a-date' }), ValidationError);
  assert.throws(() => service.listSupplierPerformance({ from: '2026-12-10', to: '2026-12-01' }), ValidationError);
  assert.throws(() => service.listSupplierPerformance({ supplier_id: 0 }), ValidationError);
  assert.throws(() => service.listSupplierPerformance({ supplier_id: 999999 }), NotFoundError);
});

test('returns zeroed aggregate totals when no suppliers match the date range', () => {
  const result = service.listSupplierPerformance({ from: '2099-01-01', to: '2099-12-31' });
  assert.deepEqual(result.totals, {
    suppliers: 0, total_orders: 0, completed_orders: 0, units_ordered: 0,
    units_received: 0, ordered_value: 0, received_value: 0, overdue_orders: 0
  });
});