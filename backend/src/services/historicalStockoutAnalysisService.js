const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

function getHistoricalStockoutAnalysis(options = {}) {
  const historyDays = options.history_days === undefined ? 90 : Number(options.history_days);
  if (!Number.isSafeInteger(historyDays) || historyDays < 7 || historyDays > 365) {
    throw new ValidationError('history_days must be a whole number between 7 and 365');
  }
  const productId = options.product_id === undefined ? null : Number(options.product_id);
  if (productId !== null && (!Number.isSafeInteger(productId) || productId < 1)) throw new ValidationError('product_id must be a positive whole number');
  if (productId !== null && !db.prepare('SELECT id FROM products WHERE id=?').get(productId)) throw new NotFoundError('Product not found');
  const includeDaily = options.include_daily === true || options.include_daily === 'true';
  const today = new Date().toISOString().slice(0, 10);
  const startDate = new Date(Date.parse(today + 'T00:00:00Z') - (historyDays - 1) * 86400000).toISOString().slice(0, 10);
  const params = { productId, historyDays, startDate };
  const productFilter = productId === null ? '' : 'WHERE p.id=@productId';
  const products = db.prepare(
    'SELECT p.id AS product_id,p.sku,p.name AS product_name,p.category,p.quantity AS current_quantity,p.reorder_level ' +
    'FROM products p ' + productFilter + ' ORDER BY p.name COLLATE NOCASE'
  ).all(productId === null ? {} : { productId });
  const movementFilter = productId === null ? '' : 'AND sm.product_id=@productId';
  const movementRows = db.prepare(
    'SELECT sm.product_id,date(sm.created_at) AS movement_date,' +
    'SUM(CASE WHEN sm.change_amount>0 THEN sm.change_amount ELSE 0 END) AS inbound_units,' +
    'SUM(CASE WHEN sm.change_amount<0 THEN ABS(sm.change_amount) ELSE 0 END) AS outbound_units,' +
    'SUM(sm.change_amount) AS net_change,COUNT(*) AS movement_count ' +
    'FROM stock_movements sm WHERE date(sm.created_at)>=date(@startDate) ' +
    'AND date(sm.created_at)<=date(\'now\') ' + movementFilter +
    ' GROUP BY sm.product_id,date(sm.created_at)'
  ).all(productId === null ? { startDate } : { startDate, productId });
  const movementByProduct = new Map();
  for (const row of movementRows) {
    if (!movementByProduct.has(row.product_id)) movementByProduct.set(row.product_id, new Map());
    movementByProduct.get(row.product_id).set(row.movement_date, row);
  }
  const calendar = [];
  for (let day = 0; day < historyDays; day += 1) {
    calendar.push(new Date(Date.parse(startDate + 'T00:00:00Z') + day * 86400000).toISOString().slice(0, 10));
  }
  const reports = products.map((product) => {
    const dailyMap = movementByProduct.get(product.product_id) || new Map();
    const netWindowMovement = [...dailyMap.values()].reduce((sum, row) => sum + row.net_change, 0);
    const openingQuantity = product.current_quantity - netWindowMovement;
    let runningQuantity = openingQuantity;
    let previousStockout = runningQuantity <= 0;
    let stockoutDays = 0;
    let stockoutEvents = 0;
    let belowReorderDays = 0;
    let lowestQuantity = runningQuantity;
    let firstStockoutDate = null;
    let lastStockoutDate = null;
    const daily = [];
    for (const date of calendar) {
      const movement = dailyMap.get(date);
      const inbound = movement ? movement.inbound_units : 0;
      const outbound = movement ? movement.outbound_units : 0;
      const net = movement ? movement.net_change : 0;
      runningQuantity += net;
      const stockout = runningQuantity <= 0;
      if (stockout) {
        stockoutDays += 1;
        if (!previousStockout) stockoutEvents += 1;
        if (!firstStockoutDate) firstStockoutDate = date;
        lastStockoutDate = date;
      }
      if (runningQuantity <= product.reorder_level) belowReorderDays += 1;
      lowestQuantity = Math.min(lowestQuantity, runningQuantity);
      previousStockout = stockout;
      if (includeDaily) daily.push({
        date, inbound_units: inbound, outbound_units: outbound,
        net_change: net, reconstructed_closing_quantity: runningQuantity,
        stockout, below_reorder_level: runningQuantity <= product.reorder_level,
        movement_count: movement ? movement.movement_count : 0
      });
    }
    const hasMovementHistory = dailyMap.size > 0;
    return {
      ...product,
      opening_quantity: openingQuantity,
      net_movement_in_window: netWindowMovement,
      stockout_days: hasMovementHistory ? stockoutDays : null,
      stockout_events: hasMovementHistory ? stockoutEvents : null,
      days_at_or_below_reorder_level: hasMovementHistory ? belowReorderDays : null,
      lowest_reconstructed_quantity: hasMovementHistory ? lowestQuantity : null,
      first_stockout_date: firstStockoutDate,
      last_stockout_date: lastStockoutDate,
      history_status: !hasMovementHistory ? 'NO_MOVEMENT_HISTORY'
        : openingQuantity < 0 ? 'NEGATIVE_DERIVED_OPENING_STOCK' : stockoutDays ? 'STOCKOUT_OBSERVED' : 'NO_STOCKOUT_OBSERVED',
      daily: includeDaily ? daily : undefined
    };
  });
  const observed = reports.filter((row) => row.stockout_days !== null);
  const summary = {
    products: reports.length,
    products_with_movement_history: observed.length,
    products_with_observed_stockout: observed.filter((row) => row.stockout_days > 0).length,
    products_without_movement_history: reports.filter((row) => row.history_status === 'NO_MOVEMENT_HISTORY').length,
    data_quality_warnings: reports.filter((row) => row.history_status === 'NEGATIVE_DERIVED_OPENING_STOCK').length,
    total_stockout_days: observed.reduce((sum, row) => sum + row.stockout_days, 0),
    total_stockout_events: observed.reduce((sum, row) => sum + row.stockout_events, 0)
  };
  return {
    products: reports,
    summary,
    filters: { history_days: historyDays, product_id: productId, include_daily: includeDaily },
    methodology: 'Historical closing stock is reconstructed from current product quantity by reversing the signed movement ledger to derive opening stock, then applying each day movement in date order. This assumes the movement ledger is complete. Negative derived opening stock is flagged; reconstructed stockout days are an operational estimate, not a historical physical count.'
  };
}
module.exports = { getHistoricalStockoutAnalysis };
