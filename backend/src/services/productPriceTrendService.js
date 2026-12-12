const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

function parseDate(value, field) {
  if (!value) return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new ValidationError(field + ' must be a valid YYYY-MM-DD date');
  }
  return value;
}
function getProductPriceTrend(options = {}) {
  const from = parseDate(options.from, 'from');
  const to = parseDate(options.to, 'to');
  if (from && to && from > to) throw new ValidationError('from must be on or before to');
  const productId = options.product_id === undefined ? null : Number(options.product_id);
  const supplierId = options.supplier_id === undefined ? null : Number(options.supplier_id);
  for (const [id, table, field] of [[productId, 'products', 'product_id'], [supplierId, 'suppliers', 'supplier_id']]) {
    if (id !== null && (!Number.isSafeInteger(id) || id < 1)) throw new ValidationError(field + ' must be a positive whole number');
    if (id !== null && !db.prepare('SELECT id FROM ' + table + ' WHERE id=?').get(id)) throw new NotFoundError(field.replace('_id', '') + ' not found');
  }
  const limit = options.limit === undefined ? 100 : Number(options.limit);
  const offset = options.offset === undefined ? 0 : Number(options.offset);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new ValidationError('limit must be between 1 and 500');
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) throw new ValidationError('offset must be between 0 and 1000000');
  const conditions = [];
  const params = { from, to, productId, supplierId };
  if (from) conditions.push('date(h.changed_at)>=date(@from)');
  if (to) conditions.push('date(h.changed_at)<=date(@to)');
  if (productId !== null) conditions.push('p.id=@productId');
  if (supplierId !== null) conditions.push('p.supplier_id=@supplierId');
  if (options.category !== undefined && String(options.category).trim()) {
    conditions.push('p.category=@category');
    params.category = String(options.category).trim();
  }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const rows = db.prepare(
    'SELECT h.id,h.product_id,h.old_price,h.new_price,h.change_type,h.changed_at,' +
    'p.sku,p.name AS product_name,p.category,p.supplier_id,s.name AS supplier_name,p.unit_price AS current_price ' +
    'FROM product_price_history h JOIN products p ON p.id=h.product_id ' +
    'LEFT JOIN suppliers s ON s.id=p.supplier_id ' + where +
    ' ORDER BY h.product_id,h.changed_at,h.id'
  ).all(params);
  const grouped = new Map();
  for (const row of rows) {
    if (!grouped.has(row.product_id)) grouped.set(row.product_id, []);
    grouped.get(row.product_id).push(row);
  }
  const products = [...grouped.values()].map((history) => {
    const first = history[0];
    const last = history[history.length - 1];
    const prices = history.map((entry) => entry.new_price);
    const startPrice = first.old_price === null ? first.new_price : first.old_price;
    const endPrice = last.new_price;
    const changeAmount = Number((endPrice - startPrice).toFixed(2));
    const changePercent = startPrice > 0 ? Number((changeAmount / startPrice * 100).toFixed(2)) : null;
    const averagePrice = prices.reduce((sum, value) => sum + value, 0) / prices.length;
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);
    return {
      product_id: first.product_id, sku: first.sku, product_name: first.product_name,
      category: first.category, supplier_id: first.supplier_id, supplier_name: first.supplier_name,
      current_price: first.current_price, starting_price: startPrice, ending_price: endPrice,
      net_price_change: changeAmount, net_price_change_percent: changePercent,
      minimum_recorded_price: minPrice, maximum_recorded_price: maxPrice,
      average_recorded_price: Number(averagePrice.toFixed(2)),
      price_range: Number((maxPrice - minPrice).toFixed(2)),
      price_change_events: history.filter((entry) => entry.change_type === 'UPDATE').length,
      history_events: history.length,
      first_recorded_at: first.changed_at, last_recorded_at: last.changed_at,
      trend: changeAmount > 0 ? 'INCREASED' : changeAmount < 0 ? 'DECREASED' : 'UNCHANGED'
    };
  }).sort((a, b) => Math.abs(b.net_price_change) - Math.abs(a.net_price_change));
  const summary = products.reduce((result, product) => {
    result.products_tracked += 1;
    result.history_events += product.history_events;
    result.price_change_events += product.price_change_events;
    result[product.trend.toLowerCase()] += 1;
    result.total_net_price_change += product.net_price_change;
    return result;
  }, {
    products_tracked: 0, history_events: 0, price_change_events: 0,
    increased: 0, decreased: 0, unchanged: 0, total_net_price_change: 0
  });
  summary.total_net_price_change = Number(summary.total_net_price_change.toFixed(2));
  return {
    products: products.slice(offset, offset + limit),
    summary,
    filters: { from, to, product_id: productId, supplier_id: supplierId, category: params.category || null },
    pagination: { limit, offset, returned: Math.min(limit, Math.max(0, products.length - offset)), total: products.length },
    methodology: 'Starting price is the old price on the first event in the filtered period, or the first new price for an INITIAL event. Ending price is the last recorded new price. Percentage change is omitted when the starting price is zero. Price range uses recorded new-price observations only.'
  };
}
module.exports = { getProductPriceTrend };
