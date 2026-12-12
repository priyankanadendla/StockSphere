const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stocksphere-reports-'));
process.env.DB_PATH = path.join(tempDir, 'reports.test.db');

const db = require('../src/db');
const reports = require('../src/services/reportService');

after(() => {
  db.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

function seedInventory() {
  const supplierId = db.prepare(
    'INSERT INTO suppliers(name) VALUES (?)'
  ).run('Northwind Supplies').lastInsertRowid;

  const insert = db.prepare(`
    INSERT INTO products(sku, name, category, quantity, reorder_level, unit_price, supplier_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insert.run('REP-001', 'Wireless Keyboard', 'Electronics', 12, 5, 45, supplierId);
  insert.run('REP-002', 'USB Hub', 'Electronics', 2, 5, 20, supplierId);
  insert.run('REP-003', 'Office Chair', 'Furniture', 0, 3, 150, null);

  const movement = db.prepare(`
    INSERT INTO stock_movements(product_id, change_amount, reason, note)
    VALUES (?, ?, ?, ?)
  `);
  movement.run(1, 12, 'Initial stock', 'Opening inventory');
  movement.run(2, 5, 'Purchase received', 'Supplier delivery');
  movement.run(2, -3, 'Sale', 'Customer order');
}

test('inventory report reconciles value, categories, suppliers and unassigned stock', () => {
  seedInventory();
  const report = reports.getInventoryReport();

  assert.equal(report.totals.product_count, 3);
  assert.equal(report.totals.units_on_hand, 14);
  assert.equal(report.totals.inventory_value, 580);
  assert.equal(report.totals.low_stock_count, 2);
  assert.equal(report.totals.out_of_stock_count, 1);
  assert.equal(report.categories.length, 2);
  assert.equal(report.categories[0].category, 'Electronics');
  assert.equal(report.suppliers[0].supplier_name, 'Northwind Supplies');
  assert.equal(report.unassigned.product_count, 1);
  assert.equal(report.topValueProducts[0].name, 'Wireless Keyboard');
  assert.ok(Number.isFinite(Date.parse(report.generatedAt)));
});

test('reorder report filters out-of-stock and low-stock items with safe pagination', () => {
  const all = reports.getReorderReport({ page: 1, limit: 1 });
  assert.equal(all.pagination.total, 2);
  assert.equal(all.products.length, 1);
  assert.equal(all.products[0].name, 'Office Chair');
  assert.equal(all.products[0].suggested_order_quantity, 3);

  const out = reports.getReorderReport({ severity: 'out' });
  assert.equal(out.pagination.total, 1);
  assert.equal(out.products[0].quantity, 0);

  const low = reports.getReorderReport({ severity: 'low' });
  assert.equal(low.pagination.total, 1);
  assert.equal(low.products[0].name, 'USB Hub');
  assert.throws(
    () => reports.getReorderReport({ severity: 'critical' }),
    /severity must be all, out, or low/
  );
});

test('movement trend returns bounded windows and reconciled movement totals', () => {
  const report = reports.getMovementTrend({ days: '30' });
  assert.equal(report.days, 30);
  assert.equal(report.totals.movement_count, 3);
  assert.equal(report.totals.units_in, 17);
  assert.equal(report.totals.units_out, 3);
  assert.equal(report.totals.net_change, 14);
  assert.equal(report.trend.length, 1);

  const bounded = reports.getMovementTrend({ days: '9999' });
  assert.equal(bounded.days, 365);
  const fallback = reports.getMovementTrend({ days: 'invalid' });
  assert.equal(fallback.days, 30);
});


test('stock forecast estimates daily usage and classifies inventory risk', () => {
  const forecast = reports.getStockForecast({ days: '30', page: 1, limit: 10 });
  assert.equal(forecast.days, 30);
  assert.equal(forecast.pagination.total, 3);
  assert.equal(forecast.summary.out_of_stock, 1);
  assert.equal(forecast.summary.reorder, 1);
  assert.equal(forecast.summary.healthy, 1);

  const keyboard = forecast.products.find((item) => item.sku === 'REP-001');
  const hub = forecast.products.find((item) => item.sku === 'REP-002');
  const chair = forecast.products.find((item) => item.sku === 'REP-003');

  assert.equal(keyboard.average_daily_usage, 0);
  assert.equal(keyboard.days_until_stockout, null);
  assert.equal(keyboard.status, 'HEALTHY');
  assert.equal(hub.average_daily_usage, 0.1);
  assert.equal(hub.days_until_stockout, 20);
  assert.equal(hub.status, 'REORDER');
  assert.equal(chair.status, 'OUT_OF_STOCK');
  assert.equal(chair.recommended_order_quantity, 3);
});

test('stock forecast clamps the history window and paginates results', () => {
  const forecast = reports.getStockForecast({ days: '5000', page: 2, limit: 1 });
  assert.equal(forecast.days, 365);
  assert.equal(forecast.pagination.page, 2);
  assert.equal(forecast.products.length, 1);
});

test('empty inventory produces zero-valued summaries instead of nulls', () => {
  db.prepare('DELETE FROM stock_movements').run();
  db.prepare('DELETE FROM products').run();
  db.prepare('DELETE FROM suppliers').run();

  const report = reports.getInventoryReport();
  assert.equal(report.totals.product_count, 0);
  assert.equal(report.totals.units_on_hand, 0);
  assert.equal(report.totals.inventory_value, 0);
  assert.deepEqual(report.categories, []);
  assert.deepEqual(report.suppliers, []);
  assert.equal(report.unassigned.product_count, 0);
});
