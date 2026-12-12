const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

const STATUSES = ['ACTIVE', 'RELEASED', 'FULFILLED', 'EXPIRED'];

function parseDate(value, field) {
  if (!value) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new ValidationError(field + ' must be a valid YYYY-MM-DD date');
  }
  return value;
}
function getReservationUtilization(options = {}) {
  const from = parseDate(options.from, 'from');
  const to = parseDate(options.to, 'to');
  if (from && to && from > to) throw new ValidationError('from must be on or before to');
  const status = String(options.status || '').toUpperCase();
  if (status && !STATUSES.includes(status)) throw new ValidationError('Invalid reservation status');
  const productId = options.product_id === undefined ? null : Number(options.product_id);
  if (productId !== null && (!Number.isSafeInteger(productId) || productId < 1)) throw new ValidationError('product_id must be a positive whole number');
  if (productId !== null && !db.prepare('SELECT id FROM products WHERE id=?').get(productId)) throw new NotFoundError('Product not found');
  const limit = options.limit === undefined ? 100 : Number(options.limit);
  const offset = options.offset === undefined ? 0 : Number(options.offset);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new ValidationError('limit must be between 1 and 500');
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) throw new ValidationError('offset must be between 0 and 1000000');

  const conditions = [];
  const params = { from, to, status, productId };
  if (from) conditions.push('date(r.created_at)>=date(@from)');
  if (to) conditions.push('date(r.created_at)<=date(@to)');
  if (status) conditions.push('r.status=@status');
  if (productId !== null) conditions.push('r.product_id=@productId');
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const reservations = db.prepare(
    'SELECT r.id,r.product_id,p.sku,p.name AS product_name,p.quantity AS on_hand_quantity,' +
    'r.order_reference,r.quantity AS reserved_quantity,r.status,r.expires_at,r.created_at,r.updated_at,' +
    'CASE WHEN r.status=\'ACTIVE\' AND (r.expires_at IS NULL OR datetime(r.expires_at)>datetime(\'now\')) THEN 1 ELSE 0 END AS currently_active,' +
    'CASE WHEN r.expires_at IS NOT NULL THEN ROUND(julianday(r.expires_at)-julianday(\'now\'),2) ELSE NULL END AS hours_to_expiry ' +
    'FROM stock_reservations r JOIN products p ON p.id=r.product_id ' + where +
    ' ORDER BY r.created_at DESC,r.id DESC'
  ).all(params);
  const productIds = [...new Set([...reservations.map((row) => row.product_id), ...(productId === null ? [] : [productId])])];
  const activeByProduct = new Map();
  const activeReservationCounts = new Map();
  if (productIds.length) {
    const activeRows = db.prepare(
      'SELECT product_id,COUNT(*) AS reservation_count,COALESCE(SUM(quantity),0) AS reserved_quantity ' +
      'FROM stock_reservations WHERE status=\'ACTIVE\' AND (expires_at IS NULL OR datetime(expires_at)>datetime(\'now\')) ' +
      'AND product_id IN (' + productIds.map(() => '?').join(',') + ') GROUP BY product_id'
    ).all(...productIds);
    for (const row of activeRows) {
      activeByProduct.set(row.product_id, row.reserved_quantity);
      activeReservationCounts.set(row.product_id, row.reservation_count);
    }
  }
  const enriched = reservations.map((row) => {
    const activeReserved = activeByProduct.get(row.product_id) || 0;
    const freeToPromise = Math.max(0, row.on_hand_quantity - activeReserved);
    return {
      ...row,
      product_active_reserved_quantity: activeReserved,
      free_to_promise_quantity: freeToPromise,
      reservation_exceeds_on_hand: activeReserved > row.on_hand_quantity
    };
  });
  const totals = enriched.reduce((result, row) => {
    result.reservations += 1;
    result.reserved_units += row.reserved_quantity;
    result[row.status.toLowerCase()] += 1;
    if (row.currently_active && row.expires_at && row.hours_to_expiry <= 24) result.expiring_within_24_hours += 1;
    return result;
  }, {
    reservations: 0, reserved_units: 0, active_reserved_units: 0,
    active_reservations: 0, active: 0, released: 0, fulfilled: 0, expired: 0,
    expiring_within_24_hours: 0
  });
  totals.active_reserved_units = [...activeByProduct.values()].reduce((sum, value) => sum + value, 0);
  totals.active_reservations = [...activeReservationCounts.values()].reduce((sum, value) => sum + value, 0);
  const distinctProducts = new Map();
  for (const row of enriched) {
    if (!distinctProducts.has(row.product_id)) distinctProducts.set(row.product_id, {
      product_id: row.product_id, sku: row.sku, product_name: row.product_name,
      on_hand_quantity: row.on_hand_quantity,
      active_reserved_quantity: activeByProduct.get(row.product_id) || 0
    });
  }
  if (productId !== null && !distinctProducts.has(productId)) {\n    const product = db.prepare('SELECT id AS product_id,sku,name AS product_name,quantity AS on_hand_quantity FROM products WHERE id=?').get(productId);\n    if (product) distinctProducts.set(productId, { ...product, active_reserved_quantity: activeByProduct.get(productId) || 0 });\n  }\n  const productSummary = [...distinctProducts.values()].map((row) => ({
    ...row,
    free_to_promise_quantity: Math.max(0, row.on_hand_quantity - row.active_reserved_quantity),
    reserved_percent: row.on_hand_quantity > 0
      ? Number((row.active_reserved_quantity / row.on_hand_quantity * 100).toFixed(1))
      : row.active_reserved_quantity > 0 ? null : 0,
    over_reserved: row.active_reserved_quantity > row.on_hand_quantity
  })).sort((a, b) => b.active_reserved_quantity - a.active_reserved_quantity);

  return {
    reservations: enriched.slice(offset, offset + limit),
    products: productSummary,
    summary: {
      ...totals,
      fulfillment_rate_percent: totals.reservations
        ? Number((totals.fulfilled / totals.reservations * 100).toFixed(1)) : 0,
      release_rate_percent: totals.reservations
        ? Number((totals.released / totals.reservations * 100).toFixed(1)) : 0
    },
    filters: { from, to, status: status || null, product_id: productId },
    pagination: { limit, offset, returned: Math.min(limit, Math.max(0, enriched.length - offset)), total: enriched.length },
    methodology: 'Currently active reservations have ACTIVE status and either no expiry timestamp or an expiry later than the current time. Active reserved quantities are aggregated by product across the full filtered result set. Free-to-promise is on-hand quantity minus active reservations, floored at zero.'
  };
}
module.exports = { getReservationUtilization };
