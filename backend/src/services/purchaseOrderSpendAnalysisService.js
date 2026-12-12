const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

const STATUSES = ['DRAFT', 'SENT', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'];
function parseDate(value, field) {
  if (!value) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new ValidationError(field + ' must be a valid YYYY-MM-DD date');
  }
  return value;
}
function getPurchaseOrderSpendAnalysis(options = {}) {
  const from = parseDate(options.from, 'from');
  const to = parseDate(options.to, 'to');
  if (from && to && from > to) throw new ValidationError('from must be on or before to');
  const status = String(options.status || '').toUpperCase();
  if (status && !STATUSES.includes(status)) throw new ValidationError('Invalid purchase order status');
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
  if (from) conditions.push('date(po.order_date)>=date(@from)');
  if (to) conditions.push('date(po.order_date)<=date(@to)');
  if (status) conditions.push('po.status=@status');
  if (supplierId !== null) conditions.push('po.supplier_id=@supplierId');
  if (productId !== null) conditions.push('poi.product_id=@productId');
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const rows = db.prepare(
    'SELECT po.id AS purchase_order_id,po.po_number,po.status,po.order_date,po.expected_date,' +
    's.id AS supplier_id,s.name AS supplier_name,poi.product_id,poi.product_sku,poi.product_name,' +
    'poi.quantity_ordered,poi.quantity_received,poi.unit_cost,poi.line_total,' +
    'ROUND(poi.quantity_received*poi.unit_cost,2) AS received_value,' +
    'ROUND((poi.quantity_ordered-poi.quantity_received)*poi.unit_cost,2) AS outstanding_value,' +
    'ROUND((poi.quantity_ordered-poi.quantity_received),2) AS outstanding_units ' +
    'FROM purchase_orders po JOIN suppliers s ON s.id=po.supplier_id ' +
    'JOIN purchase_order_items poi ON poi.purchase_order_id=po.id ' + where +
    ' ORDER BY po.order_date DESC,po.id DESC,poi.id'
  ).all(params);
  const bySupplier = new Map();
  const byProduct = new Map();
  const byMonth = new Map();
  const summary = rows.reduce((result, row) => {
    result.line_items += 1;
    result.units_ordered += row.quantity_ordered;
    result.units_received += row.quantity_received;
    result.ordered_value = Number((result.ordered_value + row.line_total).toFixed(2));
    result.received_value = Number((result.received_value + row.received_value).toFixed(2));
    if (['SENT', 'PARTIALLY_RECEIVED'].includes(row.status)) {
      result.open_commitment_value = Number((result.open_commitment_value + row.outstanding_value).toFixed(2));
      result.open_commitment_units += row.outstanding_units;
    }
    if (!bySupplier.has(row.supplier_id)) bySupplier.set(row.supplier_id, {
      supplier_id: row.supplier_id, supplier_name: row.supplier_name,
      purchase_order_count: new Set(), line_items: 0, units_ordered: 0,
      units_received: 0, ordered_value: 0, received_value: 0, open_commitment_value: 0
    });
    const supplier = bySupplier.get(row.supplier_id);
    supplier.purchase_order_count.add(row.purchase_order_id);
    supplier.line_items += 1;
    supplier.units_ordered += row.quantity_ordered;
    supplier.units_received += row.quantity_received;
    supplier.ordered_value += row.line_total;
    supplier.received_value += row.received_value;
    if (['SENT', 'PARTIALLY_RECEIVED'].includes(row.status)) supplier.open_commitment_value += row.outstanding_value;
    if (!byProduct.has(row.product_id)) byProduct.set(row.product_id, {
      product_id: row.product_id, product_sku: row.product_sku, product_name: row.product_name,
      line_items: 0, units_ordered: 0, units_received: 0, ordered_value: 0, received_value: 0
    });
    const product = byProduct.get(row.product_id);
    product.line_items += 1;
    product.units_ordered += row.quantity_ordered;
    product.units_received += row.quantity_received;
    product.ordered_value += row.line_total;
    product.received_value += row.received_value;
    const month = row.order_date.slice(0, 7);
    if (!byMonth.has(month)) byMonth.set(month, { month, purchase_order_lines: 0, units_ordered: 0, ordered_value: 0 });
    const monthly = byMonth.get(month);
    monthly.purchase_order_lines += 1;
    monthly.units_ordered += row.quantity_ordered;
    monthly.ordered_value += row.line_total;
    return result;
  }, {
    line_items: 0, units_ordered: 0, units_received: 0,
    ordered_value: 0, received_value: 0, open_commitment_value: 0, open_commitment_units: 0
  });
  const supplierRows = [...bySupplier.values()].map((row) => ({
    ...row, purchase_order_count: row.purchase_order_count.size,
    ordered_value: Number(row.ordered_value.toFixed(2)),
    received_value: Number(row.received_value.toFixed(2)),
    open_commitment_value: Number(row.open_commitment_value.toFixed(2)),
    fulfillment_percent: row.units_ordered ? Number((row.units_received / row.units_ordered * 100).toFixed(1)) : 0
  })).sort((a, b) => b.ordered_value - a.ordered_value);
  const productRows = [...byProduct.values()].map((row) => ({
    ...row, ordered_value: Number(row.ordered_value.toFixed(2)),
    received_value: Number(row.received_value.toFixed(2)),
    fulfillment_percent: row.units_ordered ? Number((row.units_received / row.units_ordered * 100).toFixed(1)) : 0
  })).sort((a, b) => b.ordered_value - a.ordered_value);
  const monthlyRows = [...byMonth.values()].map((row) => ({
    ...row, ordered_value: Number(row.ordered_value.toFixed(2))
  })).sort((a, b) => a.month.localeCompare(b.month));
  return {
    purchase_order_lines: rows.slice(offset, offset + limit),
    by_supplier: supplierRows,
    by_product: productRows,
    by_month: monthlyRows,
    summary: {
      ...summary,
      fulfillment_percent: summary.units_ordered ? Number((summary.units_received / summary.units_ordered * 100).toFixed(1)) : 0
    },
    filters: { from, to, status: status || null, supplier_id: supplierId, product_id: productId },
    pagination: { limit, offset, returned: Math.min(limit, Math.max(0, rows.length - offset)), total: rows.length },
    methodology: 'Ordered value is the purchase order line total. Received value is quantity_received multiplied by the ordered unit cost. Open commitment includes outstanding units only for SENT and PARTIALLY_RECEIVED purchase orders; drafts and cancelled orders are excluded.'
  };
}
module.exports = { getPurchaseOrderSpendAnalysis };
