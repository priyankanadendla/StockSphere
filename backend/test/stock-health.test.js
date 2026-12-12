const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  parseWindow,
  evaluateStockHealth
} = require('../src/services/stockHealthService');

test('parseWindow applies a default when no value is supplied', () => {
  assert.equal(parseWindow(undefined, 30, 'lookback_days'), 30);
});

test('parseWindow accepts integer values within the supported range', () => {
  assert.equal(parseWindow('120', 30, 'lookback_days'), 120);
  assert.equal(parseWindow('1', 60, 'stale_days'), 1);
});

test('parseWindow rejects values outside the supported range', () => {
  assert.throws(() => parseWindow('0', 30, 'lookback_days'), /between 1 and 365/);
  assert.throws(() => parseWindow('366', 30, 'lookback_days'), /between 1 and 365/);
});

test('parseWindow rejects fractional and non-numeric values', () => {
  assert.throws(() => parseWindow('3.5', 30, 'lookback_days'), /must be an integer/);
  assert.throws(() => parseWindow('last month', 30, 'lookback_days'), /must be an integer/);
});

test('stock health identifies zero quantity as out of stock', () => {
  const result = evaluateStockHealth({
    sku: 'ZERO',
    quantity: 0,
    reorder_level: 4,
    unit_price: 20,
    units_out: 10,
    days_since_movement: 1
  });
  assert.equal(result.health_status, 'OUT_OF_STOCK');
  assert.equal(result.inventory_value, 0);
});

test('stock health identifies quantities at reorder level as low cover', () => {
  const result = evaluateStockHealth({
    quantity: 5,
    reorder_level: 5,
    unit_price: 10,
    units_out: 30,
    days_since_movement: 2
  }, { lookback_days: 30 });
  assert.equal(result.health_status, 'LOW_COVER');
});

test('stock health identifies products with seven or fewer days of cover', () => {
  const result = evaluateStockHealth({
    quantity: 7,
    reorder_level: 1,
    unit_price: 4,
    units_out: 30,
    days_since_movement: 1
  }, { lookback_days: 30 });
  assert.equal(result.days_of_cover, 7);
  assert.equal(result.health_status, 'LOW_COVER');
});

test('stock health identifies never-moved products as no recent movement', () => {
  const result = evaluateStockHealth({
    quantity: 10,
    reorder_level: 2,
    unit_price: 3,
    units_out: 0,
    days_since_movement: null
  }, { stale_days: 60 });
  assert.equal(result.health_status, 'NO_RECENT_MOVEMENT');
});

test('stock health identifies old products with no recent movement', () => {
  const result = evaluateStockHealth({
    quantity: 10,
    reorder_level: 2,
    unit_price: 3,
    units_out: 0,
    days_since_movement: 90
  }, { stale_days: 60 });
  assert.equal(result.health_status, 'NO_RECENT_MOVEMENT');
});

test('stock health identifies products with at least 180 days of cover as slow moving', () => {
  const result = evaluateStockHealth({
    quantity: 180,
    reorder_level: 2,
    unit_price: 2,
    units_out: 30,
    days_since_movement: 1
  }, { lookback_days: 30 });
  assert.equal(result.days_of_cover, 180);
  assert.equal(result.health_status, 'SLOW_MOVING');
});

test('stock health marks adequate moving stock as healthy', () => {
  const result = evaluateStockHealth({
    quantity: 100,
    reorder_level: 5,
    unit_price: 2.5,
    units_out: 30,
    days_since_movement: 1
  }, { lookback_days: 30 });
  assert.equal(result.health_status, 'HEALTHY');
  assert.equal(result.inventory_value, 250);
});

test('stock health returns null cover when there is no demand history', () => {
  const result = evaluateStockHealth({
    quantity: 10,
    reorder_level: 2,
    unit_price: 3,
    units_out: 0,
    days_since_movement: 2
  });
  assert.equal(result.days_of_cover, null);
});

test('stock health rounds daily demand and days of cover consistently', () => {
  const result = evaluateStockHealth({
    quantity: 10,
    reorder_level: 1,
    unit_price: 3,
    units_out: 7,
    days_since_movement: 1
  }, { lookback_days: 30 });
  assert.equal(result.average_daily_demand, 0.233);
  assert.equal(result.days_of_cover, 42.9);
});

test('stock health preserves identifying product fields', () => {
  const result = evaluateStockHealth({
    id: 9,
    sku: 'P-9',
    name: 'Example',
    quantity: 8,
    reorder_level: 2,
    unit_price: 5,
    units_out: 4,
    days_since_movement: 1
  });
  assert.equal(result.id, 9);
  assert.equal(result.sku, 'P-9');
  assert.equal(result.name, 'Example');
});
