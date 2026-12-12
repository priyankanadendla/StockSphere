const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

const REASONS = ['EXPIRED', 'DAMAGED', 'RECALLED', 'OTHER'];
function parseDate(value, field) {
  if (!value) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new ValidationError(field + ' must be a valid YYYY-MM-DD date');
  }
  return value;
}
function getInventoryDisposalAnalysis(options = {}) {
  const from = parseDate(options.from, 'from');
  const to = parseDate(options.to, 'to');
  if (from && to && from > to) throw new ValidationError('from must be on or before to');
  const reason = String(options.reason || '').toUpperCase();
  if (reason && !REASONS.includes(reason)) throw new ValidationError('Invalid disposal reason');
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
  const params = { from, to, reason, productId, supplierId };
  if (from) conditions.push('date(d.created_at)>=date(@from)');
  if (to) conditions.push('date(d.created_at)<=date(@to)');
  if (reason) conditions.push('d.reason=@reason');
  if (productId !== null) conditions.push('b.product_id=@productId');
  if (supplierId !== null) conditions.push('b.supplier_id=@supplierId');
  if (options.category !== undefined && String(options.category).trim()) {
    conditions.push('p.category=@category');
    params.category = String(options.category).trim();
  }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const records = db.prepare(
    'SELECT d.id AS disposal_id,d.batch_id,d.quantity,d.reason,d.notes,d.recorded_by,d.created_at,' +
    'b.batch_number,b.expiry_date,b.unit_cost,b.supplier_id,s.name AS supplier_name,b.warehouse_id,w.name AS warehouse_name,' +
    'p.id AS product_id,p.sku,p.name AS product_name,p.category,' +
    'ROUND(d.quantity*b.unit_cost,2) AS disposal_cost ' +
    'FROM inventory_disposals d JOIN product_batches b ON b.id=d.batch_id ' +
    'JOIN products p ON p.id=b.product_id LEFT JOIN suppliers s ON s.id=b.supplier_id ' +
    'JOIN warehouses w ON w.id=b.warehouse_id ' + where +
    ' ORDER BY d.created_at DESC,d.id DESC'
  ).all(params);
  const reasonSummary = new Map();
  const productSummary = new Map();
  const summary = records.reduce((result, row) => {
    result.disposal_records += 1;
    result.disposed_units += row.quantity;
    result.disposal_cost = Number((result.disposal_cost + row.disposal_cost).toFixed(2));
    result[row.reason.toLowerCase()].records += 1;
    result[row.reason.toLowerCase()].units += row.quantity;
    result[row.reason.toLowerCase()].cost = Number((result[row.reason.toLowerCase()].cost + row.disposal_cost).toFixed(2));
    const key = row.reason;
    if (!reasonSummary.has(key)) reasonSummary.set(key, { reason: key, records: 0, units: 0, cost: 0 });
    const reasonRow = reasonSummary.get(key);
    reasonRow.records += 1;
    reasonRow.units += row.quantity;
    reasonRow.cost = Number((reasonRow.cost + row.disposal_cost).toFixed(2));
    if (!productSummary.has(row.product_id)) productSummary.set(row.product_id, {
      product_id: row.product_id, sku: row.sku, product_name: row.product_name,
      category: row.category, disposal_records: 0, disposed_units: 0, disposal_cost: 0
    });
    const product = productSummary.get(row.product_id);
    product.disposal_records += 1;
    product.disposed_units += row.quantity;
    product.disposal_cost = Number((product.disposal_cost + row.disposal_cost).toFixed(2));
    return result;
  }, {
    disposal_records: 0, disposed_units: 0, disposal_cost: 0,
    expired: { records: 0, units: 0, cost: 0 },
    damaged: { records: 0, units: 0, cost: 0 },
    recalled: { records: 0, units: 0, cost: 0 },
    other: { records: 0, units: 0, cost: 0 }
  });
  return {
    disposals: records.slice(offset, offset + limit),
    by_reason: [...reasonSummary.values()].sort((a, b) => b.cost - a.cost),
    by_product: [...productSummary.values()].sort((a, b) => b.disposal_cost - a.disposal_cost),
    summary,
    filters: { from, to, reason: reason || null, product_id: productId, supplier_id: supplierId, category: params.category || null },
    pagination: { limit, offset, returned: Math.min(limit, Math.max(0, records.length - offset)), total: records.length },
    methodology: 'Disposal cost is the disposed quantity multiplied by the batch recorded unit cost. It represents an inventory cost proxy, not a cash loss or recoverable amount. Records are read from the disposal ledger and are not inferred from negative stock movements.'
  };
}
module.exports = { getInventoryDisposalAnalysis };
