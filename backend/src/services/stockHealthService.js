const db = require('../db');
const { ValidationError } = require('../utils/errors');

function parseWindow(value, fallback, field) {
  if (value === undefined || value === null || value === '') return fallback;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > 365) {
    throw new ValidationError(field + ' must be an integer between 1 and 365');
  }
  return number;
}

function evaluateStockHealth(product, options = {}) {
  const quantity = Math.max(0, Number(product.quantity) || 0);
  const reorderLevel = Math.max(0, Number(product.reorder_level) || 0);
  const dailyDemand = Math.max(0, Number(product.units_out) || 0) /
    Math.max(1, Number(options.lookback_days) || 30);
  const daysOfCover = dailyDemand > 0 ? quantity / dailyDemand : null;
  const staleDays = product.days_since_movement === null || product.days_since_movement === undefined
    ? Number.NaN
    : Number(product.days_since_movement);
  const staleThreshold = Number(options.stale_days) || 60;
  let status = 'HEALTHY';

  if (quantity === 0) status = 'OUT_OF_STOCK';
  else if (quantity <= reorderLevel || (daysOfCover !== null && daysOfCover <= 7)) {
    status = 'LOW_COVER';
  } else if (dailyDemand === 0 && (!Number.isFinite(staleDays) || staleDays >= staleThreshold)) {
    status = 'NO_RECENT_MOVEMENT';
  } else if (daysOfCover !== null && daysOfCover >= 180) {
    status = 'SLOW_MOVING';
  }

  return {
    ...product,
    average_daily_demand: Number(dailyDemand.toFixed(3)),
    days_of_cover: daysOfCover === null ? null : Number(daysOfCover.toFixed(1)),
    health_status: status,
    inventory_value: Number((quantity * Number(product.unit_price || 0)).toFixed(2))
  };
}

function getStockHealth(options = {}) {
  const lookbackDays = parseWindow(options.lookback_days, 30, 'lookback_days');
  const staleDays = parseWindow(options.stale_days, 60, 'stale_days');
  const category = String(options.category || '').trim().slice(0, 100);
  const conditions = [];
  const params = {
    lookback: '-' + lookbackDays + ' days',
    stale: '-' + staleDays + ' days'
  };
  if (category) {
    conditions.push('p.category = @category');
    params.category = category;
  }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const products = db.prepare(`
    SELECT p.id, p.sku, p.name, p.category, p.quantity, p.reorder_level,
      p.unit_price, s.name AS supplier_name,
      COALESCE(SUM(CASE WHEN sm.change_amount < 0 THEN ABS(sm.change_amount) ELSE 0 END), 0) AS units_out,
      (SELECT CAST(julianday('now') - julianday(MAX(sm2.created_at)) AS INTEGER)
       FROM stock_movements sm2 WHERE sm2.product_id = p.id) AS days_since_movement
    FROM products p
    LEFT JOIN suppliers s ON s.id = p.supplier_id
    LEFT JOIN stock_movements sm ON sm.product_id = p.id
      AND date(sm.created_at) >= date('now', @lookback)
    ${where}
    GROUP BY p.id, p.sku, p.name, p.category, p.quantity,
      p.reorder_level, p.unit_price, s.name
    ORDER BY p.name ASC
  `).all(params);
  const evaluated = products.map((product) => evaluateStockHealth(product, {
    lookback_days: lookbackDays,
    stale_days: staleDays
  }));
  const summary = evaluated.reduce((result, product) => {
    result[product.health_status].count += 1;
    result[product.health_status].inventory_value += product.inventory_value;
    return result;
  }, {
    OUT_OF_STOCK: { count: 0, inventory_value: 0 },
    LOW_COVER: { count: 0, inventory_value: 0 },
    NO_RECENT_MOVEMENT: { count: 0, inventory_value: 0 },
    SLOW_MOVING: { count: 0, inventory_value: 0 },
    HEALTHY: { count: 0, inventory_value: 0 }
  });
  for (const value of Object.values(summary)) {
    value.inventory_value = Number(value.inventory_value.toFixed(2));
  }
  return {
    parameters: { lookback_days: lookbackDays, stale_days: staleDays },
    summary,
    products: evaluated
  };
}

module.exports = {
  parseWindow,
  evaluateStockHealth,
  getStockHealth
};
