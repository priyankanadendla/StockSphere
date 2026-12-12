const db = require('../db');
const { ValidationError } = require('../utils/errors');

function boundedInteger(value, fallback, minimum, maximum, name) {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new ValidationError(name + ' must be an integer between ' + minimum + ' and ' + maximum);
  }
  return parsed;
}

function classifyByAnnualValue(products = []) {
  const ranked = products.map((product) => ({
    ...product,
    annual_value: Math.max(0, Number(product.annual_value) || 0)
  })).sort((a, b) => b.annual_value - a.annual_value || String(a.sku).localeCompare(String(b.sku)));
  const total = ranked.reduce((sum, item) => sum + item.annual_value, 0);
  let cumulative = 0;
  return ranked.map((item) => {
    cumulative += item.annual_value;
    const share = total > 0 ? cumulative / total : 0;
    const classification = total === 0 ? 'C' : share <= 0.8 ? 'A' : share <= 0.95 ? 'B' : 'C';
    return {
      ...item,
      value_share: total > 0 ? item.annual_value / total : 0,
      cumulative_value_share: share,
      abc_class: classification
    };
  });
}

function getAbcAnalysis() {
  const products = db.prepare(`
    SELECT p.id, p.sku, p.name, p.category, p.quantity, p.unit_price,
      p.quantity * p.unit_price AS annual_value
    FROM products p
    ORDER BY annual_value DESC, p.sku ASC
  `).all();
  const classified = classifyByAnnualValue(products);
  const totals = classified.reduce((result, product) => {
    const key = product.abc_class;
    result[key].product_count += 1;
    result[key].inventory_value += product.annual_value;
    return result;
  }, {
    A: { product_count: 0, inventory_value: 0 },
    B: { product_count: 0, inventory_value: 0 },
    C: { product_count: 0, inventory_value: 0 }
  });
  return { total_value: classified.reduce((sum, item) => sum + item.annual_value, 0), totals, products: classified };
}

function getDemandForecast(options = {}) {
  const lookbackDays = boundedInteger(options.lookback_days, 30, 7, 365, 'lookback_days');
  const leadTimeDays = boundedInteger(options.lead_time_days, 14, 1, 180, 'lead_time_days');
  const safetyDays = boundedInteger(options.safety_days, 0, 0, 90, 'safety_days');
  const products = db.prepare(`
    SELECT p.id, p.sku, p.name, p.category, p.quantity, p.reorder_level,
      p.unit_price, s.name AS supplier_name,
      COALESCE(SUM(CASE WHEN sm.change_amount < 0 THEN ABS(sm.change_amount) ELSE 0 END), 0) AS units_sold
    FROM products p
    LEFT JOIN suppliers s ON s.id = p.supplier_id
    LEFT JOIN stock_movements sm
      ON sm.product_id = p.id
      AND date(sm.created_at) >= date('now', @lookback)
    GROUP BY p.id, p.sku, p.name, p.category, p.quantity,
      p.reorder_level, p.unit_price, s.name
    ORDER BY p.name ASC
  `).all({ lookback: '-' + lookbackDays + ' days' });

  const rows = products.map((product) => {
    const averageDailyDemand = Number(product.units_sold) / lookbackDays;
    const daysOfCover = averageDailyDemand > 0
      ? Number(product.quantity) / averageDailyDemand
      : null;
    const safetyStock = Math.ceil(averageDailyDemand * safetyDays);
    const reorderPoint = Math.ceil(averageDailyDemand * leadTimeDays) + safetyStock;
    const suggestedQuantity = Math.max(0, reorderPoint - Number(product.quantity));
    return {
      ...product,
      average_daily_demand: Number(averageDailyDemand.toFixed(3)),
      days_of_cover: daysOfCover === null ? null : Number(daysOfCover.toFixed(1)),
      reorder_point: reorderPoint,
      suggested_order_quantity: suggestedQuantity,
      estimated_order_cost: Number((suggestedQuantity * Number(product.unit_price)).toFixed(2)),
      forecast_status: suggestedQuantity > 0 ? 'REORDER' : 'SUFFICIENT'
    };
  });

  return {
    parameters: { lookback_days: lookbackDays, lead_time_days: leadTimeDays, safety_days: safetyDays },
    products: rows,
    reorder_count: rows.filter((row) => row.suggested_order_quantity > 0).length,
    estimated_order_cost: Number(rows.reduce((sum, row) => sum + row.estimated_order_cost, 0).toFixed(2))
  };
}

function getInventoryExceptions() {
  const products = db.prepare(`
    SELECT p.id, p.sku, p.name, p.quantity, p.reorder_level, p.unit_price,
      p.updated_at, s.name AS supplier_name,
      CASE
        WHEN p.quantity = 0 THEN 'OUT_OF_STOCK'
        WHEN p.quantity < p.reorder_level THEN 'BELOW_REORDER_LEVEL'
        WHEN p.quantity = p.reorder_level THEN 'AT_REORDER_LEVEL'
        ELSE 'HEALTHY'
      END AS exception_type
    FROM products p
    LEFT JOIN suppliers s ON s.id = p.supplier_id
    WHERE p.quantity <= p.reorder_level
    ORDER BY p.quantity ASC, p.name ASC
  `).all();
  return {
    count: products.length,
    estimated_restock_value: Number(products.reduce(
      (sum, product) => sum + Math.max(0, product.reorder_level - product.quantity) * product.unit_price,
      0
    ).toFixed(2)),
    products
  };
}

module.exports = {
  boundedInteger,
  classifyByAnnualValue,
  getAbcAnalysis,
  getDemandForecast,
  getInventoryExceptions
};
