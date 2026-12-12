const db = require('../db');
const { ValidationError } = require('../utils/errors');
const DEFAULTS = Object.freeze({ historyDays: 90, leadTimeDays: 7, reviewPeriodDays: 30, serviceLevel: 1.65 });
function boundedInteger(value, fallback, min, max, field) {
  const parsed = value === undefined || value === null || value === '' ? fallback : Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) throw new ValidationError(`${field} must be an integer between ${min} and ${max}`);
  return parsed;
}
function finiteNumber(value, fallback, min, max, field) {
  const parsed = value === undefined || value === null || value === '' ? fallback : Number(value);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) throw new ValidationError(`${field} must be between ${min} and ${max}`);
  return parsed;
}
function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}
function calculateDemandMetrics(dailyOutflow, historyDays) {
  const values = Array.isArray(dailyOutflow) ? dailyOutflow : [];
  const days = Math.max(1, Number(historyDays) || values.length || 1);
  const totalDemand = values.reduce((sum, value) => sum + Math.max(0, Number(value) || 0), 0);
  const averageDailyDemand = totalDemand / days;
  const sumOfSquares = values.reduce((sum, value) => sum + Math.max(0, Number(value) || 0) ** 2, 0);
  const variance = Math.max(0, sumOfSquares / days - averageDailyDemand ** 2);
  return { totalDemand, averageDailyDemand, dailyStandardDeviation: Math.sqrt(variance), observedDays: days };
}
function calculateReorderPlan(input = {}) {
  const quantity = finiteNumber(input.quantity, 0, 0, Number.MAX_SAFE_INTEGER, 'quantity');
  const reorderLevel = finiteNumber(input.reorderLevel, 0, 0, Number.MAX_SAFE_INTEGER, 'reorderLevel');
  const averageDailyDemand = finiteNumber(input.averageDailyDemand, 0, 0, Number.MAX_SAFE_INTEGER, 'averageDailyDemand');
  const dailyStandardDeviation = finiteNumber(input.dailyStandardDeviation, 0, 0, Number.MAX_SAFE_INTEGER, 'dailyStandardDeviation');
  const leadTimeDays = boundedInteger(input.leadTimeDays, DEFAULTS.leadTimeDays, 1, 365, 'leadTimeDays');
  const reviewPeriodDays = boundedInteger(input.reviewPeriodDays, DEFAULTS.reviewPeriodDays, 1, 365, 'reviewPeriodDays');
  const serviceLevel = finiteNumber(input.serviceLevel, DEFAULTS.serviceLevel, 0, 4, 'serviceLevel');
  const safetyStock = Math.ceil(serviceLevel * dailyStandardDeviation * Math.sqrt(leadTimeDays));
  const leadTimeDemand = averageDailyDemand * leadTimeDays;
  const reorderPoint = Math.ceil(leadTimeDemand + safetyStock);
  const targetStock = Math.ceil(reorderPoint + averageDailyDemand * reviewPeriodDays);
  const suggestedOrderQuantity = Math.max(0, targetStock - quantity);
  const daysOfCover = averageDailyDemand > 0 ? quantity / averageDailyDemand : null;
  const status = quantity <= reorderPoint ? 'REORDER_NOW' : quantity <= reorderLevel ? 'BELOW_CONFIGURED_LEVEL' : 'HEALTHY';
  return { status, quantity, configuredReorderLevel: reorderLevel, averageDailyDemand: round(averageDailyDemand, 3), leadTimeDays, leadTimeDemand: round(leadTimeDemand), safetyStock, reorderPoint, targetStock, suggestedOrderQuantity, daysOfCover: daysOfCover === null ? null : round(daysOfCover, 1) };
}
function getDemandByProduct(historyDays) {
  return db.prepare(`SELECT p.id AS product_id, date(sm.created_at) AS movement_date, COALESCE(SUM(CASE WHEN sm.change_amount < 0 THEN ABS(sm.change_amount) ELSE 0 END), 0) AS daily_units_out, COUNT(sm.id) AS movement_count FROM products p LEFT JOIN stock_movements sm ON sm.product_id = p.id AND sm.created_at >= datetime('now', @lookback) GROUP BY p.id, date(sm.created_at)`).all({ lookback: `-${historyDays} days` });
}
function listReorderRecommendations(options = {}) {
  const historyDays = boundedInteger(options.historyDays, DEFAULTS.historyDays, 7, 730, 'historyDays');
  const leadTimeDays = boundedInteger(options.leadTimeDays, DEFAULTS.leadTimeDays, 1, 365, 'leadTimeDays');
  const reviewPeriodDays = boundedInteger(options.reviewPeriodDays, DEFAULTS.reviewPeriodDays, 1, 365, 'reviewPeriodDays');
  const serviceLevel = finiteNumber(options.serviceLevel, DEFAULTS.serviceLevel, 0, 4, 'serviceLevel');
  const search = String(options.search || '').trim().slice(0, 100);
  const demandRows = getDemandByProduct(historyDays);
  const demands = new Map();
  for (const row of demandRows) {
    if (!demands.has(row.product_id)) demands.set(row.product_id, { dailyOutflow: [], movementCount: 0 });
    const demand = demands.get(row.product_id);
    if (row.movement_date) demand.dailyOutflow.push(Number(row.daily_units_out) || 0);
    demand.movementCount += Number(row.movement_count) || 0;
  }
  const products = db.prepare(`SELECT p.id, p.sku, p.name, p.category, p.quantity, p.reorder_level, p.unit_price, p.supplier_id, s.name AS supplier_name FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id WHERE (@search = '' OR p.name LIKE @pattern OR p.sku LIKE @pattern OR p.category LIKE @pattern) ORDER BY p.name COLLATE NOCASE ASC, p.id ASC`).all({ search, pattern: `%${search}%` });
  const recommendations = products.map(product => {
    const demand = demands.get(product.id) || { dailyOutflow: [], movementCount: 0 };
    const metrics = calculateDemandMetrics(demand.dailyOutflow, historyDays);
    const plan = calculateReorderPlan({ quantity: product.quantity, reorderLevel: product.reorder_level, averageDailyDemand: metrics.averageDailyDemand, dailyStandardDeviation: metrics.dailyStandardDeviation, leadTimeDays, reviewPeriodDays, serviceLevel });
    return { ...product, ...plan, estimatedOrderCost: round(plan.suggestedOrderQuantity * product.unit_price), movementCount: demand.movementCount, demandObservedDays: demand.dailyOutflow.length };
  });
  const summary = recommendations.reduce((result, item) => {
    result.totalProducts += 1; result.inventoryValue += item.quantity * item.unit_price;
    if (item.status !== 'HEALTHY') result.productsToReview += 1;
    if (item.status === 'REORDER_NOW') { result.productsToReorder += 1; result.suggestedUnits += item.suggestedOrderQuantity; result.estimatedPurchaseCost += item.estimatedOrderCost; }
    return result;
  }, { totalProducts: 0, productsToReview: 0, productsToReorder: 0, suggestedUnits: 0, estimatedPurchaseCost: 0, inventoryValue: 0 });
  return { parameters: { historyDays, leadTimeDays, reviewPeriodDays, serviceLevel }, summary: { ...summary, inventoryValue: round(summary.inventoryValue), estimatedPurchaseCost: round(summary.estimatedPurchaseCost) }, recommendations };
}
function getInventoryValuation(options = {}) {
  const groupBy = String(options.groupBy || 'category');
  const allowedGroups = { category: 'p.category', supplier: "COALESCE(s.name, 'Unassigned')" };
  if (!Object.prototype.hasOwnProperty.call(allowedGroups, groupBy)) throw new ValidationError('groupBy must be category or supplier');
  const expression = allowedGroups[groupBy];
  const rows = db.prepare(`SELECT ${expression} AS group_name, COUNT(p.id) AS product_count, COALESCE(SUM(p.quantity), 0) AS total_units, COALESCE(SUM(p.quantity * p.unit_price), 0) AS total_value, COALESCE(SUM(CASE WHEN p.quantity <= p.reorder_level THEN 1 ELSE 0 END), 0) AS low_stock_count FROM products p LEFT JOIN suppliers s ON s.id = p.supplier_id GROUP BY ${expression} ORDER BY total_value DESC, group_name COLLATE NOCASE ASC`).all();
  const totals = rows.reduce((result, row) => { result.productCount += row.product_count; result.totalUnits += row.total_units; result.totalValue += row.total_value; result.lowStockProducts += row.low_stock_count; return result; }, { productCount: 0, totalUnits: 0, totalValue: 0, lowStockProducts: 0 });
  return { groupBy, groups: rows.map(row => ({ ...row, totalValue: round(row.total_value), averageUnitValue: row.total_units > 0 ? round(row.total_value / row.total_units) : 0 })), totals: { ...totals, totalValue: round(totals.totalValue) } };
}
module.exports = { DEFAULTS, calculateDemandMetrics, calculateReorderPlan, listReorderRecommendations, getInventoryValuation };
