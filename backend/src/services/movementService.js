const db = require('../db');

function listMovements() {
  return db.prepare(`
    SELECT sm.*,p.name product_name,p.sku
    FROM stock_movements sm
    JOIN products p ON p.id=sm.product_id
    ORDER BY sm.id DESC LIMIT 100
  `).all();
}

module.exports = {
  listMovements
};
