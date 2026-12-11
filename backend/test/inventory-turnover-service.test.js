const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-turnover-' + process.pid + '-' + Date.now() + '.db');

const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const productService = require('../src/services/productService');
const service = require('../src/services/inventoryTurnoverService');
const { ValidationError } = require('../src/utils/errors');

function createProduct(suffix, quantity, price) {
  const product = productService.createProduct({
    sku: 'TURN-' + suffix + '-' + Date.now(),
    name: 'Turnover fixture ' + suffix,
    category: 'Turnover Test',
    quantity,
    unit_price: price
  });
  db.prepare(\"UPDATE stock_movements SET created_at = datetime('now', '-400 days') WHERE product_id = ? AND reason = 'Initial stock'\").run(product.id);
  return product;
}

function addMovement(productId, amount, daysAgo) {
  db.prepare(
    'INSERT INTO stock_movements(product_id, change_amount, reason, note, created_at) ' +
    'VALUES(?, ?, ?, ?, datetime("now", ?))'
  ).run(productId, amount, amount < 0 ? 'Sale' : 'Receipt', 'Turnover test fixture', '-' + daysAgo + ' days');
}

test('calculates opening stock, average inventory, turnover and inventory days', () => {
  const product = createProduct('ACTIVE', 80, 5);
  addMovement(product.id, -20, 10);
  addMovement(product.id, 10, 5);

  const result = service.getInventoryTurnover({ period_days: 30, product_id: product.id });
  const row = result.products[0];
  assert.equal(row.closing_quantity, 80);
  assert.equal(row.net_movement, -10);
  assert.equal(row.opening_quantity, 90);
  assert.equal(row.average_inventory, 85);
  assert.equal(row.outbound_units, 20);
  assert.equal(row.inbound_units, 10);
  assert.equal(row.inventory_turnover_ratio, 0.235);
  assert.equal(row.days_inventory_on_hand, 127.5);
  assert.equal(row.average_inventory_value, 425);
  assert.equal(row.movement_status, 'ACTIVE');
});

test('identifies products without outbound history and aged movement', () => {
  const neverMoved = createProduct('NEVER', 12, 3);
  const oldMovement = createProduct('OLD', 20, 4);
  addMovement(oldMovement.id, -2, 210);

  const result = service.getInventoryTurnover({ period_days: 30, category: 'Turnover Test' });
  const byId = new Map(result.products.map((item) => [item.product_id, item]));
  assert.equal(byId.get(neverMoved.id).movement_status, 'NO_OUTBOUND_HISTORY');
  assert.equal(byId.get(oldMovement.id).movement_status, 'DEAD_STOCK');
  assert.equal(result.summary.dead_stock, 1);
  assert.equal(result.summary.no_outbound_history, 1);
});

test('validates report period and filter identifiers', () => {
  assert.throws(() => service.getInventoryTurnover({ period_days: 0 }), ValidationError);
  assert.throws(() => service.getInventoryTurnover({ period_days: 731 }), ValidationError);
  assert.throws(() => service.getInventoryTurnover({ product_id: 'invalid' }), ValidationError);
  assert.throws(() => service.getInventoryTurnover({ supplier_id: -4 }), ValidationError);
});
