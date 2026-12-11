const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-category-performance-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/inventoryCategoryPerformanceService');
const { ValidationError } = require('../src/utils/errors');

function addProduct(suffix, category, quantity, price, reorder) {
  return Number(db.prepare('INSERT INTO products(sku,name,category,quantity,unit_price,reorder_level) VALUES(?,?,?,?,?,?)')
    .run('CAT-' + suffix + '-' + Date.now(), 'Category product ' + suffix, category, quantity, price, reorder).lastInsertRowid);
}

test('aggregates inventory value, demand, low stock and expiry by category', () => {
  const product = addProduct('A', 'Category A', 5, 10, 5);
  addProduct('B', 'Category A', 0, 20, 3);
  db.prepare('INSERT INTO stock_movements(product_id,change_amount,reason,created_at) VALUES(?,?,?,datetime("now","-2 days"))')
    .run(product, -4, 'Sale');
  db.prepare('INSERT INTO stock_movements(product_id,change_amount,reason,created_at) VALUES(?,?,?,datetime("now","-1 days"))')
    .run(product, 3, 'Receipt');
  const expiredProduct = addProduct('EXP', 'Category A', 2, 4, 1);
  db.prepare('INSERT INTO product_batches(product_id,batch_number,quantity_received,quantity_available,expiry_date,unit_cost) VALUES(?,?,?,?,?,?)')
    .run(expiredProduct, 'CAT-EXPIRED-' + Date.now(), 2, 2, '2020-01-01', 2);
  const result = service.getInventoryCategoryPerformance({ history_days: 30, category: 'Category A' });
  assert.equal(result.categories.length, 1);
  assert.equal(result.categories[0].product_count, 3);
  assert.equal(result.categories[0].on_hand_units, 7);
  assert.equal(result.categories[0].retail_inventory_value, 58);
  assert.equal(result.categories[0].outbound_units, 4);
  assert.equal(result.categories[0].inbound_units, 3);
  assert.equal(result.categories[0].out_of_stock_products, 1);
  assert.equal(result.categories[0].expired_batch_units, 2);
});

test('validates the demand history window', () => {
  assert.throws(() => service.getInventoryCategoryPerformance({ history_days: 0 }), ValidationError);
  assert.throws(() => service.getInventoryCategoryPerformance({ history_days: 366 }), ValidationError);
});
