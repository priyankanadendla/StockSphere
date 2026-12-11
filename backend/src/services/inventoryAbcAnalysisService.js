const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

const DEFAULT_LOOKBACK_DAYS = 90;
const MAX_LOOKBACK_DAYS = 730;

function parseDays(value) {
  if (value === undefined || value === null || value === '') return DEFAULT_LOOKBACK_DAYS;
  const days = Number(value);
  if (!Number.isSafeInteger(days) || days < 1 || days > MAX_LOOKBACK_DAYS) {
    throw new ValidationError(\`lookback_days must be a whole number between 1 and \${MAX_LOOKBACK_DAYS}\`);
  }
  return days;
}

function parseThreshold(value, fallback, name) {
  if (value === undefined || value === null || value === '') return fallback;
  const threshold = Number(value);
  if (!Number.isFinite(threshold) || threshold <= 0 || threshold > 100) {
    throw new ValidationError(\`\${name} must be greater than 0 and no more than 100\`);
  }
  return threshold;
}

function getAbcInventoryAnalysis(options = {}) {
  const lookbackDays = parseDays(options.lookback_days);
  const aThreshold = parseThreshold(options.a_threshold, 80, 'a_threshold');
  const bThreshold = parseThreshold(options.b_threshold, 95, 'b_threshold');
  if (aThreshold >= bThreshold) {
    throw new ValidationError('a_threshold must be lower than b_threshold');
  }

  const params = { lookbackDays };
  const conditions = [];
  if (options.category !== undefined && String(options.category).trim()) {
    conditions.push('p.category = @category');
    params.category = String(options.category).trim();
  }
  if (options.supplier_id !== undefined) {
    const supplierId = Number(options.supplier_id);
    if (!Number.isSafeInteger(supplierId) || supplierId <= 0) {
      throw new ValidationError('Invalid supplier_id');
    }
    if (!db.prepare('SELECT id FROM suppliers WHERE id = ?').get(supplierId)) {
      throw new NotFoundError('Supplier not found');
    }
    conditions.push('p.supplier_id = @supplierId');
    params.supplierId = supplierId;
  }

  const where = conditions.length ? \`WHERE \${conditions.join(' AND ')}\` : '';
  const rows = db.prepare(\`
    SELECT
      p.id AS product_id,
      p.sku,
      p.name AS product_name,
      p.category,
      p.quantity AS current_quantity,
      p.unit_price,
      COUNT(sm.id) AS outbound_movement_count,
      COALESCE(SUM(ABS(sm.change_amount)), 0) AS outbound_units,
      COALESCE(SUM(ABS(sm.change_amount) * p.unit_price), 0) AS consumption_value
    FROM products p
    LEFT JOIN stock_movements sm
      ON sm.product_id = p.id
      AND sm.change_amount < 0
      AND date(sm.created_at) >= date('now', '-' || @lookbackDays || ' days')
      AND date(sm.created_at) <= date('now')
    \${where}
    GROUP BY p.id
    ORDER BY consumption_value DESC, p.name COLLATE NOCASE, p.sku COLLATE NOCASE
  \`).all(params);

  const totalConsumptionValue = rows.reduce((total, row) => total + row.consumption_value, 0);
  let cumulativeValue = 0;
  const products = rows.map((row) => {
    const value = Number(row.consumption_value.toFixed(2));
    const contribution = totalConsumptionValue > 0
      ? (row.consumption_value / totalConsumptionValue) * 100
      : 0;
    cumulativeValue += row.consumption_value;
    const cumulativeContribution = totalConsumptionValue > 0
      ? (cumulativeValue / totalConsumptionValue) * 100
      : 0;

    let classification = 'UNCLASSIFIED';
    if (row.outbound_movement_count > 0 && totalConsumptionValue > 0) {
      classification = cumulativeContribution <= aThreshold ? 'A'
        : cumulativeContribution <= bThreshold ? 'B' : 'C';
      // The highest-value item belongs to A even when it alone exceeds the A threshold.
      if (products.length === 0) classification = 'A';
    }

    return {
      ...row,
      consumption_value: value,
      contribution_percent: Number(contribution.toFixed(2)),
      cumulative_contribution_percent: Number(cumulativeContribution.toFixed(2)),
      abc_class: classification
    };
  });

  const summary = products.reduce((result, product) => {
    result.total_products += 1;
    result.total_outbound_units += product.outbound_units;
    result.total_consumption_value = Number((result.total_consumption_value + product.consumption_value).toFixed(2));
    result[product.abc_class.toLowerCase()].products += 1;
    result[product.abc_class.toLowerCase()].consumption_value = Number(
      (result[product.abc_class.toLowerCase()].consumption_value + product.consumption_value).toFixed(2)
    );
    return result;
  }, {
    total_products: 0,
    total_outbound_units: 0,
    total_consumption_value: 0,
    a: { products: 0, consumption_value: 0 },
    b: { products: 0, consumption_value: 0 },
    c: { products: 0, consumption_value: 0 },
    unclassified: { products: 0, consumption_value: 0 }
  });

  return {
    products,
    summary,
    filters: {
      lookback_days: lookbackDays,
      category: params.category || null,
      supplier_id: params.supplierId || null,
      a_threshold: aThreshold,
      b_threshold: bThreshold
    },
    methodology: 'ABC classes are assigned by descending outbound consumption value. Consumption value is outbound units multiplied by the current product unit price. A is the highest-value group up to the configured cumulative threshold, B extends to the second threshold, and C contains the remainder. Products without outbound movements are unclassified.'
  };
}

module.exports = { getAbcInventoryAnalysis };
