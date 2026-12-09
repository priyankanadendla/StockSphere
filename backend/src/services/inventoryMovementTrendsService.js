const db = require('../db');
const { ValidationError } = require('../utils/errors');

const PERIODS = {
  day: "date(sm.created_at)",
  week: "date(sm.created_at, '-' || ((CAST(strftime('%w', sm.created_at) AS INTEGER) + 6) % 7) || ' days')",
  month: "strftime('%Y-%m-01', sm.created_at)"
};

function getMovementTrends(options = {}) {
  const period = String(options.period || 'day').toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(PERIODS, period)) {
    throw new ValidationError('period must be day, week, or month');
  }

  const conditions = [];
  const params = {};
  if (options.from) {
    if (Number.isNaN(Date.parse(options.from))) throw new ValidationError('Invalid from date');
    conditions.push('date(sm.created_at) >= date(@from)');
    params.from = options.from;
  }
  if (options.to) {
    if (Number.isNaN(Date.parse(options.to))) throw new ValidationError('Invalid to date');
    conditions.push('date(sm.created_at) <= date(@to)');
    params.to = options.to;
  }
  if (options.from && options.to && Date.parse(options.from) > Date.parse(options.to)) {
    throw new ValidationError('from date must be on or before to date');
  }
  if (options.product_id !== undefined) {
    const productId = Number(options.product_id);
    if (!Number.isSafeInteger(productId) || productId < 1) throw new ValidationError('Invalid product_id');
    if (!db.prepare('SELECT id FROM products WHERE id = ?').get(productId)) {
      throw new ValidationError('Product not found');
    }
    conditions.push('sm.product_id = @productId');
    params.productId = productId;
  }

  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const bucket = PERIODS[period];
  const trends = db.prepare(`
    SELECT ${bucket} AS period,
      COUNT(*) AS movement_count,
      COALESCE(SUM(CASE WHEN sm.change_amount > 0 THEN sm.change_amount ELSE 0 END), 0) AS units_in,
      COALESCE(SUM(CASE WHEN sm.change_amount < 0 THEN ABS(sm.change_amount) ELSE 0 END), 0) AS units_out,
      COALESCE(SUM(sm.change_amount), 0) AS net_change
    FROM stock_movements sm
    ${where}
    GROUP BY period
    ORDER BY period ASC
  `).all(params);

  const totals = trends.reduce((result, item) => ({
    movement_count: result.movement_count + item.movement_count,
    units_in: result.units_in + item.units_in,
    units_out: result.units_out + item.units_out,
    net_change: result.net_change + item.net_change
  }), { movement_count: 0, units_in: 0, units_out: 0, net_change: 0 });

  return { period, trends, totals, filters: {
    from: options.from || null,
    to: options.to || null,
    product_id: params.productId || null
  }};
}

module.exports = { getMovementTrends };
