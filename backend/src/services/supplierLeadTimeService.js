const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');
const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 500;

function validDate(value, field) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new ValidationError(field + ' must be a valid YYYY-MM-DD date');
  }
  return value;
}
function percentile(values, fraction) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(fraction * sorted.length) - 1))];
}
function average(values) {
  return values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2)) : null;
}
function getSupplierLeadTime(options = {}) {
  const from = options.from ? validDate(options.from, 'from') : null;
  const to = options.to ? validDate(options.to, 'to') : null;
  if (from && to && from > to) throw new ValidationError('from must be on or before to');
  const supplierId = options.supplier_id === undefined ? null : Number(options.supplier_id);
  if (supplierId !== null && (!Number.isSafeInteger(supplierId) || supplierId < 1)) throw new ValidationError('supplier_id must be a positive whole number');
  if (supplierId !== null && !db.prepare('SELECT id FROM suppliers WHERE id=?').get(supplierId)) throw new NotFoundError('Supplier not found');
  const limit = options.limit === undefined ? DEFAULT_LIMIT : Number(options.limit);
  const offset = options.offset === undefined ? 0 : Number(options.offset);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIMIT) throw new ValidationError('limit must be between 1 and 500');
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) throw new ValidationError('offset must be between 0 and 1000000');

  const orders = db.prepare(
    'SELECT po.id AS purchase_order_id,po.po_number,po.supplier_id,s.name AS supplier_name,' +
    'po.status,po.order_date,po.expected_date,po.subtotal,' +
    '(SELECT COALESCE(SUM(poi.quantity_ordered),0) FROM purchase_order_items poi WHERE poi.purchase_order_id=po.id) AS units_ordered,' +
    '(SELECT COALESCE(SUM(poi.quantity_received),0) FROM purchase_order_items poi WHERE poi.purchase_order_id=po.id) AS units_received,' +
    '(SELECT MIN(gr.received_at) FROM goods_receipts gr WHERE gr.purchase_order_id=po.id) AS first_received_at,' +
    '(SELECT MAX(gr.received_at) FROM goods_receipts gr WHERE gr.purchase_order_id=po.id) AS last_received_at,' +
    '(SELECT COUNT(*) FROM goods_receipts gr WHERE gr.purchase_order_id=po.id) AS receipt_count ' +
    'FROM purchase_orders po JOIN suppliers s ON s.id=po.supplier_id ' +
    'WHERE (@supplierId IS NULL OR po.supplier_id=@supplierId) ' +
    'AND (@from IS NULL OR date(po.order_date)>=date(@from)) ' +
    'AND (@to IS NULL OR date(po.order_date)<=date(@to)) ' +
    'ORDER BY po.order_date DESC,po.id DESC'
  ).all({ supplierId, from, to });

  const enriched = orders.map((order) => {
    const firstLead = order.first_received_at
      ? Math.max(0, Math.round((Date.parse(order.first_received_at.replace(' ', 'T') + 'Z') - Date.parse(order.order_date + 'T00:00:00Z')) / 86400000)) : null;
    const completionLead = order.last_received_at
      ? Math.max(0, Math.round((Date.parse(order.last_received_at.replace(' ', 'T') + 'Z') - Date.parse(order.order_date + 'T00:00:00Z')) / 86400000)) : null;
    const variance = order.expected_date && order.last_received_at
      ? Math.round((Date.parse(order.last_received_at.slice(0, 10) + 'T00:00:00Z') - Date.parse(order.expected_date + 'T00:00:00Z')) / 86400000) : null;
    return {
      ...order,
      first_receipt_lead_time_days: firstLead,
      completion_lead_time_days: completionLead,
      expected_date_variance_days: variance,
      fulfillment_percent: order.units_ordered ? Number((order.units_received / order.units_ordered * 100).toFixed(1)) : 0,
      delivery_status: order.status === 'RECEIVED' ? 'COMPLETED'
        : order.status === 'PARTIALLY_RECEIVED' ? 'PARTIALLY_RECEIVED'
          : order.expected_date && order.expected_date < new Date().toISOString().slice(0, 10) &&
            !['CANCELLED', 'DRAFT'].includes(order.status) ? 'OVERDUE' : order.status
    };
  });

  const suppliersById = new Map();
  for (const order of enriched) {
    if (!suppliersById.has(order.supplier_id)) suppliersById.set(order.supplier_id, {
      supplier_id: order.supplier_id, supplier_name: order.supplier_name, orders: 0,
      completed_orders: 0, open_orders: 0, overdue_orders: 0, total_order_value: 0,
      completion_lead_times: [], first_receipt_lead_times: [], expected_variances: []
    });
    const supplier = suppliersById.get(order.supplier_id);
    supplier.orders += 1;
    supplier.total_order_value += order.subtotal;
    if (order.status === 'RECEIVED') {
      supplier.completed_orders += 1;
      if (order.completion_lead_time_days !== null) supplier.completion_lead_times.push(order.completion_lead_time_days);
      if (order.first_receipt_lead_time_days !== null) supplier.first_receipt_lead_times.push(order.first_receipt_lead_time_days);
      if (order.expected_date_variance_days !== null) supplier.expected_variances.push(order.expected_date_variance_days);
    } else if (!['CANCELLED', 'DRAFT'].includes(order.status)) {
      supplier.open_orders += 1;
      if (order.delivery_status === 'OVERDUE') supplier.overdue_orders += 1;
    }
  }
  const suppliers = [...suppliersById.values()].map((supplier) => ({
    supplier_id: supplier.supplier_id, supplier_name: supplier.supplier_name,
    orders: supplier.orders, completed_orders: supplier.completed_orders,
    open_orders: supplier.open_orders, overdue_orders: supplier.overdue_orders,
    total_order_value: Number(supplier.total_order_value.toFixed(2)),
    average_completion_lead_time_days: average(supplier.completion_lead_times),
    median_completion_lead_time_days: percentile(supplier.completion_lead_times, 0.5),
    p90_completion_lead_time_days: percentile(supplier.completion_lead_times, 0.9),
    average_first_receipt_lead_time_days: average(supplier.first_receipt_lead_times),
    average_expected_date_variance_days: average(supplier.expected_variances)
  })).sort((a, b) => (b.average_completion_lead_time_days ?? -1) - (a.average_completion_lead_time_days ?? -1));

  const received = enriched.filter((order) => order.status === 'RECEIVED' && order.completion_lead_time_days !== null);
  const leadTimes = received.map((order) => order.completion_lead_time_days);
  return {
    purchase_orders: enriched.slice(offset, offset + limit),
    suppliers,
    summary: {
      total_orders: enriched.length,
      completed_orders: enriched.filter((order) => order.status === 'RECEIVED').length,
      open_orders: enriched.filter((order) => !['RECEIVED', 'CANCELLED', 'DRAFT'].includes(order.status)).length,
      overdue_orders: enriched.filter((order) => order.delivery_status === 'OVERDUE').length,
      average_completion_lead_time_days: average(leadTimes),
      median_completion_lead_time_days: percentile(leadTimes, 0.5),
      p90_completion_lead_time_days: percentile(leadTimes, 0.9),
      total_received_orders_with_lead_time: received.length
    },
    filters: { from, to, supplier_id: supplierId },
    pagination: { limit, offset, returned: Math.min(limit, Math.max(0, enriched.length - offset)), total: enriched.length },
    methodology: 'Lead time runs from purchase order date to first or final recorded goods receipt. Supplier statistics use completed orders only. Expected-date variance is final receipt date minus expected date; positive values are late.'
  };
}
module.exports = { getSupplierLeadTime };
