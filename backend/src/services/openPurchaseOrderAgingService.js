const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

function getOpenPurchaseOrderAging(options = {}) {
  const supplierId = options.supplier_id === undefined ? null : Number(options.supplier_id);
  const productId = options.product_id === undefined ? null : Number(options.product_id);
  for (const [id, table, field] of [[supplierId, 'suppliers', 'supplier_id'], [productId, 'products', 'product_id']]) {
    if (id !== null && (!Number.isSafeInteger(id) || id < 1)) throw new ValidationError(field + ' must be a positive whole number');
    if (id !== null && !db.prepare('SELECT id FROM ' + table + ' WHERE id=?').get(id)) throw new NotFoundError(field.replace('_id', '') + ' not found');
  }
  const overdueOnly = options.overdue_only === true || options.overdue_only === 'true';
  const minimumAge = options.minimum_age_days === undefined ? 0 : Number(options.minimum_age_days);
  if (!Number.isSafeInteger(minimumAge) || minimumAge < 0 || minimumAge > 3650) throw new ValidationError('minimum_age_days must be between 0 and 3650');
  const limit = options.limit === undefined ? 100 : Number(options.limit);
  const offset = options.offset === undefined ? 0 : Number(options.offset);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new ValidationError('limit must be between 1 and 500');
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) throw new ValidationError('offset must be between 0 and 1000000');
  const conditions = [\'po.status IN ('SENT','PARTIALLY_RECEIVED')\', '(poi.quantity_ordered-poi.quantity_received)>0'];
  const params = { supplierId, productId, minimumAge };
  if (supplierId !== null) conditions.push('po.supplier_id=@supplierId');
  if (productId !== null) conditions.push('poi.product_id=@productId');
  conditions.push('CAST(julianday(\'now\')-julianday(date(po.order_date)) AS INTEGER)>=@minimumAge');
  if (overdueOnly) conditions.push(\'po.expected_date IS NOT NULL AND date(po.expected_date)<date('now')\');
  const rows = db.prepare(
    'SELECT po.id AS purchase_order_id,po.po_number,po.status,po.order_date,po.expected_date,' +
    's.id AS supplier_id,s.name AS supplier_name,poi.id AS line_id,poi.product_id,poi.product_sku,poi.product_name,' +
    'poi.quantity_ordered,poi.quantity_received,(poi.quantity_ordered-poi.quantity_received) AS outstanding_units,poi.unit_cost,' +
    'ROUND((poi.quantity_ordered-poi.quantity_received)*poi.unit_cost,2) AS outstanding_value,' +
    'CAST(julianday(\'now\')-julianday(date(po.order_date)) AS INTEGER) AS age_days,' +
    'CASE WHEN po.expected_date IS NOT NULL THEN CAST(julianday(date(\'now\'))-julianday(date(po.expected_date)) AS INTEGER) ELSE NULL END AS overdue_days ' +
    'FROM purchase_orders po JOIN suppliers s ON s.id=po.supplier_id ' +
    'JOIN purchase_order_items poi ON poi.purchase_order_id=po.id ' +
    'WHERE ' + conditions.join(' AND ') +
    ' ORDER BY age_days DESC,po.expected_date,po.id,poi.id'
  ).all(params).map((row) => ({
    ...row,
    aging_bucket: row.age_days <= 7 ? '0-7_DAYS'
      : row.age_days <= 30 ? '8-30_DAYS'
        : row.age_days <= 60 ? '31-60_DAYS' : 'OVER_60_DAYS',
    delivery_state: row.overdue_days !== null && row.overdue_days > 0 ? 'OVERDUE'
      : row.expected_date ? 'NOT_OVERDUE' : 'NO_EXPECTED_DATE'
  }));
  const bySupplier = new Map();
  const byAge = new Map();
  const summary = rows.reduce((result, row) => {
    result.open_lines += 1;
    result.open_purchase_orders.add(row.purchase_order_id);
    result.outstanding_units += row.outstanding_units;
    result.outstanding_value = Number((result.outstanding_value + row.outstanding_value).toFixed(2));
    if (row.delivery_state === 'OVERDUE') {
      result.overdue_lines += 1;
      result.overdue_units += row.outstanding_units;
      result.overdue_value = Number((result.overdue_value + row.outstanding_value).toFixed(2));
    }
    if (!bySupplier.has(row.supplier_id)) bySupplier.set(row.supplier_id, {
      supplier_id: row.supplier_id, supplier_name: row.supplier_name,
      open_lines: 0, open_purchase_orders: new Set(), outstanding_units: 0, outstanding_value: 0, overdue_lines: 0
    });
    const supplier = bySupplier.get(row.supplier_id);
    supplier.open_lines += 1;
    supplier.open_purchase_orders.add(row.purchase_order_id);
    supplier.outstanding_units += row.outstanding_units;
    supplier.outstanding_value += row.outstanding_value;
    if (row.delivery_state === 'OVERDUE') supplier.overdue_lines += 1;
    if (!byAge.has(row.aging_bucket)) byAge.set(row.aging_bucket, {
      aging_bucket: row.aging_bucket, lines: 0, outstanding_units: 0, outstanding_value: 0
    });
    const age = byAge.get(row.aging_bucket);
    age.lines += 1;
    age.outstanding_units += row.outstanding_units;
    age.outstanding_value += row.outstanding_value;
    return result;
  }, {
    open_lines: 0, open_purchase_orders: new Set(), outstanding_units: 0,
    outstanding_value: 0, overdue_lines: 0, overdue_units: 0, overdue_value: 0
  });
  const suppliers = [...bySupplier.values()].map((row) => ({
    ...row, open_purchase_orders: row.open_purchase_orders.size,
    outstanding_value: Number(row.outstanding_value.toFixed(2))
  })).sort((a, b) => b.outstanding_value - a.outstanding_value);
  const aging = [...byAge.values()].map((row) => ({
    ...row, outstanding_value: Number(row.outstanding_value.toFixed(2))
  })).sort((a, b) => a.aging_bucket.localeCompare(b.aging_bucket));
  summary.open_purchase_orders = summary.open_purchase_orders.size;
  return {
    purchase_order_lines: rows.slice(offset, offset + limit),
    suppliers,
    aging,
    summary,
    filters: { supplier_id: supplierId, product_id: productId, overdue_only: overdueOnly, minimum_age_days: minimumAge },
    pagination: { limit, offset, returned: Math.min(limit, Math.max(0, rows.length - offset)), total: rows.length },
    methodology: 'Only SENT and PARTIALLY_RECEIVED purchase orders with outstanding line quantities are included. Age is measured from order_date; overdue days are measured from expected_date. Outstanding value is remaining ordered quantity multiplied by the PO line unit cost.'
  };
}
module.exports = { getOpenPurchaseOrderAging };
