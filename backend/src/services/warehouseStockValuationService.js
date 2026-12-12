const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

function getWarehouseStockValuation(options = {}) {
  const warehouseId = options.warehouse_id === undefined ? null : Number(options.warehouse_id);
  const productId = options.product_id === undefined ? null : Number(options.product_id);
  for (const [id, table, field] of [[warehouseId, 'warehouses', 'warehouse_id'], [productId, 'products', 'product_id']]) {
    if (id !== null && (!Number.isSafeInteger(id) || id < 1)) throw new ValidationError(field + ' must be a positive whole number');
    if (id !== null && !db.prepare('SELECT id FROM ' + table + ' WHERE id=?').get(id)) throw new NotFoundError(field.replace('_id', '') + ' not found');
  }
  const limit = options.limit === undefined ? 100 : Number(options.limit);
  const offset = options.offset === undefined ? 0 : Number(options.offset);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new ValidationError('limit must be between 1 and 500');
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) throw new ValidationError('offset must be between 0 and 1000000');
  const conditions = ['ws.quantity>0'];
  const params = { warehouseId, productId };
  if (warehouseId !== null) conditions.push('ws.warehouse_id=@warehouseId');
  if (productId !== null) conditions.push('ws.product_id=@productId');
  if (options.category !== undefined && String(options.category).trim()) {
    conditions.push('p.category=@category');
    params.category = String(options.category).trim();
  }
  const where = 'WHERE ' + conditions.join(' AND ');
  const rows = db.prepare(
    'SELECT ws.warehouse_id,w.name AS warehouse_name,w.code AS warehouse_code,' +
    'ws.product_id,p.sku,p.name AS product_name,p.category,p.unit_price,ws.quantity AS on_hand_units,' +
    'COALESCE((SELECT SUM(b.quantity_available) FROM product_batches b WHERE b.product_id=ws.product_id AND b.warehouse_id=ws.warehouse_id AND b.unit_cost>0),0) AS known_cost_units,' +
    'ROUND(COALESCE((SELECT SUM(b.quantity_available*b.unit_cost) FROM product_batches b WHERE b.product_id=ws.product_id AND b.warehouse_id=ws.warehouse_id AND b.unit_cost>0),0),2) AS cost_value,' +
    'COALESCE((SELECT SUM(b.quantity_available) FROM product_batches b WHERE b.product_id=ws.product_id AND b.warehouse_id=ws.warehouse_id AND b.unit_cost<=0),0) AS unknown_cost_units,' +
    'ROUND(ws.quantity*p.unit_price,2) AS retail_value ' +
    'FROM warehouse_stock ws JOIN warehouses w ON w.id=ws.warehouse_id ' +
    'JOIN products p ON p.id=ws.product_id ' + where +
    ' ORDER BY w.name COLLATE NOCASE,p.name COLLATE NOCASE'
  ).all(params);
  const warehouseMap = new Map();
  const summary = rows.reduce((result, row) => {
    result.warehouses_seen += 0;
    result.products += 1;
    result.on_hand_units += row.on_hand_units;
    result.known_cost_units += row.known_cost_units;
    result.unknown_cost_units += row.unknown_cost_units;
    result.cost_value = Number((result.cost_value + row.cost_value).toFixed(2));
    result.retail_value = Number((result.retail_value + row.retail_value).toFixed(2));
    if (!warehouseMap.has(row.warehouse_id)) warehouseMap.set(row.warehouse_id, {
      warehouse_id: row.warehouse_id, warehouse_name: row.warehouse_name,
      warehouse_code: row.warehouse_code, product_count: 0, on_hand_units: 0,
      known_cost_units: 0, unknown_cost_units: 0, cost_value: 0, retail_value: 0
    });
    const warehouse = warehouseMap.get(row.warehouse_id);
    warehouse.product_count += 1;
    warehouse.on_hand_units += row.on_hand_units;
    warehouse.known_cost_units += row.known_cost_units;
    warehouse.unknown_cost_units += row.unknown_cost_units;
    warehouse.cost_value = Number((warehouse.cost_value + row.cost_value).toFixed(2));
    warehouse.retail_value = Number((warehouse.retail_value + row.retail_value).toFixed(2));
    return result;
  }, {
    warehouses_seen: 0, products: 0, on_hand_units: 0,
    known_cost_units: 0, unknown_cost_units: 0, cost_value: 0, retail_value: 0
  });
  summary.warehouses_seen = warehouseMap.size;
  const warehouses = [...warehouseMap.values()].sort((a, b) => b.cost_value - a.cost_value);
  return {
    products: rows.slice(offset, offset + limit),
    warehouses,
    summary,
    filters: { warehouse_id: warehouseId, product_id: productId, category: params.category || null },
    pagination: { limit, offset, returned: Math.min(limit, Math.max(0, rows.length - offset)), total: rows.length },
    methodology: 'Cost value includes only batches with positive recorded unit_cost. Units in batches with zero or missing cost are shown separately as unknown-cost units. Retail value uses current product unit price. The report reads warehouse_stock and batch records; it does not reallocate or adjust inventory.'
  };
}
module.exports = { getWarehouseStockValuation };
