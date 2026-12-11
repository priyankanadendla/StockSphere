const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

function getBatchLifecycleAnalysis(options = {}) {
  const limit = options.limit === undefined ? 100 : Number(options.limit);
  const offset = options.offset === undefined ? 0 : Number(options.offset);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new ValidationError('limit must be between 1 and 500');
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) throw new ValidationError('offset must be between 0 and 1000000');
  const conditions = ['b.quantity_received>0'];
  const params = {};
  for (const [field, column, table] of [
    ['product_id', 'b.product_id', 'products'],
    ['supplier_id', 'b.supplier_id', 'suppliers'],
    ['warehouse_id', 'b.warehouse_id', 'warehouses']
  ]) {
    if (options[field] !== undefined) {
      const id = Number(options[field]);
      if (!Number.isSafeInteger(id) || id < 1) throw new ValidationError(field + ' must be a positive whole number');
      if (!db.prepare('SELECT id FROM ' + table + ' WHERE id=?').get(id)) throw new NotFoundError(field.replace('_id', '') + ' not found');
      conditions.push(column + '=@' + field);
      params[field] = id;
    }
  }
  if (options.category !== undefined && String(options.category).trim()) {
    conditions.push('p.category=@category');
    params.category = String(options.category).trim();
  }
  const where = 'WHERE ' + conditions.join(' AND ');
  const rows = db.prepare(
    'SELECT b.id AS batch_id,b.batch_number,b.product_id,p.sku,p.name AS product_name,p.category,' +
    'b.supplier_id,s.name AS supplier_name,b.warehouse_id,w.name AS warehouse_name,' +
    'b.quantity_received,b.quantity_available,b.manufacture_date,b.expiry_date,b.received_at,b.unit_cost,' +
    'CAST(julianday(date(\'now\'))-julianday(date(b.received_at)) AS INTEGER) AS stock_age_days,' +
    'CASE WHEN b.expiry_date IS NOT NULL THEN CAST(julianday(b.expiry_date)-julianday(date(\'now\')) AS INTEGER) ELSE NULL END AS days_to_expiry,' +
    'CASE WHEN b.manufacture_date IS NOT NULL AND b.expiry_date IS NOT NULL ' +
    'THEN CAST(julianday(b.expiry_date)-julianday(b.manufacture_date) AS INTEGER) ELSE NULL END AS total_shelf_life_days,' +
    'ROUND(b.quantity_available*b.unit_cost,2) AS remaining_cost_value ' +
    'FROM product_batches b JOIN products p ON p.id=b.product_id ' +
    'LEFT JOIN suppliers s ON s.id=b.supplier_id JOIN warehouses w ON w.id=b.warehouse_id ' +
    where + ' ORDER BY CASE WHEN b.expiry_date IS NULL THEN 1 ELSE 0 END,b.expiry_date,b.received_at'
  ).all(params);
  const batches = rows.map((row) => {
    const shelfLifeElapsedPercent = row.total_shelf_life_days > 0 && row.days_to_expiry !== null
      ? Number(((row.total_shelf_life_days - row.days_to_expiry) / row.total_shelf_life_days * 100).toFixed(1))
      : null;
    const remainingQuantityPercent = row.quantity_received
      ? Number((row.quantity_available / row.quantity_received * 100).toFixed(1)) : 0;
    let lifecycleStatus = 'UNKNOWN_EXPIRY';
    if (row.quantity_available === 0) lifecycleStatus = 'DEPLETED';
    else if (row.days_to_expiry !== null && row.days_to_expiry < 0) lifecycleStatus = 'EXPIRED';
    else if (row.days_to_expiry !== null && row.days_to_expiry <= 30) lifecycleStatus = 'NEAR_EXPIRY';
    else if (row.days_to_expiry !== null) lifecycleStatus = 'IN_DATE';
    return {
      ...row,
      shelf_life_elapsed_percent: shelfLifeElapsedPercent,
      remaining_quantity_percent: remainingQuantityPercent,
      lifecycle_status: lifecycleStatus
    };
  });
  const summary = batches.reduce((result, batch) => {
    result.batches += 1;
    result.received_units += batch.quantity_received;
    result.available_units += batch.quantity_available;
    result.remaining_cost_value = Number((result.remaining_cost_value + batch.remaining_cost_value).toFixed(2));
    result[batch.lifecycle_status.toLowerCase()] += 1;
    if (batch.lifecycle_status === 'EXPIRED' || batch.lifecycle_status === 'NEAR_EXPIRY') {
      result.expiry_exposed_units += batch.quantity_available;
    }
    return result;
  }, {
    batches: 0, received_units: 0, available_units: 0, remaining_cost_value: 0,
    depleted: 0, expired: 0, near_expiry: 0, in_date: 0, unknown_expiry: 0,
    expiry_exposed_units: 0
  });
  return {
    batches: batches.slice(offset, offset + limit),
    summary,
    filters: {
      product_id: params.product_id || null,
      supplier_id: params.supplier_id || null,
      warehouse_id: params.warehouse_id || null,
      category: params.category || null
    },
    pagination: { limit, offset, returned: Math.min(limit, Math.max(0, batches.length - offset)), total: batches.length },
    methodology: 'Stock age is measured from received_at. Shelf-life progress is calculated only when both manufacture and expiry dates exist. Remaining quantity percentage compares available units with originally received units. Remaining cost value uses recorded batch unit cost.'
  };
}
module.exports = { getBatchLifecycleAnalysis };
