const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

const SERVICE_Z = { 0.9: 1.282, 0.95: 1.645, 0.975: 1.96, 0.99: 2.326 };
function parseWindow(value, fallback, field) {
  if (value === undefined || value === null || value === '') return fallback;
  const days = Number(value);
  if (!Number.isSafeInteger(days) || days < 1 || days > 365) throw new ValidationError(field + ' must be a whole number between 1 and 365');
  return days;
}
function mean(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}
function standardDeviation(values) {
  if (!values.length) return null;
  const average = mean(values);
  return Math.sqrt(values.reduce((sum, value) => sum + (value - average) ** 2, 0) / values.length);
}
function getLeadTimeReplenishmentPlan(options = {}) {
  const historyDays = parseWindow(options.history_days, 90, 'history_days');
  const reviewDays = parseWindow(options.review_days, 30, 'review_days');
  const serviceLevel = options.service_level === undefined ? 0.95 : Number(options.service_level);
  if (!Object.prototype.hasOwnProperty.call(SERVICE_Z, serviceLevel)) {
    throw new ValidationError('service_level must be 0.9, 0.95, 0.975, or 0.99');
  }
  const productId = options.product_id === undefined ? null : Number(options.product_id);
  if (productId !== null && (!Number.isSafeInteger(productId) || productId < 1)) throw new ValidationError('product_id must be a positive whole number');
  if (productId !== null && !db.prepare('SELECT id FROM products WHERE id=?').get(productId)) throw new NotFoundError('Product not found');
  const products = db.prepare(
    'SELECT p.id AS product_id,p.sku,p.name AS product_name,p.category,p.supplier_id,s.name AS supplier_name,' +
    'p.quantity AS on_hand_quantity,p.reorder_level,p.unit_price ' +
    'FROM products p LEFT JOIN suppliers s ON s.id=p.supplier_id ' +
    (productId === null ? '' : 'WHERE p.id=@productId ') + 'ORDER BY p.name COLLATE NOCASE'
  ).all(productId === null ? {} : { productId });
  const demandRows = db.prepare(
    'SELECT product_id,date(created_at) AS demand_day,SUM(ABS(change_amount)) AS units ' +
    'FROM stock_movements WHERE change_amount<0 AND date(created_at)>=date(\'now\',\'-\' || @historyDays || \' days\') ' +
    'AND date(created_at)<=date(\'now\') ' +
    (productId === null ? '' : 'AND product_id=@productId ') +
    'GROUP BY product_id,date(created_at)'
  ).all(productId === null ? { historyDays } : { historyDays, productId });
  const demandByProduct = new Map();
  for (const row of demandRows) {
    if (!demandByProduct.has(row.product_id)) demandByProduct.set(row.product_id, []);
    demandByProduct.get(row.product_id).push(row.units);
  }
  const leadTimeRows = db.prepare(
    'SELECT poi.product_id,ROUND(julianday(date(MAX(gr.received_at)))-julianday(date(po.order_date)),2) AS lead_time_days ' +
    'FROM purchase_order_items poi JOIN purchase_orders po ON po.id=poi.purchase_order_id ' +
    'JOIN goods_receipts gr ON gr.purchase_order_id=po.id ' +
    'WHERE po.status=\'RECEIVED\' AND poi.quantity_received>=poi.quantity_ordered ' +
    (productId === null ? '' : 'AND poi.product_id=@productId ') +
    'GROUP BY poi.product_id,po.id HAVING lead_time_days>=0'
  ).all(productId === null ? {} : { productId });
  const leadByProduct = new Map();
  for (const row of leadTimeRows) {
    if (!leadByProduct.has(row.product_id)) leadByProduct.set(row.product_id, []);
    leadByProduct.get(row.product_id).push(row.lead_time_days);
  }
  const outstandingRows = db.prepare(
    'SELECT poi.product_id,SUM(poi.quantity_ordered-poi.quantity_received) AS outstanding_units ' +
    'FROM purchase_order_items poi JOIN purchase_orders po ON po.id=poi.purchase_order_id ' +
    'WHERE po.status IN (\'SENT\',\'PARTIALLY_RECEIVED\') ' +
    (productId === null ? '' : 'AND poi.product_id=@productId ') +
    'GROUP BY poi.product_id'
  ).all(productId === null ? {} : { productId });
  const outstandingByProduct = new Map(outstandingRows.map((row) => [row.product_id, row.outstanding_units]));
  const reservationRows = db.prepare(
    'SELECT product_id,SUM(quantity) AS reserved_units FROM stock_reservations ' +
    'WHERE status=\'ACTIVE\' AND (expires_at IS NULL OR datetime(expires_at)>datetime(\'now\')) ' +
    (productId === null ? '' : 'AND product_id=@productId ') +
    'GROUP BY product_id'
  ).all(productId === null ? {} : { productId });
  const reservedByProduct = new Map(reservationRows.map((row) => [row.product_id, row.reserved_units]));

  const plans = products.map((product) => {
    const observedDemand = demandByProduct.get(product.product_id) || [];
    const outboundUnits = observedDemand.reduce((sum, value) => sum + value, 0);
    const activeDays = observedDemand.length;
    const averageDailyDemand = outboundUnits / historyDays;
    const dailyVariance = observedDemand.reduce((sum, value) => sum + (value - averageDailyDemand) ** 2, (historyDays - activeDays) * averageDailyDemand ** 2) / historyDays;
    const demandStdDev = Math.sqrt(dailyVariance);
    const leadTimes = leadByProduct.get(product.product_id) || [];
    const averageLeadTime = mean(leadTimes);
    const leadTimeStdDev = standardDeviation(leadTimes);
    const reserved = reservedByProduct.get(product.product_id) || 0;
    const inbound = outstandingByProduct.get(product.product_id) || 0;
    const availablePosition = product.on_hand_quantity - reserved + inbound;
    const safetyStock = averageLeadTime === null || outboundUnits === 0
      ? null
      : SERVICE_Z[serviceLevel] * Math.sqrt(averageLeadTime * demandStdDev ** 2 + averageDailyDemand ** 2 * (leadTimeStdDev || 0) ** 2);
    const reorderPoint = safetyStock === null ? null : averageDailyDemand * averageLeadTime + safetyStock;
    const targetLevel = safetyStock === null ? null : averageDailyDemand * (averageLeadTime + reviewDays) + safetyStock;
    const recommendedQuantity = targetLevel === null ? null : Math.max(0, Math.ceil(targetLevel - availablePosition));
    let status = 'HEALTHY';
    if (outboundUnits === 0) status = 'NO_DEMAND_HISTORY';
    else if (!leadTimes.length) status = 'NO_LEAD_TIME_HISTORY';
    else if (availablePosition <= reorderPoint) status = 'REORDER_NOW';
    return {
      ...product,
      outbound_units_in_history: outboundUnits,
      active_demand_days: activeDays,
      average_daily_demand: Number(averageDailyDemand.toFixed(3)),
      demand_standard_deviation: Number(demandStdDev.toFixed(3)),
      lead_time_observations: leadTimes.length,
      average_lead_time_days: averageLeadTime === null ? null : Number(averageLeadTime.toFixed(2)),
      lead_time_standard_deviation_days: leadTimeStdDev === null ? null : Number(leadTimeStdDev.toFixed(2)),
      active_reserved_units: reserved,
      open_purchase_order_units: inbound,
      available_inventory_position: availablePosition,
      safety_stock: safetyStock === null ? null : Math.ceil(safetyStock),
      reorder_point: reorderPoint === null ? null : Number(reorderPoint.toFixed(2)),
      target_stock_level: targetLevel === null ? null : Number(targetLevel.toFixed(2)),
      recommended_order_quantity: recommendedQuantity,
      planning_status: status,
      confidence_note: leadTimes.length < 3 ? 'FEWER_THAN_3_COMPLETED_PURCHASE_ORDERS' : 'BASED_ON_RECORDED_HISTORY'
    };
  });
  const summary = plans.reduce((result, plan) => {
    result.products += 1;
    result.reorder_now += plan.planning_status === 'REORDER_NOW' ? 1 : 0;
    result.no_demand_history += plan.planning_status === 'NO_DEMAND_HISTORY' ? 1 : 0;
    result.no_lead_time_history += plan.planning_status === 'NO_LEAD_TIME_HISTORY' ? 1 : 0;
    result.recommended_order_units += plan.recommended_order_quantity || 0;
    return result;
  }, { products: 0, reorder_now: 0, no_demand_history: 0, no_lead_time_history: 0, recommended_order_units: 0 });
  return {
    plans,
    summary,
    filters: { history_days: historyDays, review_days: reviewDays, service_level: serviceLevel, product_id: productId },
    methodology: 'Safety stock uses a normal-approximation formula combining daily demand variability and completed supplier lead-time variability. Available position equals on-hand quantity minus live active reservations plus outstanding units on SENT/PARTIALLY_RECEIVED purchase orders. Products without demand or completed purchase-order lead-time history receive no numeric recommendation.'
  };
}
module.exports = { getLeadTimeReplenishmentPlan };
