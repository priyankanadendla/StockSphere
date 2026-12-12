const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

function list(rawProductId, rawLimit = 50) {
  const productId = Number(rawProductId);
  const limit = Number(rawLimit);
  if (!Number.isSafeInteger(productId) || productId < 1) throw new ValidationError('Product ID must be a positive integer');
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new ValidationError('Limit must be an integer between 1 and 100');
  const product = db.prepare('SELECT id, sku, name, unit_price FROM products WHERE id = ?').get(productId);
  if (!product) throw new NotFoundError('Product not found');
  const history = db.prepare(`
    SELECT id, product_id, old_price, new_price, change_type, changed_at
    FROM product_price_history WHERE product_id = ?
    ORDER BY changed_at DESC, id DESC LIMIT ?
  `).all(productId, limit);
  return { product, history, count: history.length };
}
module.exports = { list };
