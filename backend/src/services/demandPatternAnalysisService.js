const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

function getDemandPatternAnalysis(options = {}) {
  const historyDays = options.history_days === undefined ? 90 : Number(options.history_days);
  if (!Number.isSafeInteger(historyDays) || historyDays < 7 || historyDays > 365) {
    throw new ValidationError('history_days must be a whole number between 7 and 365');
  }
  const productId = options.product_id === undefined ? null : Number(options.product_id);
  const supplierId = options.supplier_id === undefined ? null : Number(options.supplier_id);
  for (const [id, table, field] of [[productId, 'products', 'product_id'], [supplierId, 'suppliers', 'supplier_id']]) {
    if (id !== null && (!Number.isSafeInteger(id) || id < 1)) throw new ValidationError(field + ' must be a positive whole number');
    if (id !== null && !db.prepare('SELECT id FROM ' + table + ' WHERE id=?').get(id)) throw new NotFoundError(field.replace('_id', '') + ' not found');
  }
  const conditions = [];
  const params = { historyDays, productId, supplierId };
  if (productId !== null) conditions.push('p.id=@productId');
  if (supplierId !== null) conditions.push('p.supplier_id=@supplierId');
  if (options.category !== undefined && String(options.category).trim()) {
    conditions.push('p.category=@category');
    params.category = String(options.category).trim();
  }
  const rows = db.prepare(
    'SELECT p.id AS product_id,p.sku,p.name AS product_name,p.category,p.quantity AS current_quantity,' +
    'p.reorder_level,p.unit_price,date(sm.created_at) AS movement_day,' +
    'COALESCE(SUM(ABS(sm.change_amount)),0) AS daily_outbound_units,COUNT(sm.id) AS movement_count ' +
    'FROM products p LEFT JOIN stock_movements sm ON sm.product_id=p.id AND sm.change_amount<0 ' +
    'AND date(sm.created_at)>=date(\'now\',\'-\' || @historyDays || \' days\') AND date(sm.created_at)<=date(\'now\') ' +
    (conditions.length ? 'WHERE ' + conditions.join(' AND ') : '') +
    ' GROUP BY p.id,date(sm.created_at) ORDER BY p.name COLLATE NOCASE,date(sm.created_at)'
  ).all(params);
  const byProduct = new Map();
  for (const row of rows) {
    if (!byProduct.has(row.product_id)) byProduct.set(row.product_id, { ...row, days: [] });
    if (row.movement_day) byProduct.get(row.product_id).days.push({
      date: row.movement_day,
      units: row.daily_outbound_units,
      movement_count: row.movement_count
    });
  }
  const products = [...byProduct.values()].map((product) => {
    const dailyValues = product.days.map((day) => day.units);
    const totalUnits = dailyValues.reduce((sum, value) => sum + value, 0);
    const activeDays = dailyValues.length;
    const averageDaily = totalUnits / historyDays;
    const variance = dailyValues.reduce((sum, value) => sum + ((value - averageDaily) ** 2), (historyDays - activeDays) * averageDaily ** 2) / historyDays;
    const standardDeviation = Math.sqrt(variance);
    const coefficient = averageDaily > 0 ? standardDeviation / averageDaily : null;
    const activeDayRate = activeDays / historyDays;
    let pattern = 'NO_OUTBOUND_HISTORY';
    if (totalUnits > 0 && activeDayRate <= 0.25) pattern = 'INTERMITTENT';
    else if (coefficient !== null && coefficient <= 0.5) pattern = 'STABLE';
    else if (coefficient !== null && coefficient <= 1) pattern = 'VARIABLE';
    else if (coefficient !== null) pattern = 'HIGHLY_VARIABLE';
    return {
      product_id: product.product_id, sku: product.sku, product_name: product.product_name,
      category: product.category, current_quantity: product.current_quantity,
      reorder_level: product.reorder_level, outbound_units: totalUnits,
      active_demand_days: activeDays, zero_demand_days: historyDays - activeDays,
      active_day_rate_percent: Number((activeDayRate * 100).toFixed(1)),
      average_daily_demand: Number(averageDaily.toFixed(3)),
      demand_standard_deviation: Number(standardDeviation.toFixed(3)),
      coefficient_of_variation: coefficient === null ? null : Number(coefficient.toFixed(3)),
      pattern,
      daily_observations: product.days
    };
  }).sort((a, b) => (b.coefficient_of_variation ?? -1) - (a.coefficient_of_variation ?? -1));
  const summary = products.reduce((result, product) => {
    result.products += 1;
    result.outbound_units += product.outbound_units;
    result[product.pattern.toLowerCase()] += 1;
    result.total_zero_demand_days += product.zero_demand_days;
    return result;
  }, {
    products: 0, outbound_units: 0, total_zero_demand_days: 0,
    no_outbound_history: 0, intermittent: 0, stable: 0, variable: 0, highly_variable: 0
  });
  return {
    products, summary,
    filters: { history_days: historyDays, product_id: productId, supplier_id: supplierId, category: params.category || null },
    definitions: {
      coefficient_of_variation: 'Population standard deviation of daily outbound units divided by mean daily outbound units across all calendar days in the selected history window, including zero-demand days.',
      intermittent: 'Non-zero outbound activity on 25% or fewer calendar days in the selected window.',
      stable: 'Coefficient of variation at or below 0.5, provided activity is not intermittent.',
      variable: 'Coefficient of variation above 0.5 and at or below 1.',
      highly_variable: 'Coefficient of variation above 1.'
    },
    methodology: 'Daily demand is the sum of negative stock movement magnitudes by product and calendar day. Days without outbound movements are included as zero-demand days in the variability calculation.'
  };
}
module.exports = { getDemandPatternAnalysis };
