const db = require('../db');

const DEFAULT_DAYS = 30;
const MAX_DAYS = 365;

function parseDays(value) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) return DEFAULT_DAYS;
  return Math.min(parsed, MAX_DAYS);
}

function getInventoryReport() {
  const totals = db.prepare(`
    SELECT
      COUNT(*) AS product_count,
      COALESCE(SUM(quantity), 0) AS units_on_hand,
      COALESCE(SUM(quantity * unit_price), 0) AS inventory_value,
      COALESCE(SUM(CASE WHEN quantity <= reorder_level THEN 1 ELSE 0 END), 0) AS low_stock_count,
      COALESCE(SUM(CASE WHEN quantity = 0 THEN 1 ELSE 0 END), 0) AS out_of_stock_count,
      COALESCE(AVG(unit_price), 0) AS average_unit_price
    FROM products
  `).get();

  const categories = db.prepare(`
    SELECT
      COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized') AS category,
      COUNT(*) AS product_count,
      COALESCE(SUM(quantity), 0) AS units_on_hand,
      ROUND(COALESCE(SUM(quantity * unit_price), 0), 2) AS inventory_value,
      SUM(CASE WHEN quantity <= reorder_level THEN 1 ELSE 0 END) AS low_stock_count
    FROM products
    GROUP BY COALESCE(NULLIF(TRIM(category), ''), 'Uncategorized')
    ORDER BY inventory_value DESC, category ASC
  `).all();

  const suppliers = db.prepare(`
    SELECT
      s.id AS supplier_id,
      s.name AS supplier_name,
      COUNT(p.id) AS product_count,
      COALESCE(SUM(p.quantity), 0) AS units_on_hand,
      ROUND(COALESCE(SUM(p.quantity * p.unit_price), 0), 2) AS inventory_value
    FROM suppliers s
    LEFT JOIN products p ON p.supplier_id = s.id
    GROUP BY s.id, s.name
    ORDER BY inventory_value DESC, s.name ASC
  `).all();

  const unassigned = db.prepare(`
    SELECT COUNT(*) AS product_count,
      ROUND(COALESCE(SUM(quantity * unit_price), 0), 2) AS inventory_value
    FROM products
    WHERE supplier_id IS NULL
  `).get();

  const topValueProducts = db.prepare(`
    SELECT id, sku, name, category, quantity, unit_price,
      ROUND(quantity * unit_price, 2) AS stock_value
    FROM products
    ORDER BY stock_value DESC, name ASC
    LIMIT 10
  `).all();

  return {
    generatedAt: new Date().toISOString(),
    totals,
    categories,
    suppliers,
    unassigned,
    topValueProducts
  };
}

function getInventoryExportRows() {
  return db.prepare(`
    SELECT p.id, p.sku, p.name, p.category, p.description,
      p.quantity, p.reorder_level, p.unit_price,
      ROUND(p.quantity * p.unit_price, 2) AS stock_value,
      s.name AS supplier_name,
      p.created_at, p.updated_at
    FROM products p
    LEFT JOIN suppliers s ON s.id = p.supplier_id
    ORDER BY p.name COLLATE NOCASE ASC, p.id ASC
  `).all();
}

function getReorderReport(options = {}) {
  const page = Math.max(1, Number.parseInt(options.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(options.limit, 10) || 25));
  const offset = (page - 1) * limit;
  const severity = String(options.severity || 'all').toLowerCase();

  if (!['all', 'out', 'low'].includes(severity)) {
    throw new Error('severity must be all, out, or low');
  }

  const conditions = ['quantity <= reorder_level'];
  if (severity === 'out') conditions.push('quantity = 0');
  if (severity === 'low') conditions.push('quantity > 0');
  const where = conditions.join(' AND ');

  const total = db.prepare(`SELECT COUNT(*) AS count FROM products WHERE ${where}`).get().count;
  const products = db.prepare(`
    SELECT p.id, p.sku, p.name, p.category, p.quantity,
      p.reorder_level, p.unit_price,
      MAX(p.reorder_level - p.quantity, 0) AS suggested_order_quantity,
      ROUND(MAX(p.reorder_level - p.quantity, 0) * p.unit_price, 2) AS estimated_restock_cost,
      s.name AS supplier_name
    FROM products p
    LEFT JOIN suppliers s ON s.id = p.supplier_id
    WHERE ${where}
    ORDER BY (p.quantity = 0) DESC,
      (p.reorder_level - p.quantity) DESC, p.name ASC
    LIMIT @limit OFFSET @offset
  `).all({ limit, offset });

  const summary = db.prepare(`
    SELECT
      SUM(CASE WHEN quantity = 0 THEN 1 ELSE 0 END) AS out_of_stock,
      SUM(CASE WHEN quantity > 0 AND quantity <= reorder_level THEN 1 ELSE 0 END) AS low_stock,
      ROUND(COALESCE(SUM(MAX(reorder_level - quantity, 0) * unit_price), 0), 2) AS estimated_restock_cost
    FROM products
    WHERE quantity <= reorder_level
  `).get();

  return {
    products,
    summary,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
  };
}

function getMovementTrend(options = {}) {
  const days = parseDays(options.days);
  const trend = db.prepare(`
    SELECT
      date(created_at) AS movement_date,
      COUNT(*) AS movement_count,
      SUM(CASE WHEN change_amount > 0 THEN change_amount ELSE 0 END) AS units_in,
      SUM(CASE WHEN change_amount < 0 THEN ABS(change_amount) ELSE 0 END) AS units_out,
      SUM(change_amount) AS net_change
    FROM stock_movements
    WHERE date(created_at) >= date('now', @window)
    GROUP BY date(created_at)
    ORDER BY movement_date ASC
  `).all({ window: `-${days} days` });

  const totals = db.prepare(`
    SELECT COUNT(*) AS movement_count,
      COALESCE(SUM(CASE WHEN change_amount > 0 THEN change_amount ELSE 0 END), 0) AS units_in,
      COALESCE(SUM(CASE WHEN change_amount < 0 THEN ABS(change_amount) ELSE 0 END), 0) AS units_out,
      COALESCE(SUM(change_amount), 0) AS net_change
    FROM stock_movements
    WHERE date(created_at) >= date('now', @window)
  `).get({ window: `-${days} days` });

  return { days, totals, trend };
}


function getStockForecast(options = {}) {
  const days = parseDays(options.days);
  const page = Math.max(1, Number.parseInt(options.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(options.limit, 10) || 25));
  const offset = (page - 1) * limit;

  const rows = db.prepare(\`
    SELECT p.id, p.sku, p.name, p.category, p.quantity,
      p.reorder_level, p.unit_price,
      COALESCE(SUM(CASE WHEN sm.change_amount < 0
        THEN ABS(sm.change_amount) ELSE 0 END), 0) AS units_sold,
      COUNT(DISTINCT CASE WHEN sm.change_amount < 0
        THEN date(sm.created_at) END) AS active_sales_days,
      s.name AS supplier_name
    FROM products p
    LEFT JOIN stock_movements sm
      ON sm.product_id = p.id
      AND date(sm.created_at) >= date('now', @window)
    LEFT JOIN suppliers s ON s.id = p.supplier_id
    GROUP BY p.id, p.sku, p.name, p.category, p.quantity,
      p.reorder_level, p.unit_price, s.name
    ORDER BY p.name COLLATE NOCASE ASC, p.id ASC
  \`).all({ window: \`-\${days} days\` });

  const forecasts = rows.map((product) => {
    const dailyUsage = product.units_sold / days;
    const daysUntilStockout = dailyUsage > 0
      ? Math.floor(product.quantity / dailyUsage)
      : null;
    const recommendedQuantity = Math.max(
      product.reorder_level - product.quantity,
      0
    );

    let status = 'HEALTHY';
    if (product.quantity === 0) status = 'OUT_OF_STOCK';
    else if (product.quantity <= product.reorder_level) status = 'REORDER';
    else if (daysUntilStockout !== null && daysUntilStockout <= 7) {
      status = 'AT_RISK';
    }

    return {
      ...product,
      average_daily_usage: Number(dailyUsage.toFixed(2)),
      days_until_stockout: daysUntilStockout,
      recommended_order_quantity: recommendedQuantity,
      estimated_restock_cost: Number((recommendedQuantity * product.unit_price).toFixed(2)),
      status
    };
  });

  const total = forecasts.length;
  const summary = {
    healthy: forecasts.filter((item) => item.status === 'HEALTHY').length,
    at_risk: forecasts.filter((item) => item.status === 'AT_RISK').length,
    reorder: forecasts.filter((item) => item.status === 'REORDER').length,
    out_of_stock: forecasts.filter((item) => item.status === 'OUT_OF_STOCK').length
  };

  return {
    days,
    summary,
    products: forecasts.slice(offset, offset + limit),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
  };
}

module.exports = { getInventoryReport, getInventoryExportRows, getReorderReport, getMovementTrend, getStockForecast };
