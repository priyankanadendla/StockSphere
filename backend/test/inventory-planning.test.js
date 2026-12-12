const { test } = require('node:test');
const assert = require('node:assert/strict');
const { calculateDemandMetrics, calculateReorderPlan } = require('../src/services/inventoryPlanningService');
test('demand metrics calculate total and average over observation window', () => {
  const result = calculateDemandMetrics([2, 0, 4, 2], 4);
  assert.equal(result.totalDemand, 8); assert.equal(result.averageDailyDemand, 2); assert.equal(result.observedDays, 4);
});
test('empty demand is safe and reports zero average', () => {
  const result = calculateDemandMetrics([], 0);
  assert.equal(result.totalDemand, 0); assert.equal(result.averageDailyDemand, 0); assert.equal(result.observedDays, 1);
});
test('reorder plan combines lead-time demand, safety stock and review horizon', () => {
  const result = calculateReorderPlan({ quantity: 10, reorderLevel: 8, averageDailyDemand: 2, dailyStandardDeviation: 1, leadTimeDays: 5, reviewPeriodDays: 10, serviceLevel: 2 });
  assert.equal(result.leadTimeDemand, 10); assert.equal(result.safetyStock, 5); assert.equal(result.reorderPoint, 15); assert.equal(result.targetStock, 35); assert.equal(result.suggestedOrderQuantity, 25); assert.equal(result.status, 'REORDER_NOW');
});
test('healthy inventory does not produce a negative purchase suggestion', () => {
  const result = calculateReorderPlan({ quantity: 100, reorderLevel: 5, averageDailyDemand: 1, dailyStandardDeviation: 0, leadTimeDays: 2, reviewPeriodDays: 5 });
  assert.equal(result.suggestedOrderQuantity, 0); assert.equal(result.status, 'HEALTHY');
});
test('zero demand uses null days of cover instead of infinity', () => { assert.equal(calculateReorderPlan({ quantity: 4 }).daysOfCover, null); });
test('reorder planning validates numeric bounds', () => {
  assert.throws(() => calculateReorderPlan({ quantity: -1 }), /quantity must be between/);
  assert.throws(() => calculateReorderPlan({ leadTimeDays: 0 }), /leadTimeDays must be an integer/);
  assert.throws(() => calculateReorderPlan({ serviceLevel: 9 }), /serviceLevel must be between/);
});

test('demand variability includes zero-demand days in the observation window', () => {
  const result = calculateDemandMetrics([4, 0], 4);
  assert.equal(result.averageDailyDemand, 1);
  assert.equal(result.dailyStandardDeviation, Math.sqrt(3));
});
