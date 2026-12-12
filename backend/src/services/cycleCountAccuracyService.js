const db = require('../db');
const { ValidationError } = require('../utils/errors');

function parseDate(value, field) {
  if (!value) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new ValidationError(field + ' must be a valid YYYY-MM-DD date');
  }
  return value;
}
function getCycleCountAccuracy(options = {}) {
  const from = parseDate(options.from, 'from');
  const to = parseDate(options.to, 'to');
  if (from && to && from > to) throw new ValidationError('from must be on or before to');
  const status = String(options.status || '').toUpperCase();
  if (status && !['IN_PROGRESS', 'RECONCILED', 'CANCELLED'].includes(status)) throw new ValidationError('Invalid cycle count status');
  const limit = options.limit === undefined ? 100 : Number(options.limit);
  const offset = options.offset === undefined ? 0 : Number(options.offset);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new ValidationError('limit must be between 1 and 500');
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) throw new ValidationError('offset must be between 0 and 1000000');
  const params = { from, to, status };
  const conditions = [];
  if (from) conditions.push('date(c.created_at)>=date(@from)');
  if (to) conditions.push('date(c.created_at)<=date(@to)');
  if (status) conditions.push('c.status=@status');
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const counts = db.prepare(
    'SELECT c.id AS cycle_count_id,c.reference,c.title,c.status,c.created_at,c.reconciled_at,' +
    'COUNT(i.id) AS total_items,' +
    'SUM(CASE WHEN i.counted_quantity IS NOT NULL THEN 1 ELSE 0 END) AS counted_items,' +
    'SUM(CASE WHEN i.counted_quantity IS NOT NULL AND i.variance<>0 THEN 1 ELSE 0 END) AS variance_items,' +
    'COALESCE(SUM(CASE WHEN i.counted_quantity IS NOT NULL THEN ABS(i.variance) ELSE 0 END),0) AS absolute_unit_variance,' +
    'COALESCE(SUM(CASE WHEN i.counted_quantity IS NOT NULL THEN i.variance ELSE 0 END),0) AS net_unit_variance ' +
    'FROM cycle_counts c LEFT JOIN cycle_count_items i ON i.cycle_count_id=c.id ' +
    where + ' GROUP BY c.id ORDER BY c.created_at DESC,c.id DESC'
  ).all(params);
  const sessions = counts.map((count) => ({
    ...count,
    completion_percent: count.total_items ? Number((count.counted_items / count.total_items * 100).toFixed(1)) : 0,
    accuracy_percent: count.counted_items
      ? Number((100 * (count.counted_items - count.variance_items) / count.counted_items).toFixed(1)) : null
  }));
  const itemParams = { from, to, status };
  const itemRows = db.prepare(
    'SELECT i.product_id,p.sku,p.name AS product_name,p.category,p.unit_price,' +
    'COUNT(*) AS count_observations, SUM(CASE WHEN i.counted_quantity IS NOT NULL THEN 1 ELSE 0 END) AS counted_observations,' +
    'SUM(CASE WHEN i.counted_quantity IS NOT NULL AND i.variance<>0 THEN 1 ELSE 0 END) AS variance_observations,' +
    'COALESCE(SUM(CASE WHEN i.counted_quantity IS NOT NULL THEN ABS(i.variance) ELSE 0 END),0) AS absolute_unit_variance,' +
    'COALESCE(SUM(CASE WHEN i.counted_quantity IS NOT NULL THEN i.variance ELSE 0 END),0) AS net_unit_variance,' +
    'ROUND(COALESCE(SUM(CASE WHEN i.counted_quantity IS NOT NULL THEN ABS(i.variance)*p.unit_price ELSE 0 END),0),2) AS estimated_variance_value ' +
    'FROM cycle_count_items i JOIN cycle_counts c ON c.id=i.cycle_count_id JOIN products p ON p.id=i.product_id ' +
    where.replaceAll('c.', 'c.') +
    ' GROUP BY i.product_id ORDER BY absolute_unit_variance DESC,estimated_variance_value DESC,p.name COLLATE NOCASE'
  ).all(itemParams);
  const completedSessions = sessions.filter((session) => session.status === 'RECONCILED');
  const totalCounted = sessions.reduce((sum, session) => sum + session.counted_items, 0);
  const totalVarianceItems = sessions.reduce((sum, session) => sum + session.variance_items, 0);
  const summary = {
    cycle_counts: sessions.length,
    reconciled_counts: completedSessions.length,
    in_progress_counts: sessions.filter((session) => session.status === 'IN_PROGRESS').length,
    cancelled_counts: sessions.filter((session) => session.status === 'CANCELLED').length,
    total_items_scheduled: sessions.reduce((sum, session) => sum + session.total_items, 0),
    total_items_counted: totalCounted,
    total_variance_items: totalVarianceItems,
    absolute_unit_variance: sessions.reduce((sum, session) => sum + session.absolute_unit_variance, 0),
    net_unit_variance: sessions.reduce((sum, session) => sum + session.net_unit_variance, 0),
    accuracy_percent: totalCounted ? Number((100 * (totalCounted - totalVarianceItems) / totalCounted).toFixed(1)) : null
  };
  return {
    cycle_counts: sessions.slice(offset, offset + limit),
    product_variances: itemRows.slice(0, limit),
    summary,
    filters: { from, to, status: status || null },
    pagination: { limit, offset, returned: Math.min(limit, Math.max(0, sessions.length - offset)), total: sessions.length },
    methodology: 'Accuracy is the share of counted product observations with zero variance. Absolute unit variance sums the magnitude of each difference; net variance preserves direction. Estimated variance value multiplies absolute unit variance by current product unit price and is not a historical accounting adjustment.'
  };
}
module.exports = { getCycleCountAccuracy };
