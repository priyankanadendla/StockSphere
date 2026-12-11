const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-demand-forecast-${process.pid}-${Date.now()}.db`);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const products = require('../src/services/productService');
const forecastService = require('../src/services/inventoryDemandForecastService');
const { ValidationError } = require('../src/utils/errors');

function addOutboundMovement(productId, quantity, daysAgo) {
  db.prepare(`
    INSERT INTO stock_movements (product_id, change_amount, reason, note, created_at)
    VALUES (?, ?, 'Sale', 'Demand forecast test movement', datetime('now', ?))
  `).run(productId, -quantity, `-${daysAgo} days`);
}

test('forecasts demand from actual outbound movements and calculates cover and reorder quantity', () => {
  const product = products.createProduct({
    sku: `FORECAST-${Date.now()}`,
    name: 'Forecast fixture',
    quantity: 20,
    reorder_level: 5,
    unit_price: 3
  });
  addOutboundMovement(product.id, 30, 5);
  addOutboundMovement(product.id, 30, 15);

  const result = forecastService.getDemandForecast({
    history_days: 30,
    forecast_days: 15,
    product_id: product.id
  });
  const item = result.forecasts[0];

  assert.equal(item.outbound_units, 60);
  assert.equal(item.outbound_movement_count, 2);
  assert.equal(item.average_daily_demand, 2);
  assert.equal(item.forecast_demand, 30);
  assert.equal(item.projected_quantity, -10);
  assert.equal(item.days_of_cover, 10);
  assert.equal(item.recommended_reorder_quantity, 15);
  assert.equal(item.risk, 'SHORTAGE');
  assert.equal(result.summary.shortage_products, 1);
});

test('marks products without outbound history instead of fabricating a forecast', () => {
  const product = products.createProduct({
    sku: `NO-DEMAND-${Date.now()}`,
    name: 'No demand history fixture',
    quantity: 12,
    reorder_level: 3,
    unit_price: 1
  });

  const result = forecastService.getDemandForecast({ product_id: product.id });
  assert.equal(result.forecasts[0].outbound_units, 0);
  assert.equal(result.forecasts[0].forecast_demand, 0);
  assert.equal(result.forecasts[0].recommended_reorder_quantity, null);
  assert.equal(result.forecasts[0].risk, 'NO_DEMAND_HISTORY');
  assert.equal(result.summary.without_demand_history, 1);
});

test('validates forecast windows and product identifiers', () => {
  assert.throws(() => forecastService.getDemandForecast({ history_days: 0 }), ValidationError);
  assert.throws(() => forecastService.getDemandForecast({ forecast_days: 366 }), ValidationError);
  assert.throws(() => forecastService.getDemandForecast({ history_days: 2.5 }), ValidationError);
  assert.throws(() => forecastService.getDemandForecast({ product_id: 'invalid' }), ValidationError);
  assert.throws(() => forecastService.getDemandForecast({ product_id: 999999 }), ValidationError);
});
