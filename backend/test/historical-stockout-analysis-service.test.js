const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-stockout-history-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/historicalStockoutAnalysisService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function addProduct(suffix, quantity) {
  return Number(db.prepare('INSERT INTO products(sku,name,category,quantity,unit_price,reorder_level) VALUES(?,?,?,?,?,?)')
    .run('HIST-' + suffix + '-' + Date.now(), 'Historical product ' + suffix, 'Stockout Test', quantity, 2, 5).lastInsertRowid);
}
function movement(productId, amount, daysAgo) {
  db.prepare('INSERT INTO stock_movements(product_id,change_amount,reason,created_at) VALUES(?,?,?,datetime("now",?))')
    .run(productId, amount, 'Recorded movement', '-' + daysAgo + ' days');
}

test('reconstructs daily stock and identifies stockout intervals', () => {
  const productId = addProduct('OUT', 5);
  movement(productId, -10, 2);
  movement(productId, 5, 1);
  const result = service.getHistoricalStockoutAnalysis({ product_id: productId, history_days: 7, include_daily: true });
  const product = result.products[0];
  assert.equal(product.opening_quantity, 10);
  assert.equal(product.stockout_days, 1);
  assert.equal(product.stockout_events, 1);
  assert.equal(product.first_stockout_date, product.last_stockout_date);
  assert.equal(product.history_status, 'STOCKOUT_OBSERVED');
  assert.equal(product.daily.length, 7);
});

test('marks products without movement history instead of estimating a stockout', () => {
  const productId = addProduct('NONE', 10);
  const result = service.getHistoricalStockoutAnalysis({ product_id: productId });
  assert.equal(result.products[0].history_status, 'NO_MOVEMENT_HISTORY');
  assert.equal(result.products[0].stockout_days, null);
});

test('validates history window and product filter', () => {
  assert.throws(() => service.getHistoricalStockoutAnalysis({ history_days: 2 }), ValidationError);
  assert.throws(() => service.getHistoricalStockoutAnalysis({ product_id: 999999 }), NotFoundError);
});
