const db = require('../db');
const { ValidationError } = require('../utils/errors');

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SORT_FIELDS = Object.freeze({
  name: 'p.name',
  sku: 'p.sku',
  quantity: 'p.quantity',
  value: 'inventory_value',
  updated: 'p.updated_at'
});

function asDateOnly(value, fieldName) {
  if (value === undefined || value === null || value === '') return null;
  const text = String(value).trim();
  if (!DATE_PATTERN.test(text)) {
    throw new ValidationError(fieldName + ' must use YYYY-MM-DD format');
  }
  const parsed = new Date(text + 'T00:00:00.000Z');
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== text) {
    throw new ValidationError(fieldName + ' is not a valid calendar date');
  }
  return text;
}

function parseDateRange(options = {}) {
  const from = asDateOnly(options.from, 'from');
  const to = asDateOnly(options.to, 'to');
  if (from && to && from > to) {
    throw new ValidationError('from date must be on or before to date');
  }
  return { from, to };
}

function parsePositiveInteger(value, fallback, maximum, fieldName) {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new ValidationError(fieldName + ' must be an integer between 1 and ' + maximum);
  }
  return parsed;
}

function buildMovementFilter(options = {}) {
  const range = parseDateRange(options);
  const conditions = [];
  const params = {};
  if (range.from) {
    conditions.push('date(sm.created_at) >= date(@from)');
    params.from = range.from;
  }
  if (range.to) {
    conditions.push('date(sm.created_at) <= date(@to)');
    params.to = range.to;
  }
  if (options.product_id !== undefined && options.product_id !== '') {
    const productId = Number(options.product_id);
    if (!Number.isSafeInteger(productId) || productId < 1) {
      throw new ValidationError('product_id must be a positive integer');
    }
    conditions.push('sm.product_id = @productId');
    params.productId = productId;
  }
  return {
    where: conditions.length ? 'WHERE ' + conditions.join(' AND ') : '',
    params,
    range
  };
}

function inventorySummary() {
  return db.prepare(`
    SELECT
      COUNT(*) AS product_count,
      COALESCE(SUM(quantity), 0) AS total_units,
      COALESCE(SUM(quantity * unit_price), 0) AS total_value,
      COALESCE(SUM(CASE WHEN quantity <= reorder_level THEN 1 ELSE 0 END), 0) AS low_stock_count,
      COALESCE(SUM(CASE WHEN quantity = 0 THEN 1 ELSE 0 END), 0) AS out_of_stock_count,
      COALESCE(AVG(unit_price), 0) AS average_unit_price
    FROM products
  `).get();
}

function categoryBreakdown() {
  return db.prepare(`
    SELECT
      COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized') AS category,
      COUNT(*) AS product_count,
      COALESCE(SUM(quantity), 0) AS total_units,
      COALESCE(SUM(quantity * unit_price), 0) AS inventory_value,
      SUM(CASE WHEN quantity <= reorder_level THEN 1 ELSE 0 END) AS low_stock_count
    FROM products
    GROUP BY COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized')
    ORDER BY inventory_value DESC, category ASC
  `).all();
}

function supplierBreakdown() {
  return db.prepare(`
    SELECT
      COALESCE(s.name, 'Unassigned') AS supplier,
      COUNT(p.id) AS product_count,
      COALESCE(SUM(p.quantity), 0) AS total_units,
      COALESCE(SUM(p.quantity * p.unit_price), 0) AS inventory_value,
      SUM(CASE WHEN p.id IS NOT NULL AND p.quantity <= p.reorder_level THEN 1 ELSE 0 END) AS low_stock_count
    FROM products p
    LEFT JOIN suppliers s ON s.id = p.supplier_id
    GROUP BY p.supplier_id, s.name
    ORDER BY inventory_value DESC, supplier ASC
  `).all();
}

function listReorderCandidates(options = {}) {
  const limit = parsePositiveInteger(options.limit, 50, 200, 'limit');
  const includeZero = String(options.include_zero || 'true').toLowerCase() !== 'false';
  const conditions = ['p.quantity <= p.reorder_level'];
  if (!includeZero) conditions.push('p.quantity > 0');
  if (options.category) {
    conditions.push('p.category = @category');
  }
  const params = { limit };
  if (options.category) params.category = String(options.category).trim().slice(0, 100);
  return db.prepare(`
    SELECT p.id, p.sku, p.name, p.category, p.quantity, p.reorder_level,
      p.unit_price, p.supplier_id, s.name AS supplier_name,
      CASE WHEN p.quantity = 0 THEN 'OUT_OF_STOCK' ELSE 'LOW_STOCK' END AS stock_status,
      MAX(p.reorder_level - p.quantity, 0) AS suggested_reorder_quantity,
      MAX(p.reorder_level - p.quantity, 0) * p.unit_price AS estimated_reorder_cost
    FROM products p
    LEFT JOIN suppliers s ON s.id = p.supplier_id
    WHERE ${conditions.join(' AND ')}
    ORDER BY (p.reorder_level - p.quantity) DESC, p.name ASC
    LIMIT @limit
  `).all(params);
}

function movementTrend(options = {}) {
  const { where, params, range } = buildMovementFilter(options);
  const interval = String(options.interval || 'day').toLowerCase();
  const buckets = {
    day: "strftime('%Y-%m-%d', sm.created_at)",
    month: "strftime('%Y-%m', sm.created_at)"
  };
  if (!buckets[interval]) {
    throw new ValidationError('interval must be day or month');
  }
  const rows = db.prepare(`
    SELECT ${buckets[interval]} AS period,
      COUNT(*) AS movement_count,
      COALESCE(SUM(CASE WHEN sm.change_amount > 0 THEN sm.change_amount ELSE 0 END), 0) AS units_in,
      COALESCE(SUM(CASE WHEN sm.change_amount < 0 THEN ABS(sm.change_amount) ELSE 0 END), 0) AS units_out,
      COALESCE(SUM(sm.change_amount), 0) AS net_change
    FROM stock_movements sm
    ${where}
    GROUP BY period
    ORDER BY period ASC
  `).all(params);
  return { interval, range, rows };
}

function topMovingProducts(options = {}) {
  const limit = parsePositiveInteger(options.limit, 10, 100, 'limit');
  const { where, params, range } = buildMovementFilter(options);
  const rows = db.prepare(`
    SELECT p.id, p.sku, p.name,
      COUNT(sm.id) AS movement_count,
      COALESCE(SUM(ABS(sm.change_amount)), 0) AS units_moved,
      COALESCE(SUM(CASE WHEN sm.change_amount > 0 THEN sm.change_amount ELSE 0 END), 0) AS units_in,
      COALESCE(SUM(CASE WHEN sm.change_amount < 0 THEN ABS(sm.change_amount) ELSE 0 END), 0) AS units_out
    FROM stock_movements sm
    JOIN products p ON p.id = sm.product_id
    ${where}
    GROUP BY p.id, p.sku, p.name
    ORDER BY units_moved DESC, movement_count DESC, p.name ASC
    LIMIT @limit
  `).all({ ...params, limit });
  return { range, rows };
}

function listInventory(options = {}) {
  const page = parsePositiveInteger(options.page, 1, 1000000, 'page');
  const limit = parsePositiveInteger(options.limit, 25, 200, 'limit');
  const sortBy = String(options.sort_by || 'name');
  const order = String(options.order || 'asc').toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(SORT_FIELDS, sortBy)) {
    throw new ValidationError('sort_by must be name, sku, quantity, value, or updated');
  }
  if (!['asc', 'desc'].includes(order)) {
    throw new ValidationError('order must be asc or desc');
  }
  const conditions = [];
  const params = {};
  const search = String(options.search || '').trim().slice(0, 100);
  if (search) {
    conditions.push('(p.name LIKE @search OR p.sku LIKE @search OR p.category LIKE @search)');
    params.search = '%' + search + '%';
  }
  if (options.category) {
    conditions.push('p.category = @category');
    params.category = String(options.category).trim().slice(0, 100);
  }
  if (options.stock_status === 'low') conditions.push('p.quantity <= p.reorder_level');
  if (options.stock_status === 'healthy') conditions.push('p.quantity > p.reorder_level');
  if (options.stock_status === 'out') conditions.push('p.quantity = 0');
  if (options.stock_status && !['low', 'healthy', 'out'].includes(options.stock_status)) {
    throw new ValidationError('stock_status must be low, healthy, or out');
  }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const total = db.prepare('SELECT COUNT(*) AS count FROM products p ' + where).get(params).count;
  const rows = db.prepare(`
    SELECT p.id, p.sku, p.name, p.category, p.quantity, p.reorder_level,
      p.unit_price, p.quantity * p.unit_price AS inventory_value,
      s.name AS supplier_name, p.updated_at
    FROM products p
    LEFT JOIN suppliers s ON s.id = p.supplier_id
    ${where}
    ORDER BY ${SORT_FIELDS[sortBy]} ${order.toUpperCase()}, p.id ASC
    LIMIT @limit OFFSET @offset
  `).all({ ...params, limit, offset: (page - 1) * limit });
  return {
    rows,
    pagination: { page, limit, total, total_pages: Math.ceil(total / limit) }
  };
}

function inventoryCsvRows(options = {}) {
  const pageSize = 200;
  const result = [];
  let page = 1;
  while (true) {
    const batch = listInventory({ ...options, page, limit: pageSize, sort_by: 'name', order: 'asc' });
    result.push(...batch.rows);
    if (page >= batch.pagination.total_pages) break;
    page += 1;
  }
  return result;
}

function toCsv(rows) {
  const columns = [
    ['sku', 'SKU'],
    ['name', 'Product'],
    ['category', 'Category'],
    ['quantity', 'Quantity'],
    ['reorder_level', 'Reorder level'],
    ['unit_price', 'Unit price'],
    ['inventory_value', 'Inventory value'],
    ['supplier_name', 'Supplier']
  ];
  const escape = (value) => {
    const text = value === null || value === undefined ? '' : String(value);
    const safe = /^[=+@\-]/.test(text) ? "'" + text : text;
    return '"' + safe.replace(/"/g, '""') + '"';
  };
  return [
    columns.map(([, heading]) => escape(heading)).join(','),
    ...rows.map((row) => columns.map(([key]) => escape(row[key])).join(','))
  ].join('\r\n');
}

module.exports = {
  asDateOnly,
  parseDateRange,
  parsePositiveInteger,
  buildMovementFilter,
  inventorySummary,
  categoryBreakdown,
  supplierBreakdown,
  listReorderCandidates,
  movementTrend,
  topMovingProducts,
  listInventory,
  inventoryCsvRows,
  toCsv
};
