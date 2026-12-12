const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  boundedInteger,
  classifyByAnnualValue
} = require('../src/services/inventoryIntelligenceService');

test('boundedInteger uses the fallback when an optional value is absent', () => {
  assert.equal(boundedInteger(undefined, 30, 7, 365, 'lookback_days'), 30);
  assert.equal(boundedInteger('', 14, 1, 180, 'lead_time_days'), 14);
});

test('boundedInteger accepts integer strings inside the configured range', () => {
  assert.equal(boundedInteger('45', 30, 7, 365, 'lookback_days'), 45);
  assert.equal(boundedInteger('1', 14, 1, 180, 'lead_time_days'), 1);
  assert.equal(boundedInteger('90', 0, 0, 90, 'safety_days'), 90);
});

test('boundedInteger rejects values below the minimum', () => {
  assert.throws(
    () => boundedInteger('6', 30, 7, 365, 'lookback_days'),
    /lookback_days must be an integer/
  );
});

test('boundedInteger rejects values above the maximum', () => {
  assert.throws(
    () => boundedInteger('366', 30, 7, 365, 'lookback_days'),
    /lookback_days must be an integer/
  );
});

test('boundedInteger rejects fractional values', () => {
  assert.throws(
    () => boundedInteger('12.5', 30, 7, 365, 'lookback_days'),
    /lookback_days must be an integer/
  );
});

test('boundedInteger rejects non-numeric values', () => {
  assert.throws(
    () => boundedInteger('many', 30, 7, 365, 'lookback_days'),
    /lookback_days must be an integer/
  );
});

test('ABC classification sorts products by annual inventory value', () => {
  const result = classifyByAnnualValue([
    { sku: 'C-1', annual_value: 5 },
    { sku: 'A-1', annual_value: 80 },
    { sku: 'B-1', annual_value: 15 }
  ]);
  assert.deepEqual(result.map((item) => item.sku), ['A-1', 'B-1', 'C-1']);
});

test('ABC classification assigns A, B, and C by cumulative value share', () => {
  const result = classifyByAnnualValue([
    { sku: 'A-1', annual_value: 80 },
    { sku: 'B-1', annual_value: 15 },
    { sku: 'C-1', annual_value: 5 }
  ]);
  assert.deepEqual(result.map((item) => item.abc_class), ['A', 'B', 'C']);
  assert.equal(result[0].cumulative_value_share, 0.8);
  assert.equal(result[1].cumulative_value_share, 0.95);
  assert.equal(result[2].cumulative_value_share, 1);
});

test('ABC classification uses SKU as a deterministic tie breaker', () => {
  const result = classifyByAnnualValue([
    { sku: 'SKU-Z', annual_value: 10 },
    { sku: 'SKU-A', annual_value: 10 },
    { sku: 'SKU-M', annual_value: 10 }
  ]);
  assert.deepEqual(result.map((item) => item.sku), ['SKU-A', 'SKU-M', 'SKU-Z']);
});

test('ABC classification handles an empty product list', () => {
  assert.deepEqual(classifyByAnnualValue([]), []);
});

test('ABC classification places zero-value products in class C', () => {
  const result = classifyByAnnualValue([
    { sku: 'ZERO-1', annual_value: 0 },
    { sku: 'ZERO-2', annual_value: 0 }
  ]);
  assert.deepEqual(result.map((item) => item.abc_class), ['C', 'C']);
  assert.deepEqual(result.map((item) => item.value_share), [0, 0]);
});

test('ABC classification clamps invalid and negative values to zero', () => {
  const result = classifyByAnnualValue([
    { sku: 'NEG', annual_value: -100 },
    { sku: 'BAD', annual_value: 'not-a-number' },
    { sku: 'GOOD', annual_value: 50 }
  ]);
  assert.equal(result[0].sku, 'GOOD');
  assert.equal(result[0].annual_value, 50);
  assert.equal(result[1].annual_value, 0);
  assert.equal(result[2].annual_value, 0);
});

test('ABC classification preserves original product fields', () => {
  const result = classifyByAnnualValue([
    { id: 7, sku: 'P-7', name: 'Widget', category: 'Tools', annual_value: 25 }
  ]);
  assert.equal(result[0].id, 7);
  assert.equal(result[0].name, 'Widget');
  assert.equal(result[0].category, 'Tools');
});

test('ABC value shares add up to one for positive inventory value', () => {
  const result = classifyByAnnualValue([
    { sku: 'A', annual_value: 60 },
    { sku: 'B', annual_value: 25 },
    { sku: 'C', annual_value: 15 }
  ]);
  const share = result.reduce((sum, item) => sum + item.value_share, 0);
  assert.ok(Math.abs(share - 1) < 1e-10);
});

test('ABC cumulative shares are monotonic', () => {
  const result = classifyByAnnualValue([
    { sku: 'A', annual_value: 50 },
    { sku: 'B', annual_value: 30 },
    { sku: 'C', annual_value: 20 }
  ]);
  for (let index = 1; index < result.length; index += 1) {
    assert.ok(
      result[index].cumulative_value_share >= result[index - 1].cumulative_value_share
    );
  }
});

test('ABC classification does not mutate the input array', () => {
  const input = [
    { sku: 'SECOND', annual_value: 20 },
    { sku: 'FIRST', annual_value: 80 }
  ];
  const before = input.map((item) => ({ ...item }));
  classifyByAnnualValue(input);
  assert.deepEqual(input, before);
});

test('ABC classification returns zero cumulative share when total value is zero', () => {
  const result = classifyByAnnualValue([
    { sku: 'ZERO-A', annual_value: 0 },
    { sku: 'ZERO-B', annual_value: 0 }
  ]);
  assert.deepEqual(result.map((item) => item.cumulative_value_share), [0, 0]);
});

test('boundedInteger rejects unsafe integer values', () => {
  assert.throws(
    () => boundedInteger('9007199254740992', 1, 1, Number.MAX_SAFE_INTEGER, 'page'),
    /page must be an integer/
  );
});
