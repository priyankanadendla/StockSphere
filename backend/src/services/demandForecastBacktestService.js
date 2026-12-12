const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

function getDemandForecastBacktest(options = {}) {
  const historyDays = options.history_days === undefined ? 90 : Number(options.history_days);
  const testDays = options.test_days === undefined ? 30 : Number(options.test_days);
  if (!Number.isSafeInteger(historyDays) || historyDays < 14 || historyDays > 365) throw new ValidationError('history_days must be between 14 and 365');
  if (!Number.isSafeInteger(testDays) || testDays < 7 || testDays >= historyDays) throw new ValidationError('test_days must be at least 7 and smaller than history_days');
  const productId = options.product_id === undefined ? null : Number(options.product_id);
  if (productId !== null && (!Number.isSafeInteger(productId) || productId < 1)) throw new ValidationError('product_id must be a positive whole number');
  if (productId !== null && !db.prepare('SELECT id FROM products WHERE id=?').get(productId)) throw new NotFoundError('Product not found');
  const today = new Date().toISOString().slice(0, 10);
  const startDate = new Date(Date.parse(today + 'T00:00:00Z') - (historyDays - 1) * 86400000).toISOString().slice(0, 10);
  const testStart = new Date(Date.parse(today + 'T00:00:00Z') - (testDays - 1) * 86400000).toISOString().slice(0, 10);
  const trainingDays = historyDays - testDays;
  const productFilter = productId === null ? '' : 'WHERE p.id=@productId';
  const products = db.prepare(
    'SELECT p.id AS product_id,p.sku,p.name AS product_name,p.category,p.quantity AS current_quantity ' +
    'FROM products p ' + productFilter + ' ORDER BY p.name COLLATE NOCASE'
  ).all(productId === null ? {} : { productId });
  const rows = db.prepare(
    'SELECT p.id AS product_id,' +
    'COALESCE(SUM(CASE WHEN date(sm.created_at)>=date(@startDate) AND date(sm.created_at)<date(@testStart) THEN ABS(sm.change_amount) ELSE 0 END),0) AS training_units,' +
    'COUNT(DISTINCT CASE WHEN date(sm.created_at)>=date(@startDate) AND date(sm.created_at)<date(@testStart) THEN date(sm.created_at) END) AS training_active_days,' +
    'COALESCE(SUM(CASE WHEN date(sm.created_at)>=date(@testStart) AND date(sm.created_at)<=date(@today) THEN ABS(sm.change_amount) ELSE 0 END),0) AS actual_test_units,' +
    'COUNT(DISTINCT CASE WHEN date(sm.created_at)>=date(@testStart) AND date(sm.created_at)<=date(@today) THEN date(sm.created_at) END) AS test_active_days ' +
    'FROM products p LEFT JOIN stock_movements sm ON sm.product_id=p.id AND sm.change_amount<0 ' +
    'AND date(sm.created_at)>=date(@startDate) AND date(sm.created_at)<=date(@today) ' +
    (productId === null ? '' : 'WHERE p.id=@productId ') +
    'GROUP BY p.id'
  ).all({ startDate, testStart, today, ...(productId === null ? {} : { productId }) });
  const byId = new Map(rows.map((row) => [row.product_id, row]));
  const reports = products.map((product) => {
    const row = byId.get(product.product_id);
    const averageDailyTrainingDemand = row.training_units / trainingDays;
    const forecastUnits = row.training_active_days > 0 ? Math.ceil(averageDailyTrainingDemand * testDays) : null;
    const actualUnits = row.actual_test_units;
    const absoluteError = forecastUnits === null ? null : Math.abs(forecastUnits - actualUnits);
    const signedError = forecastUnits === null ? null : forecastUnits - actualUnits;
    const status = forecastUnits === null ? 'NO_TRAINING_HISTORY'
      : actualUnits === 0 ? 'ZERO_ACTUAL_DEMAND'
        : signedError > 0 ? 'OVER_FORECAST' : signedError < 0 ? 'UNDER_FORECAST' : 'EXACT';
    return {
      ...product,
      training_days: trainingDays,
      training_units: row.training_units,
      training_active_days: row.training_active_days,
      average_daily_training_demand: Number(averageDailyTrainingDemand.toFixed(3)),
      test_days: testDays,
      actual_test_units: actualUnits,
      test_active_days: row.test_active_days,
      forecast_test_units: forecastUnits,
      signed_forecast_error: signedError,
      absolute_forecast_error: absoluteError,
      absolute_percentage_error: actualUnits > 0 && absoluteError !== null
        ? Number((absoluteError / actualUnits * 100).toFixed(2)) : null,
      evaluation_status: status
    };
  });
  const evaluated = reports.filter((row) => row.forecast_test_units !== null);
  const totalActual = evaluated.reduce((sum, row) => sum + row.actual_test_units, 0);
  const totalForecast = evaluated.reduce((sum, row) => sum + row.forecast_test_units, 0);
  const totalAbsoluteError = evaluated.reduce((sum, row) => sum + row.absolute_forecast_error, 0);
  const summary = {
    products: reports.length,
    evaluated_products: evaluated.length,
    products_without_training_history: reports.filter((row) => row.evaluation_status === 'NO_TRAINING_HISTORY').length,
    over_forecast_products: reports.filter((row) => row.evaluation_status === 'OVER_FORECAST').length,
    under_forecast_products: reports.filter((row) => row.evaluation_status === 'UNDER_FORECAST').length,
    zero_actual_demand_products: reports.filter((row) => row.evaluation_status === 'ZERO_ACTUAL_DEMAND').length,
    total_forecast_units: totalForecast,
    total_actual_units: totalActual,
    total_absolute_error: totalAbsoluteError,
    weighted_absolute_percentage_error: totalActual > 0
      ? Number((totalAbsoluteError / totalActual * 100).toFixed(2)) : null,
    forecast_bias_percent: totalActual > 0
      ? Number(((totalForecast - totalActual) / totalActual * 100).toFixed(2)) : null
  };
  return {
    products: reports,
    summary,
    filters: { history_days: historyDays, test_days: testDays, training_days: trainingDays, product_id: productId },
    methodology: 'A simple average-daily-outbound baseline is fitted on the first training_days of the selected window and evaluated against actual outbound units in the final test_days. WAPE is total absolute error divided by total actual units. Negative movements are used as demand proxy; this is a holdout backtest, not a future forecast.'
  };
}
module.exports = { getDemandForecastBacktest };
