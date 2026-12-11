const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 500;

function parseInteger(value, fallback, min, max, field) {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new ValidationError(field + ' must be a whole number between ' + min + ' and ' + max);
  }
  return parsed;
}

function getStockReconciliation(options = {}) {
  const limit = parseInteger(options.limit, DEFAULT_LIMIT, 1, MAX_LIMIT, 'limit');
  const offset = parseInteger(options.offset, 0, 0, 1000000, 'offset');
  const params = {};
  const conditions = [];
  if (options.category !== undefined && String(options.category).trim()) {
    conditions.push('p.category = @category');
    params.category = String(options.category).trim();
  }
  if (options.product_id !== undefined) {
    const productId = parseInteger(options.product_id, null, 1, Number.MAX_SAFE_INTEGER, 'product_id');
    if (!db.prepare('SELECT id FROM products WHERE id=?').get(productId)) throw new NotFoundError('Product not found');
    conditions.push('p.id = @productId');
    params.productId = productId;
  }
  if (options.warehouse_id !== undefined) {
    const warehouseId = parseInteger(options.warehouse_id, null, 1, Number.MAX_SAFE_INTEGER, 'warehouse_id');
    if (!db.prepare('SELECT id FROM warehouses WHERE id=?').get(warehouseId)) throw new NotFoundError('Warehouse not found');
    conditions.push('EXISTS (SELECT 1 FROM product_batches fb WHERE fb.product_id=p.id AND fb.warehouse_id=@warehouseId)');
    params.warehouseId = warehouseId;
  }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const baseSql = [
    'SELECT p.id AS product_id,p.sku,p.name AS product_name,p.category,p.quantity AS product_quantity,',
    'COALESCE((SELECT SUM(b.quantity_available) FROM product_batches b WHERE b.product_id=p.id),0) AS batch_quantity,',
    'COALESCE((SELECT SUM(ws.quantity) FROM warehouse_stock ws WHERE ws.product_id=p.id),0) AS warehouse_quantity,',
    '(SELECT COUNT(*) FROM product_batches b WHERE b.product_id=p.id) AS batch_count,',
    '(SELECT COUNT(*) FROM warehouse_stock ws WHERE ws.product_id=p.id AND ws.quantity>0) AS warehouse_count',
    'FROM products p ' + where
  ].join(' ');
  const summary = db.prepare(
    'SELECT COUNT(*) AS total_products,COALESCE(SUM(product_quantity),0) AS product_quantity,' +
    'COALESCE(SUM(batch_quantity),0) AS batch_quantity,COALESCE(SUM(warehouse_quantity),0) AS warehouse_quantity,' +
    'COALESCE(SUM(CASE WHEN product_quantity<>batch_quantity THEN 1 ELSE 0 END),0) AS product_batch_mismatches,' +
    'COALESCE(SUM(CASE WHEN batch_quantity<>warehouse_quantity THEN 1 ELSE 0 END),0) AS batch_warehouse_mismatches,' +
    'COALESCE(SUM(CASE WHEN product_quantity=batch_quantity AND batch_quantity=warehouse_quantity THEN 1 ELSE 0 END),0) AS matched_products ' +
    'FROM (' + baseSql + ')'
  ).get(params);
  const products = db.prepare(
    'SELECT * FROM (' + baseSql + ') ORDER BY product_name COLLATE NOCASE,sku COLLATE NOCASE LIMIT @limit OFFSET @offset'
  ).all({ ...params, limit, offset }).map((row) => {
    const productBatchDelta = row.product_quantity - row.batch_quantity;
    const batchWarehouseDelta = row.batch_quantity - row.warehouse_quantity;
    const discrepancies = [];
    if (productBatchDelta !== 0) discrepancies.push('PRODUCT_VS_BATCH');
    if (batchWarehouseDelta !== 0) discrepancies.push('BATCH_VS_WAREHOUSE');
    return {
      ...row,
      product_batch_delta: productBatchDelta,
      batch_warehouse_delta: batchWarehouseDelta,
      reconciliation_status: discrepancies.length ? 'MISMATCH' : 'MATCHED',
      discrepancy_types: discrepancies
    };
  });
  const warehouseRows = products.length ? db.prepare(
    'SELECT ws.product_id,ws.warehouse_id,w.code AS warehouse_code,w.name AS warehouse_name,' +
    'ws.quantity AS warehouse_quantity,COALESCE(SUM(b.quantity_available),0) AS batch_quantity ' +
    'FROM warehouse_stock ws JOIN warehouses w ON w.id=ws.warehouse_id ' +
    'LEFT JOIN product_batches b ON b.product_id=ws.product_id AND b.warehouse_id=ws.warehouse_id ' +
    'WHERE ws.product_id IN (' + products.map(() => '?').join(',') + ') ' +
    'GROUP BY ws.product_id,ws.warehouse_id ORDER BY w.name COLLATE NOCASE'
  ).all(...products.map((row) => row.product_id)) : [];
  const byProduct = new Map();
  for (const row of warehouseRows) {
    if (!byProduct.has(row.product_id)) byProduct.set(row.product_id, []);
    byProduct.get(row.product_id).push(row);
  }
  for (const product of products) product.warehouses = byProduct.get(product.product_id) || [];
  return {
    products,
    summary: {
      ...summary,
      discrepancy_count: summary.product_batch_mismatches + summary.batch_warehouse_mismatches
    },
    pagination: { limit, offset, returned: products.length },
    filters: { category: params.category || null, product_id: params.productId || null, warehouse_id: params.warehouseId || null },
    methodology: 'Compares product master quantity with available batch quantities, then compares batch quantities with the warehouse stock projection. This is a read-only diagnostic.'
  };
}

module.exports = { getStockReconciliation };
