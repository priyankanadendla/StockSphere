const db = require('../db');
const { ValidationError } = require('../utils/errors');

const DEFAULT_PERIOD_DAYS = 90;
const MAX_PERIOD_DAYS = 730;
const SLOW_MOVING_DAYS = 90;
const DEAD_STOCK_DAYS = 180;

function parsePeriod(value) {
  if (value === undefined || value === null || value === '') return DEFAULT_PERIOD_DAYS;
  const days = Number(value);
  if (!Number.isSafeInteger(days) || days < 1 || days > MAX_PERIOD_DAYS) {
    throw new ValidationError('period_days must be a whole number between 1 and ' + MAX_PERIOD_DAYS);
  }
  return days;
}

function normalizeFilters(options) {
  const params = { periodDays: parsePeriod(options.period_days) };
  const conditions = [];
  if (options.category !== undefined && String(options.category).trim()) {
    conditions.push('p.category = @category');
    params.category = String(options.category).trim();
  }
  if (options.supplier_id !== undefined) {
    const supplierId = Number(options.supplier_id);
    if (!Number.isSafeInteger(supplierId) || supplierId < 1) {
      throw new ValidationError('supplier_id must be a positive whole number');
    }
    conditions.push('p.supplier_id = @supplierId');
    params.supplierId = supplierId;
  }
  if (options.product_id !== undefined) {
    const productId = Number(options.product_id);
    if (!Number.isSafeInteger(productId) || productId < 1) {
      throw new ValidationError('product_id must be a positive whole number');
    }
    conditions.push('p.id = @productId');
    params.productId = productId;
  }
  return { params, where: conditions.length ? 'WHERE ' + conditions.join(' AND ') : '' };
}

function classifyMovement(row, periodDays) {
  if (!row.last_outbound_at) return 'NO_OUTBOUND_HISTORY';
  const age = row.days_since_last_outbound;
  if (age >= DEAD_STOCK_DAYS) return 'DEAD_STOCK';
  if (age >= SLOW_MOVING_DAYS) return 'SLOW_MOVING';
  if (row.outbound_units === 0) return 'NO_OUTBOUND_IN_PERIOD';
  if (row.average_inventory <= 0) return 'NO_AVERAGE_STOCK';
  if (row.inventory_turnover_ratio >= 1) return 'FAST_MOVING';
  return 'ACTIVE';
}

function getInventoryTurnover(options = {}) {
  const filters = normalizeFilters(options);
  const rows = db.prepare(
    'SELECT p.id AS product_id, p.sku, p.name AS product_name, p.category, ' +
    'p.supplier_id, p.quantity AS closing_quantity, p.unit_price, ' +
    'COALESCE(SUM(sm.change_amount), 0) AS net_movement, ' +
    'COALESCE(SUM(CASE WHEN sm.change_amount < 0 THEN ABS(sm.change_amount) ELSE 0 END), 0) AS outbound_units, ' +
    'COALESCE(SUM(CASE WHEN sm.change_amount > 0 THEN sm.change_amount ELSE 0 END), 0) AS inbound_units, ' +
    'SUM(CASE WHEN sm.change_amount < 0 THEN 1 ELSE 0 END) AS outbound_movement_count, ' +
    'MAX(CASE WHEN sm.change_amount < 0 THEN sm.created_at END) AS last_outbound_in_period, ' +
    '(SELECT MAX(history.created_at) FROM stock_movements history ' +
    ' WHERE history.product_id = p.id AND history.change_amount < 0) AS last_outbound_at ' +
    'FROM products p LEFT JOIN stock_movements sm ON sm.product_id = p.id ' +
    'AND date(sm.created_at) >= date(\'now\', \'-\' || @periodDays || \' days\') ' +
    'AND date(sm.created_at) <= date(\'now\') ' +
    filters.where +
    ' GROUP BY p.id ORDER BY p.name COLLATE NOCASE, p.sku COLLATE NOCASE'
  ).all(filters.params);

  const products = rows.map((row) => {
    const openingQuantity = row.closing_quantity - row.net_movement;
    const averageInventory = (openingQuantity + row.closing_quantity) / 2;
    const dailyOutbound = row.outbound_units / filters.params.periodDays;
    const turnover = averageInventory > 0 ? row.outbound_units / averageInventory : null;
    const daysInventoryOnHand = dailyOutbound > 0 && averageInventory >= 0
      ? Number((averageInventory / dailyOutbound).toFixed(1))
      : null;
    const daysSinceLastOutbound = row.last_outbound_at
      ? Math.max(0, Math.floor((Date.now() - new Date(row.last_outbound_at + 'Z').getTime()) / 86400000))
      : null;
    const enriched = {
      ...row,
      opening_quantity: openingQuantity,
      average_inventory: Number(averageInventory.toFixed(2)),
      average_daily_outbound: Number(dailyOutbound.toFixed(2)),
      inventory_turnover_ratio: turnover === null ? null : Number(turnover.toFixed(3)),
      days_inventory_on_hand: daysInventoryOnHand,
      average_inventory_value: Number((averageInventory * row.unit_price).toFixed(2)),
      days_since_last_outbound: daysSinceLastOutbound
    };
    enriched.movement_status = classifyMovement(enriched, filters.params.periodDays);
    enriched.data_quality = openingQuantity < 0 ? 'NEGATIVE_DERIVED_OPENING_STOCK' : 'OK';
    return enriched;
  });

  const summary = products.reduce((result, item) => {
    result.products += 1;
    result.outbound_units += item.outbound_units;
    result.inbound_units += item.inbound_units;
    result.closing_units += item.closing_quantity;
    result.estimated_average_inventory_value = Number(
      (result.estimated_average_inventory_value + item.average_inventory_value).toFixed(2)
    );
    result[item.movement_status.toLowerCase()] += 1;
    if (item.inventory_turnover_ratio !== null) {
      result.turnover_products += 1;
      result.turnover_ratio_sum += item.inventory_turnover_ratio;
    }
    if (item.data_quality !== 'OK') result.data_quality_warnings += 1;
    return result;
  }, {
    products: 0,
    outbound_units: 0,
    inbound_units: 0,
    closing_units: 0,
    estimated_average_inventory_value: 0,
    turnover_products: 0,
    turnover_ratio_sum: 0,
    fast_moving: 0,
    active: 0,
    slow_moving: 0,
    dead_stock: 0,
    no_outbound_history: 0,
    no_outbound_in_period: 0,
    no_average_stock: 0,
    data_quality_warnings: 0
  });

  summary.average_turnover_ratio = summary.turnover_products
    ? Number((summary.turnover_ratio_sum / summary.turnover_products).toFixed(3))
    : null;
  delete summary.turnover_ratio_sum;

  return {
    products,
    summary,
    filters: {
      period_days: filters.params.periodDays,
      category: filters.params.category || null,
      supplier_id: filters.params.supplierId || null,
      product_id: filters.params.productId || null
    },
    definitions: {
      inventory_turnover_ratio: 'Outbound units divided by estimated average inventory during the selected period.',
      days_inventory_on_hand: 'Estimated average inventory divided by average daily outbound units.',
      average_inventory: 'Arithmetic mean of derived opening quantity and current closing quantity; this is a period-end approximation, not a daily weighted average.',
      movement_status: 'FAST_MOVING uses a turnover ratio of at least 1; SLOW_MOVING is 90 or more days since last outbound movement; DEAD_STOCK is 180 or more days; other statuses indicate activity or missing movement history.'
    }
  };
}

module.exports = { getInventoryTurnover };
