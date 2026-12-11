const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

const DEFAULT_HORIZON = 90;
const MAX_HORIZON = 365;
const DEFAULT_LIMIT = 100;

function parseInteger(value, fallback, min, max, field) {
  if (value === undefined || value === null || value === '') return fallback;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < min || number > max) {
    throw new ValidationError(field + ' must be a whole number between ' + min + ' and ' + max);
  }
  return number;
}

function getBatchExpiryExposure(options = {}) {
  const horizonDays = parseInteger(options.horizon_days, DEFAULT_HORIZON, 1, MAX_HORIZON, 'horizon_days');
  const limit = parseInteger(options.limit, DEFAULT_LIMIT, 1, 500, 'limit');
  const offset = parseInteger(options.offset, 0, 0, 1000000, 'offset');
  const params = { horizonDays };
  const conditions = ['b.quantity_available > 0'];
  if (options.category !== undefined && String(options.category).trim()) {
    conditions.push('p.category=@category');
    params.category = String(options.category).trim();
  }
  for (const [field, column] of [['product_id', 'b.product_id'], ['supplier_id', 'b.supplier_id'], ['warehouse_id', 'b.warehouse_id']]) {
    if (options[field] !== undefined) {
      const id = Number(options[field]);
      if (!Number.isSafeInteger(id) || id < 1) throw new ValidationError(field + ' must be a positive whole number');
      const table = field === 'product_id' ? 'products' : field === 'supplier_id' ? 'suppliers' : 'warehouses';
      if (!db.prepare('SELECT id FROM ' + table + ' WHERE id=?').get(id)) {
        throw new NotFoundError(field.replace('_id', '').replace('_', ' ') + ' not found');
      }
      conditions.push(column + '=@' + field);
      params[field] = id;
    }
  }
  const where = 'WHERE ' + conditions.join(' AND ');
  const base = [
    'SELECT b.id AS batch_id,b.batch_number,b.product_id,p.sku,p.name AS product_name,p.category,',
    'b.supplier_id,s.name AS supplier_name,b.warehouse_id,w.name AS warehouse_name,',
    'b.quantity_received,b.quantity_available,b.expiry_date,b.unit_cost,p.unit_price,',
    'ROUND(b.quantity_available*b.unit_cost,2) AS cost_exposure,',
    'ROUND(b.quantity_available*p.unit_price,2) AS retail_value_exposure,',
    'CAST(julianday(b.expiry_date)-julianday(date(\'now\')) AS INTEGER) AS days_until_expiry,',
    'CASE WHEN b.expiry_date IS NULL THEN \'UNKNOWN\' ',
    'WHEN date(b.expiry_date)<date(\'now\') THEN \'EXPIRED\' ',
    'WHEN date(b.expiry_date)<=date(\'now\',\'+7 days\') THEN \'NEXT_7_DAYS\' ',
    'WHEN date(b.expiry_date)<=date(\'now\',\'+30 days\') THEN \'NEXT_30_DAYS\' ',
    'WHEN date(b.expiry_date)<=date(\'now\',\'+\' || @horizonDays || \' days\') THEN \'NEXT_HORIZON\' ',
    'ELSE \'LATER\' END AS exposure_band ',
    'FROM product_batches b JOIN products p ON p.id=b.product_id ',
    'LEFT JOIN suppliers s ON s.id=b.supplier_id JOIN warehouses w ON w.id=b.warehouse_id ',
    where
  ].join(' ');
  const rows = db.prepare(base + ' ORDER BY CASE WHEN b.expiry_date IS NULL THEN 1 ELSE 0 END,b.expiry_date,p.name,b.batch_number').all(params);
  const summary = rows.reduce((result, row) => {
    result.active_batches += 1;
    result.units_at_risk += row.quantity_available;
    result.cost_exposure = Number((result.cost_exposure + row.cost_exposure).toFixed(2));
    result.retail_value_exposure = Number((result.retail_value_exposure + row.retail_value_exposure).toFixed(2));
    result[row.exposure_band.toLowerCase()] += 1;
    if (row.exposure_band !== 'LATER' && row.exposure_band !== 'UNKNOWN') {
      result.at_risk_units += row.quantity_available;
      result.at_risk_cost += row.cost_exposure;
    }
    return result;
  }, {
    active_batches: 0, units_at_risk: 0, at_risk_units: 0,
    cost_exposure: 0, retail_value_exposure: 0, at_risk_cost: 0,
    expired: 0, next_7_days: 0, next_30_days: 0, next_horizon: 0, later: 0, unknown: 0
  });
  const bySupplier = new Map();
  for (const row of rows) {
    const key = row.supplier_id === null ? 'unassigned' : String(row.supplier_id);
    if (!bySupplier.has(key)) bySupplier.set(key, {
      supplier_id: row.supplier_id, supplier_name: row.supplier_name || 'Unassigned supplier',
      batches: 0, units: 0, cost_exposure: 0, expired_units: 0, expiring_within_horizon_units: 0
    });
    const supplier = bySupplier.get(key);
    supplier.batches += 1;
    supplier.units += row.quantity_available;
    supplier.cost_exposure = Number((supplier.cost_exposure + row.cost_exposure).toFixed(2));
    if (row.exposure_band === 'EXPIRED') supplier.expired_units += row.quantity_available;
    if (!['LATER', 'UNKNOWN'].includes(row.exposure_band)) supplier.expiring_within_horizon_units += row.quantity_available;
  }
  const suppliers = [...bySupplier.values()].sort((a, b) => b.cost_exposure - a.cost_exposure);
  return {
    batches: rows.slice(offset, offset + limit),
    suppliers,
    summary,
    filters: {
      horizon_days: horizonDays,
      category: params.category || null,
      product_id: params.product_id || null,
      supplier_id: params.supplier_id || null,
      warehouse_id: params.warehouse_id || null
    },
    pagination: { limit, offset, returned: Math.min(limit, Math.max(0, rows.length - offset)), total: rows.length },
    methodology: 'Exposure uses available batch quantity multiplied by recorded batch unit cost; retail value uses the current product unit price. Unknown-expiry batches are reported separately and are not assumed to expire within the horizon.'
  };
}

module.exports = { getBatchExpiryExposure };
