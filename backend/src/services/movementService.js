const db = require('../db');

function listMovements(options = {}) {
  const page = Math.max(1, Number.parseInt(options.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(options.limit, 10) || 20));
  const offset = (page - 1) * limit;

  const conditions = [];
  const params = {};

  if (options.product_id) {
    const id = Number(options.product_id);
    if (!Number.isInteger(id) || id <= 0) throw new Error('Invalid product_id');
    conditions.push('sm.product_id = @productId');
    params.productId = id;
  }

  if (options.type && ['IN', 'OUT', 'ADJUSTMENT'].includes(options.type.toUpperCase())) {
    const type = options.type.toUpperCase();
    if (type === 'IN') conditions.push('sm.change_amount > 0 AND LOWER(sm.reason) NOT LIKE "%adjust%"');
    if (type === 'OUT') conditions.push('sm.change_amount < 0 AND LOWER(sm.reason) NOT LIKE "%adjust%"');
    if (type === 'ADJUSTMENT') conditions.push('LOWER(sm.reason) LIKE "%adjust%"');
  } else if (options.type) {
    throw new Error('type must be IN, OUT, or ADJUSTMENT');
  }

  if (options.from) {
    if (Number.isNaN(Date.parse(options.from))) throw new Error('Invalid from date');
    conditions.push('date(sm.created_at) >= date(@from)');
    params.from = options.from;
  }

  if (options.to) {
    if (Number.isNaN(Date.parse(options.to))) throw new Error('Invalid to date');
    conditions.push('date(sm.created_at) <= date(@to)');
    params.to = options.to;
  }

  if (options.search) {
    conditions.push('(p.name LIKE @search OR p.sku LIKE @search OR sm.reason LIKE @search OR sm.note LIKE @search)');
    params.search = `%${String(options.search).slice(0, 100)}%`;
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const total = db.prepare(`
    SELECT COUNT(*) AS count
    FROM stock_movements sm
    JOIN products p ON p.id = sm.product_id
    ${where}
  `).get(params).count;

  const movements = db.prepare(`
    SELECT sm.*, p.name AS product_name, p.sku,
      CASE
        WHEN LOWER(sm.reason) LIKE '%adjust%' THEN 'ADJUSTMENT'
        WHEN sm.change_amount > 0 THEN 'IN'
        ELSE 'OUT'
      END AS movement_type
    FROM stock_movements sm
    JOIN products p ON p.id = sm.product_id
    ${where}
    ORDER BY sm.created_at DESC, sm.id DESC
    LIMIT @limit OFFSET @offset
  `).all({ ...params, limit, offset });

  const summary = db.prepare(`
    SELECT
      COUNT(*) AS total_movements,
      COALESCE(SUM(CASE WHEN sm.change_amount > 0 THEN sm.change_amount ELSE 0 END), 0) AS total_stock_in,
      COALESCE(SUM(CASE WHEN sm.change_amount < 0 THEN ABS(sm.change_amount) ELSE 0 END), 0) AS total_stock_out
    FROM stock_movements sm
    JOIN products p ON p.id = sm.product_id
    ${where}
  `).get(params);

  return {
    movements,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    },
    summary
  };
}

module.exports = { listMovements };
