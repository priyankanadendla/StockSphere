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
function getPurchaseCostVariance(options = {}) {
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
  if (from) conditions.push('date(po.order_date)>=date(@from)');
  if (to) conditions.push('date(po.order_date)<=date(@to)');
  if (productId !== null) conditions.push('poi.product_id=@productId');
  if (supplierId !== null) conditions.push('po.supplier_id=@supplierId');
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const rows = db.prepare(
    'SELECT poi.id AS line_id,po.id AS purchase_order_id,po.po_number,po.order_date,po.status,' +
    'po.supplier_id,s.name AS supplier_name,poi.product_id,poi.product_sku,poi.product_name,' +
    'poi.quantity_ordered,poi.unit_cost,poi.line_total ' +
    'FROM purchase_order_items poi JOIN purchase_orders po ON po.id=poi.purchase_order_id ' +
    'JOIN suppliers s ON s.id=po.supplier_id ' + where +
    ' ORDER BY poi.product_id,po.supplier_id,po.order_date,po.id,poi.id'
  ).all(params);
  const histories = new Map();
  for (const row of rows) {
    const key = row.product_id + ':' + row.supplier_id;
    if (!histories.has(key)) histories.set(key, { product_id: row.product_id, supplier_id: row.supplier_id, history: [] });
    histories.get(key).history.push(row);
  }
  const varianceRows = [];
  for (const group of histories.values()) {
    let priorUnits = 0;
    let priorSpend = 0;
    for (const row of group.history) {
      const baseline = priorUnits ? priorSpend / priorUnits : null;
      const variancePerUnit = baseline === null ? null : row.unit_cost - baseline;
      const variancePercent = baseline > 0 ? (variancePerUnit / baseline) * 100 : null;
      varianceRows.push({
        ...row,
        prior_weighted_average_unit_cost: baseline === null ? null : Number(baseline.toFixed(4)),
        variance_per_unit: variancePerUnit === null ? null : Number(variancePerUnit.toFixed(4)),
        variance_percent: variancePercent === null ? null : Number(variancePercent.toFixed(2)),
        extended_variance: variancePerUnit === null ? null : Number((variancePerUnit * row.quantity_ordered).toFixed(2)),
        comparison_status: variancePerUnit === null ? 'NO_PRIOR_PRICE'
          : variancePerUnit > 0 ? 'PRICE_INCREASE' : variancePerUnit < 0 ? 'PRICE_DECREASE' : 'UNCHANGED'
      });
      priorUnits += row.quantity_ordered;
      priorSpend += row.line_total;
    }
  }
  const comparable = varianceRows.filter((row) => row.extended_variance !== null);
  const summary = {
    purchase_order_lines: varianceRows.length,
    comparable_lines: comparable.length,
    lines_without_prior_price: varianceRows.length - comparable.length,
    price_increases: comparable.filter((row) => row.comparison_status === 'PRICE_INCREASE').length,
    price_decreases: comparable.filter((row) => row.comparison_status === 'PRICE_DECREASE').length,
    unchanged_lines: comparable.filter((row) => row.comparison_status === 'UNCHANGED').length,
    net_extended_variance: Number(comparable.reduce((sum, row) => sum + row.extended_variance, 0).toFixed(2)),
    potential_savings_vs_prior_price: Number(comparable.filter((row) => row.extended_variance < 0)
      .reduce((sum, row) => sum + Math.abs(row.extended_variance), 0).toFixed(2)),
    additional_cost_vs_prior_price: Number(comparable.filter((row) => row.extended_variance > 0)
      .reduce((sum, row) => sum + row.extended_variance, 0).toFixed(2))
  };
  const supplierSummary = new Map();
  for (const row of comparable) {
    if (!supplierSummary.has(row.supplier_id)) supplierSummary.set(row.supplier_id, {
      supplier_id: row.supplier_id, supplier_name: row.supplier_name,
      comparable_lines: 0, price_increases: 0, price_decreases: 0, net_extended_variance: 0
    });
    const supplier = supplierSummary.get(row.supplier_id);
    supplier.comparable_lines += 1;
    if (row.comparison_status === 'PRICE_INCREASE') supplier.price_increases += 1;
    if (row.comparison_status === 'PRICE_DECREASE') supplier.price_decreases += 1;
    supplier.net_extended_variance += row.extended_variance;
  }
  const suppliers = [...supplierSummary.values()].map((row) => ({
    ...row, net_extended_variance: Number(row.net_extended_variance.toFixed(2))
  })).sort((a, b) => b.net_extended_variance - a.net_extended_variance);
  return {
    purchase_order_lines: varianceRows.slice(offset, offset + limit),
    suppliers,
    summary,
    filters: { from, to, product_id: productId, supplier_id: supplierId },
    pagination: { limit, offset, returned: Math.min(limit, Math.max(0, varianceRows.length - offset)), total: varianceRows.length },
    methodology: 'Each purchase order line is compared with the quantity-weighted average unit cost of earlier purchase order lines for the same product and supplier within the selected date range. The first observed line has no baseline. Variance is a procurement-price comparison, not an invoice variance or proof of savings.'
  };
}
module.exports = { getPurchaseCostVariance };
