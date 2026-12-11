const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-demand-backtest-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/demandForecastBacktestService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function addProduct(suffix) {
  return Number(db.prepare('INSERT INTO products(sku,name,quantity,unit_price) VALUES(?,?,?,?)')
    .run('BT-' + suffix + '-' + Date.now(), 'Backtest product ' + suffix, 20, 2).lastInsertRowid);
}
function addMovement(productId, amount, daysAgo) {
  db.prepare('INSERT INTO stock_movements(product_id,change_amount,reason,created_at) VALUES(?,?,?,datetime("now",?))')
    .run(productId, -amount, 'Sale', '-' + daysAgo + ' days');
}

test('evaluates a training-period average against held-out actual demand', () => {
  const productId = addProduct('HISTORY');
  for (let day = 7; day <= 29; day += 1) addMovement(productId, 2, day);
  for (let day = 0; day <= 6; day += 1) addMovement(productId, 3, day);
  const result = service.getDemandForecastBacktest({ product_id: productId, history_days: 30, test_days: 7 });
  const product = result.products[0];
  assert.equal(product.training_units, 46);
  assert.equal(product.average_daily_training_demand, 2);
  assert.equal(product.forecast_test_units, 14);
  assert.equal(product.actual_test_units, 21);
  assert.equal(product.evaluation_status, 'UNDER_FORECAST');
  assert.equal(result.summary.weighted_absolute_percentage_error, 33.33);
});

test('returns no-training-history instead of fabricating a forecast', () => {
  const productId = addProduct('EMPTY');
  const result = service.getDemandForecastBacktest({ product_id: productId, history_days: 30, test_days: 7 });
  assert.equal(result.products[0].evaluation_status, 'NO_TRAINING_HISTORY');
  assert.equal(result.products[0].forecast_test_units, null);
});

test('validates windows and product ID', () => {
  assert.throws(() => service.getDemandForecastBacktest({ history_days: 10 }), ValidationError);
  assert.throws(() => service.getDemandForecastBacktest({ history_days: 30, test_days: 30 }), ValidationError);
  assert.throws(() => service.getDemandForecastBacktest({ product_id: 999999 }), NotFoundError);
});
