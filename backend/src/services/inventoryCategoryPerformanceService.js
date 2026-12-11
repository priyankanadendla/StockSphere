const db = require('../db');
const { ValidationError } = require('../utils/errors');

function getInventoryCategoryPerformance(options = {}) {
  const historyDays = options.history_days === undefined ? 90 : Number(options.history_days);
  if (!Number.isSafeInteger(historyDays) || historyDays < 7 || historyDays > 365) {
    throw new ValidationError('history_days must be a whole number between 7 and 365');
  }
  const params = { historyDays };
  const conditions = [];
  if (options.category !== undefined && String(options.category).trim()) {
    conditions.push('p.category=@category');
    params.category = String(options.category).trim();
  }
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';
  const categories = db.prepare(
    'SELECT p.category,COUNT(*) AS product_count,COALESCE(SUM(p.quantity),0) AS on_hand_units,' +
    'ROUND(COALESCE(SUM(p.quantity*p.unit_price),0),2) AS retail_inventory_value,' +
    'SUM(CASE WHEN p.quantity<=p.reorder_level THEN 1 ELSE 0 END) AS at_or_below_reorder_level,' +
    'SUM(CASE WHEN p.quantity=0 THEN 1 ELSE 0 END) AS out_of_stock_products,' +
    'SUM(CASE WHEN p.quantity>0 AND p.quantity<=p.reorder_level THEN 1 ELSE 0 END) AS low_stock_products,' +
    '(SELECT COALESCE(SUM(ABS(sm.change_amount)),0) FROM stock_movements sm JOIN products px ON px.id=sm.product_id ' +
    'WHERE px.category=p.category AND sm.change_amount<0 AND date(sm.created_at)>=date(\'now\',\'-\' || @historyDays || \' days\') ' +
    'AND date(sm.created_at)<=date(\'now\')) AS outbound_units,' +
    '(SELECT COALESCE(SUM(sm.change_amount),0) FROM stock_movements sm JOIN products px ON px.id=sm.product_id ' +
    'WHERE px.category=p.category AND sm.change_amount>0 AND date(sm.created_at)>=date(\'now\',\'-\' || @historyDays || \' days\') ' +
    'AND date(sm.created_at)<=date(\'now\')) AS inbound_units,' +
    '(SELECT COUNT(DISTINCT px.id) FROM products px WHERE px.category=p.category AND NOT EXISTS ' +
    '(SELECT 1 FROM stock_movements sm WHERE sm.product_id=px.id AND sm.change_amount<0 ' +
    'AND date(sm.created_at)>=date(\'now\',\'-\' || @historyDays || \' days\') AND date(sm.created_at)<=date(\'now\'))) AS products_without_demand_history,' +
    '(SELECT COALESCE(SUM(b.quantity_available),0) FROM product_batches b JOIN products px ON px.id=b.product_id ' +
    'WHERE px.category=p.category AND b.quantity_available>0 AND b.expiry_date<date(\'now\')) AS expired_batch_units,' +
    '(SELECT COALESCE(SUM(b.quantity_available),0) FROM product_batches b JOIN products px ON px.id=b.product_id ' +
    'WHERE px.category=p.category AND b.quantity_available>0 AND b.expiry_date>=date(\'now\') ' +
    'AND b.expiry_date<=date(\'now\',\'+30 days\')) AS expiring_within_30_days_units ' +
    'FROM products p ' + where + ' GROUP BY p.category ORDER BY retail_inventory_value DESC,p.category COLLATE NOCASE'
  ).all(params).map((row) => {
    const averageDailyOutbound = row.outbound_units / historyDays;
    return {
      ...row,
      average_daily_outbound: Number(averageDailyOutbound.toFixed(2)),
      stock_coverage_days: averageDailyOutbound > 0
        ? Number((row.on_hand_units / averageDailyOutbound).toFixed(1)) : null,
      low_stock_percent: row.product_count
        ? Number((row.low_stock_products / row.product_count * 100).toFixed(1)) : 0
    };
  });
  const totals = categories.reduce((result, row) => ({
    categories: result.categories + 1,
    products: result.products + row.product_count,
    on_hand_units: result.on_hand_units + row.on_hand_units,
    retail_inventory_value: Number((result.retail_inventory_value + row.retail_inventory_value).toFixed(2)),
    outbound_units: result.outbound_units + row.outbound_units,
    inbound_units: result.inbound_units + row.inbound_units,
    low_stock_products: result.low_stock_products + row.low_stock_products,
    out_of_stock_products: result.out_of_stock_products + row.out_of_stock_products,
    expired_batch_units: result.expired_batch_units + row.expired_batch_units,
    expiring_within_30_days_units: result.expiring_within_30_days_units + row.expiring_within_30_days_units,
    products_without_demand_history: result.products_without_demand_history + row.products_without_demand_history
  }), {
    categories: 0, products: 0, on_hand_units: 0, retail_inventory_value: 0,
    outbound_units: 0, inbound_units: 0, low_stock_products: 0, out_of_stock_products: 0,
    expired_batch_units: 0, expiring_within_30_days_units: 0, products_without_demand_history: 0
  });
  return {
    categories, totals,
    filters: { history_days: historyDays, category: params.category || null },
    methodology: 'Category demand and receipt volumes sum recorded negative and positive stock movements in the selected history window. Inventory value uses current product unit price. Expiry quantities use currently available batch balances and recorded expiry dates.'
  };
}
module.exports = { getInventoryCategoryPerformance };
