const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

function parseDate(value, field) {
  if (!value) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new ValidationError(field + ' must be a valid YYYY-MM-DD date');
  }
  return value;
}
function getStockMovementReasonAnalysis(options = {}) {
  const from = parseDate(options.from, 'from');
  const to = parseDate(options.to, 'to');
  if (from && to && from > to) throw new ValidationError('from must be on or before to');
  const productId = options.product_id === undefined ? null : Number(options.product_id);
  const supplierId = options.supplier_id === undefined ? null : Number(options.supplier_id);
  for (const [id, table, field] of [[productId, 'products', 'product_id'], [supplierId, 'suppliers', 'supplier_id']]) {
    if (id !== null && (!Number.isSafeInteger(id) || id < 1)) throw new ValidationError(field + ' must be a positive whole number');
    if (id !== null && !db.prepare('SELECT id FROM ' + table + ' WHERE id=?').get(id)) throw new NotFoundError(field.replace('_id', '') + ' not found');
  }
  const limit = options.limit === undefined ? 100 : Number(options.limit);
  const offset = options.offset === undefined ? 0 : Number(options.offset);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new ValidationError('limit must be between 1 and 500');
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) throw new ValidationError('offset must be between 0 and 1000000');
  const conditions = [];
  const params = { from, to, productId, supplierId };
  if (from) conditions.push('date(sm.created_at)>=date(@from)');
  if (to) conditions.push('date(sm.created_at)<=date(@to)');
  if (productId !== null) conditions.push('p.id=@productId');
  if (supplierId !== null) conditions.push('p.supplier_id=@supplierId');
  if (options.reason !== undefined && String(options.reason).trim()) {
    conditions.push('sm.reason=@reason');
    params.reason = String(options.reason).trim();
  }
  if (options.category !== undefined && String(options.category).trim()) {
    conditions.push('p.category=@category');
    params.category = String(options.category).trim();
  }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const rows = db.prepare(
    'SELECT sm.id AS movement_id,sm.product_id,p.sku,p.name AS product_name,p.category,' +
    'p.supplier_id,s.name AS supplier_name,sm.change_amount,sm.reason,sm.note,sm.created_at ' +
    'FROM stock_movements sm JOIN products p ON p.id=sm.product_id ' +
    'LEFT JOIN suppliers s ON s.id=p.supplier_id ' + where +
    ' ORDER BY sm.created_at DESC,sm.id DESC'
  ).all(params);
  const reasonMap = new Map();
  const productMap = new Map();
  const summary = rows.reduce((result, row) => {
    result.movement_count += 1;
    result.net_units += row.change_amount;
    if (row.change_amount > 0) result.inbound_units += row.change_amount;
    if (row.change_amount < 0) result.outbound_units += Math.abs(row.change_amount);
    const reasonKey = row.reason || 'UNSPECIFIED';
    if (!reasonMap.has(reasonKey)) reasonMap.set(reasonKey, {
      reason: reasonKey, movement_count: 0, inbound_units: 0, outbound_units: 0, net_units: 0
    });
    const reason = reasonMap.get(reasonKey);
    reason.movement_count += 1;
    reason.net_units += row.change_amount;
    if (row.change_amount > 0) reason.inbound_units += row.change_amount;
    if (row.change_amount < 0) reason.outbound_units += Math.abs(row.change_amount);
    if (!productMap.has(row.product_id)) productMap.set(row.product_id, {
      product_id: row.product_id, sku: row.sku, product_name: row.product_name,
      category: row.category, supplier_id: row.supplier_id, supplier_name: row.supplier_name,
      movement_count: 0, inbound_units: 0, outbound_units: 0, net_units: 0
    });
    const product = productMap.get(row.product_id);
    product.movement_count += 1;
    product.net_units += row.change_amount;
    if (row.change_amount > 0) product.inbound_units += row.change_amount;
    if (row.change_amount < 0) product.outbound_units += Math.abs(row.change_amount);
    return result;
  }, { movement_count: 0, inbound_units: 0, outbound_units: 0, net_units: 0 });
  const roundGroups = (items) => items.map((item) => ({
    ...item,
    inbound_units: Number(item.inbound_units.toFixed(2)),
    outbound_units: Number(item.outbound_units.toFixed(2)),
    net_units: Number(item.net_units.toFixed(2))
  }));
  const largeMovements = [...rows].sort((a, b) => Math.abs(b.change_amount) - Math.abs(a.change_amount)).slice(0, 10);
  return {
    movements: rows.slice(offset, offset + limit),
    by_reason: roundGroups([...reasonMap.values()].sort((a, b) => b.movement_count - a.movement_count)),
    by_product: roundGroups([...productMap.values()].sort((a, b) => Math.abs(b.net_units) - Math.abs(a.net_units))),
    largest_movements: largeMovements,
    summary: {
      ...summary,
      inbound_units: Number(summary.inbound_units.toFixed(2)),
      outbound_units: Number(summary.outbound_units.toFixed(2)),
      net_units: Number(summary.net_units.toFixed(2)),
      distinct_reasons: reasonMap.size,
      distinct_products: productMap.size
    },
    filters: { from, to, product_id: productId, supplier_id: supplierId, reason: params.reason || null, category: params.category || null },
    pagination: { limit, offset, returned: Math.min(limit, Math.max(0, rows.length - offset)), total: rows.length },
    methodology: 'Movement reasons are grouped exactly as stored. Positive change_amount contributes to inbound units; negative change_amount contributes its absolute value to outbound units. No reason is guessed or reclassified.'
  };
}
module.exports = { getStockMovementReasonAnalysis };
