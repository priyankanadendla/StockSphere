const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

const STATUSES = ['REQUESTED', 'APPROVED', 'REJECTED', 'SHIPPED', 'CLOSED'];
function parseDate(value, field) {
  if (!value) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new ValidationError(field + ' must be a valid YYYY-MM-DD date');
  }
  return value;
}
function getSupplierReturnsAnalysis(options = {}) {
  const from = parseDate(options.from, 'from');
  const to = parseDate(options.to, 'to');
  if (from && to && from > to) throw new ValidationError('from must be on or before to');
  const status = String(options.status || '').toUpperCase();
  if (status && !STATUSES.includes(status)) throw new ValidationError('Invalid supplier return status');
  const supplierId = options.supplier_id === undefined ? null : Number(options.supplier_id);
  const productId = options.product_id === undefined ? null : Number(options.product_id);
  for (const [id, table, field] of [[supplierId, 'suppliers', 'supplier_id'], [productId, 'products', 'product_id']]) {
    if (id !== null && (!Number.isSafeInteger(id) || id < 1)) throw new ValidationError(field + ' must be a positive whole number');
    if (id !== null && !db.prepare('SELECT id FROM ' + table + ' WHERE id=?').get(id)) throw new NotFoundError(field.replace('_id', '') + ' not found');
  }
  const limit = options.limit === undefined ? 100 : Number(options.limit);
  const offset = options.offset === undefined ? 0 : Number(options.offset);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new ValidationError('limit must be between 1 and 500');
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) throw new ValidationError('offset must be between 0 and 1000000');
  const conditions = [];
  const params = { from, to, status, supplierId, productId };
  if (from) conditions.push('date(r.created_at)>=date(@from)');
  if (to) conditions.push('date(r.created_at)<=date(@to)');
  if (status) conditions.push('r.status=@status');
  if (supplierId !== null) conditions.push('r.supplier_id=@supplierId');
  if (productId !== null) conditions.push('r.product_id=@productId');
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const rows = db.prepare(
    'SELECT r.id AS return_id,r.reference,r.supplier_id,s.name AS supplier_name,' +
    'r.product_id,p.sku,p.name AS product_name,p.category,r.quantity,r.reason,r.status,r.created_at,r.updated_at,' +
    'p.unit_price,ROUND(r.quantity*p.unit_price,2) AS estimated_current_value ' +
    'FROM supplier_returns r JOIN suppliers s ON s.id=r.supplier_id ' +
    'JOIN products p ON p.id=r.product_id ' + where +
    ' ORDER BY r.created_at DESC,r.id DESC'
  ).all(params);
  const bySupplier = new Map();
  const byReason = new Map();
  const summary = rows.reduce((result, row) => {
    result.return_records += 1;
    result.returned_units += row.quantity;
    result.estimated_current_value = Number((result.estimated_current_value + row.estimated_current_value).toFixed(2));
    result[row.status.toLowerCase()] += 1;
    if (!bySupplier.has(row.supplier_id)) bySupplier.set(row.supplier_id, {
      supplier_id: row.supplier_id, supplier_name: row.supplier_name,
      return_records: 0, returned_units: 0, estimated_current_value: 0
    });
    const supplier = bySupplier.get(row.supplier_id);
    supplier.return_records += 1;
    supplier.returned_units += row.quantity;
    supplier.estimated_current_value = Number((supplier.estimated_current_value + row.estimated_current_value).toFixed(2));
    const reasonKey = row.reason.trim() || 'UNSPECIFIED';
    if (!byReason.has(reasonKey)) byReason.set(reasonKey, { reason: reasonKey, records: 0, units: 0, estimated_current_value: 0 });
    const reason = byReason.get(reasonKey);
    reason.records += 1;
    reason.units += row.quantity;
    reason.estimated_current_value = Number((reason.estimated_current_value + row.estimated_current_value).toFixed(2));
    return result;
  }, {
    return_records: 0, returned_units: 0, estimated_current_value: 0,
    requested: 0, approved: 0, rejected: 0, shipped: 0, closed: 0
  });
  return {
    returns: rows.slice(offset, offset + limit),
    suppliers: [...bySupplier.values()].sort((a, b) => b.estimated_current_value - a.estimated_current_value),
    reasons: [...byReason.values()].sort((a, b) => b.units - a.units),
    summary,
    filters: { from, to, status: status || null, supplier_id: supplierId, product_id: productId },
    pagination: { limit, offset, returned: Math.min(limit, Math.max(0, rows.length - offset)), total: rows.length },
    methodology: 'Estimated current value equals returned units multiplied by current product unit price. Supplier return records do not store an agreed credit or historical return valuation, so this is not an accounts-payable credit amount or a historical quality rate.'
  };
}
module.exports = { getSupplierReturnsAnalysis };
