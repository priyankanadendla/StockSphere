const db = require('../db');

function getDashboardSummary() {
  const products = db.prepare('SELECT COUNT(*) n FROM products').get().n;
  const suppliers = db.prepare('SELECT COUNT(*) n FROM suppliers').get().n;
  const units = db.prepare('SELECT COALESCE(SUM(quantity),0) n FROM products').get().n;
  const lowStock = db.prepare(
    'SELECT COUNT(*) n FROM products WHERE quantity <= reorder_level'
  ).get().n;
  const inventoryValue = db.prepare(
    'SELECT COALESCE(SUM(quantity*unit_price),0) n FROM products'
  ).get().n;

  const recent = db.prepare(`
    SELECT sm.id,sm.change_amount,sm.reason,sm.created_at,
    p.name product_name,p.sku
    FROM stock_movements sm
    JOIN products p ON p.id=sm.product_id
    ORDER BY sm.id DESC LIMIT 6
  `).all();

  return {
    stats: {
      products,
      suppliers,
      units,
      lowStock,
      inventoryValue
    },
    recent
  };
}

module.exports = {
  getDashboardSummary
};
