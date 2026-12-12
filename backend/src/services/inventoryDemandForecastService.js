const db = require('../db');
const { ValidationError } = require('../utils/errors');

const DEFAULT_HISTORY_DAYS = 90;
const DEFAULT_FORECAST_DAYS = 30;
const MAX_WINDOW_DAYS = 365;

function parseWindow(value, fallback, field) {
  if (value === undefined || value === null || value === '') return fallback;
  const days = Number(value);
  if (!Number.isSafeInteger(days) || days < 1 || days > MAX_WINDOW_DAYS) {
    throw new ValidationError(`${field} must be a whole number between 1 and ${MAX_WINDOW_DAYS}`);
  }
  return days;
}

function getDemandForecast(options = {}) {
  const historyDays = parseWindow(options.history_days, DEFAULT_HISTORY_DAYS, 'history_days');
  const forecastDays = parseWindow(options.forecast_days, DEFAULT_FORECAST_DAYS, 'forecast_days');
  const params = { historyDays };
  let productFilter = '';

  if (options.product_id !== undefined) {
    const productId = Number(options.product_id);
    if (!Number.isSafeInteger(productId) || productId < 1) {
      throw new ValidationError('Invalid product_id');
    }
    if (!db.prepare('SELECT id FROM products WHERE id = ?').get(productId)) {
      throw new ValidationError('Product not found');
    }
    productFilter = 'WHERE p.id = @productId';
    params.productId = productId;
  }

  const rows = db.prepare(`
    SELECT
      p.id AS product_id,
      p.sku,
      p.name AS product_name,
      p.category,
      p.quantity AS current_quantity,
      p.reorder_level,
      COUNT(sm.id) AS outbound_movement_count,
      COALESCE(SUM(ABS(sm.change_amount)), 0) AS outbound_units
    FROM products p
    LEFT JOIN stock_movements sm
      ON sm.product_id = p.id
      AND sm.change_amount < 0
      AND date(sm.created_at) >= date('now', '-' || @historyDays || ' days')
      AND date(sm.created_at) <= date('now')
    ${productFilter}
    GROUP BY p.id
    ORDER BY p.name COLLATE NOCASE, p.sku COLLATE NOCASE
  `).all(params);

  const forecasts = rows.map((row) => {
    const averageDailyDemand = row.outbound_units / historyDays;
    const forecastDemand = Math.ceil(averageDailyDemand * forecastDays);
    const projectedQuantity = row.current_quantity - forecastDemand;
    const daysOfCover = averageDailyDemand > 0
      ? Number((row.current_quantity / averageDailyDemand).toFixed(1))
      : null;
    const recommendedReorderQuantity = row.outbound_movement_count > 0
      ? Math.max(0, forecastDemand + row.reorder_level - row.current_quantity)
      : null;

    let risk = 'HEALTHY';
    if (row.outbound_movement_count === 0) risk = 'NO_DEMAND_HISTORY';
    else if (projectedQuantity < 0) risk = 'SHORTAGE';
    else if (daysOfCover < forecastDays) risk = 'LOW_COVER';

    return {
      ...row,
      average_daily_demand: Number(averageDailyDemand.toFixed(2)),
      forecast_days: forecastDays,
      forecast_demand: forecastDemand,
      projected_quantity: projectedQuantity,
      days_of_cover: daysOfCover,
      recommended_reorder_quantity: recommendedReorderQuantity,
      risk
    };
  });

  const summary = forecasts.reduce((totals, item) => {
    totals.products += 1;
    totals.shortage_products += item.risk === 'SHORTAGE' ? 1 : 0;
    totals.low_cover_products += item.risk === 'LOW_COVER' ? 1 : 0;
    totals.without_demand_history += item.risk === 'NO_DEMAND_HISTORY' ? 1 : 0;
    totals.forecast_demand += item.forecast_demand;
    return totals;
  }, {
    products: 0,
    shortage_products: 0,
    low_cover_products: 0,
    without_demand_history: 0,
    forecast_demand: 0
  });

  return {
    forecasts,
    summary,
    filters: {
      history_days: historyDays,
      forecast_days: forecastDays,
      product_id: params.productId || null
    },
    methodology: 'Average daily outbound stock movement over the history window multiplied by the forecast window. Negative stock movements are used as a demand proxy.'
  };
}

module.exports = { getDemandForecast };
