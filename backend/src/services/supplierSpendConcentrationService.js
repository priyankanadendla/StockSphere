const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

const STATUSES = ['SENT', 'PARTIALLY_RECEIVED', 'RECEIVED'];
const DEFAULT_LIMIT = 100;
const MAX_LIMIT = 500;

function parseDate(value, field) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new ValidationError(field + ' must be a valid YYYY-MM-DD date');
  }
  return value;
}

function parsePositiveId(value, field, table) {
  if (value === undefined || value === null || value === '') return null;
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw new ValidationError(field + ' must be a positive whole number');
  if (!db.prepare('SELECT id FROM ' + table + ' WHERE id=?').get(id)) {
    throw new NotFoundError(field.replace('_id', '') + ' not found');
  }
  return id;
}

function round(value, places = 2) {
  return Number(value.toFixed(places));
}

function concentrationMetrics(rows, valueField = 'ordered_value') {
  const total = rows.reduce((sum, row) => sum + row[valueField], 0);
  const ranked = [...rows].sort((a, b) => b[valueField] - a[valueField]);
  const shares = ranked.map((row) => ({
    ...row,
    spend_share_percent: total > 0 ? round(row[valueField] / total * 100, 2) : 0
  }));
  const hhi = shares.reduce((sum, row) => sum + row.spend_share_percent ** 2, 0);
  const topOneShare = shares[0]?.spend_share_percent || 0;
  const topThreeShare = round(shares.slice(0, 3).reduce((sum, row) => sum + row.spend_share_percent, 0), 2);
  return {
    total_spend: round(total),
    supplier_count: rows.length,
    top_supplier_share_percent: topOneShare,
    top_three_supplier_share_percent: topThreeShare,
    supplier_concentration_index: round(hhi, 2),
    concentration_band: hhi < 1500 ? 'LOW' : hhi <= 2500 ? 'MODERATE' : 'HIGH',
    suppliers: shares
  };
}

function getSupplierSpendConcentration(options = {}) {
  const from = parseDate(options.from, 'from');
  const to = parseDate(options.to, 'to');
  if (from && to && from > to) throw new ValidationError('from must be on or before to');

  const status = String(options.status || '').toUpperCase();
  if (status && !STATUSES.includes(status)) {
    throw new ValidationError('status must be SENT, PARTIALLY_RECEIVED or RECEIVED');
  }
  const supplierId = parsePositiveId(options.supplier_id, 'supplier_id', 'suppliers');
  const productId = parsePositiveId(options.product_id, 'product_id', 'products');
  const limit = options.limit === undefined ? DEFAULT_LIMIT : Number(options.limit);
  const offset = options.offset === undefined ? 0 : Number(options.offset);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new ValidationError('limit must be between 1 and 500');
  }
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) {
    throw new ValidationError('offset must be between 0 and 1000000');
  }
  const conditions = ["po.status IN ('SENT','PARTIALLY_RECEIVED','RECEIVED')"];
  const params = { from, to, status, supplierId, productId };
  if (from) conditions.push('date(po.order_date)>=date(@from)');
  if (to) conditions.push('date(po.order_date)<=date(@to)');
  if (status) conditions.push('po.status=@status');
  if (supplierId !== null) conditions.push('po.supplier_id=@supplierId');
  if (productId !== null) conditions.push('poi.product_id=@productId');
  const where = 'WHERE ' + conditions.join(' AND ');

  const rows = db.prepare(
    'SELECT po.id AS purchase_order_id,po.po_number,po.status,po.order_date,po.expected_date,' +
    's.id AS supplier_id,s.name AS supplier_name,poi.id AS line_id,poi.product_id,' +
    'poi.product_sku,poi.product_name,p.category,poi.quantity_ordered,poi.quantity_received,' +
    'poi.unit_cost,poi.line_total AS ordered_value,' +
    'ROUND(poi.quantity_received*poi.unit_cost,2) AS received_value ' +
    'FROM purchase_orders po JOIN suppliers s ON s.id=po.supplier_id ' +
    'JOIN purchase_order_items poi ON poi.purchase_order_id=po.id ' +
    'JOIN products p ON p.id=poi.product_id ' + where +
    ' ORDER BY po.order_date DESC,po.id DESC,poi.id'
  ).all(params);

  const supplierMap = new Map();
  const categorySupplierMap = new Map();
  const productMap = new Map();
  const monthMap = new Map();
  const monthlySupplierMap = new Map();
  const totals = {
    purchase_order_lines: 0, purchase_orders: new Set(), ordered_units: 0,
    received_units: 0, ordered_value: 0, received_value: 0
  };

  for (const row of rows) {
    totals.purchase_order_lines += 1;
    totals.purchase_orders.add(row.purchase_order_id);
    totals.ordered_units += row.quantity_ordered;
    totals.received_units += row.quantity_received;
    totals.ordered_value += row.ordered_value;
    totals.received_value += row.received_value;

    if (!supplierMap.has(row.supplier_id)) {
      supplierMap.set(row.supplier_id, {
        supplier_id: row.supplier_id, supplier_name: row.supplier_name,
        purchase_orders: new Set(), line_items: 0, ordered_units: 0,
        received_units: 0, ordered_value: 0, received_value: 0,
        open_commitment_units: 0, open_commitment_value: 0,
        overdue_commitment_units: 0, overdue_commitment_value: 0,
        overdue_purchase_orders: new Set()
      });
    }
    const supplier = supplierMap.get(row.supplier_id);
    supplier.purchase_orders.add(row.purchase_order_id);
    supplier.line_items += 1;
    supplier.ordered_units += row.quantity_ordered;
    supplier.received_units += row.quantity_received;
    supplier.ordered_value += row.ordered_value;
    supplier.received_value += row.received_value;
    if (['SENT', 'PARTIALLY_RECEIVED'].includes(row.status)) {
      const outstandingUnits = Math.max(0, row.quantity_ordered - row.quantity_received);
      const outstandingValue = outstandingUnits * row.unit_cost;
      supplier.open_commitment_units += outstandingUnits;
      supplier.open_commitment_value += outstandingValue;
      if (outstandingUnits > 0 && row.expected_date && row.expected_date < new Date().toISOString().slice(0, 10)) {
        supplier.overdue_commitment_units += outstandingUnits;
        supplier.overdue_commitment_value += outstandingValue;
        supplier.overdue_purchase_orders.add(row.purchase_order_id);
      }
    }

    const category = row.category || 'UNCATEGORIZED';
    if (!categorySupplierMap.has(category)) categorySupplierMap.set(category, new Map());
    const categoryMap = categorySupplierMap.get(category);
    if (!categoryMap.has(row.supplier_id)) {
      categoryMap.set(row.supplier_id, {
        supplier_id: row.supplier_id, supplier_name: row.supplier_name,
        ordered_value: 0, line_items: 0
      });
    }
    const categorySupplier = categoryMap.get(row.supplier_id);
    categorySupplier.ordered_value += row.ordered_value;
    categorySupplier.line_items += 1;

    if (!productMap.has(row.product_id)) {
      productMap.set(row.product_id, {
        product_id: row.product_id, sku: row.product_sku,
        product_name: row.product_name, category,
        supplier_ids: new Set(), ordered_value: 0, ordered_units: 0
      });
    }
    const product = productMap.get(row.product_id);
    product.supplier_ids.add(row.supplier_id);
    product.ordered_value += row.ordered_value;
    product.ordered_units += row.quantity_ordered;

    const month = row.order_date.slice(0, 7);
    if (!monthMap.has(month)) monthMap.set(month, { month, ordered_value: 0, purchase_order_lines: 0 });
    monthMap.get(month).ordered_value += row.ordered_value;
    monthMap.get(month).purchase_order_lines += 1;
    if (!monthlySupplierMap.has(month)) monthlySupplierMap.set(month, new Map());
    const monthlySuppliers = monthlySupplierMap.get(month);
    if (!monthlySuppliers.has(row.supplier_id)) {
      monthlySuppliers.set(row.supplier_id, {
        supplier_id: row.supplier_id, supplier_name: row.supplier_name, ordered_value: 0
      });
    }
    monthlySuppliers.get(row.supplier_id).ordered_value += row.ordered_value;
  }

  const supplierRows = [...supplierMap.values()].map((row) => ({
    supplier_id: row.supplier_id, supplier_name: row.supplier_name,
    purchase_order_count: row.purchase_orders.size, line_items: row.line_items,
    ordered_units: row.ordered_units, received_units: row.received_units,
    ordered_value: round(row.ordered_value), received_value: round(row.received_value),
    fulfillment_percent: row.ordered_units ? round(row.received_units / row.ordered_units * 100, 1) : 0,
    open_commitment_units: row.open_commitment_units,
    open_commitment_value: round(row.open_commitment_value),
    overdue_commitment_units: row.overdue_commitment_units,
    overdue_commitment_value: round(row.overdue_commitment_value),
    overdue_purchase_order_count: row.overdue_purchase_orders.size
  }));
  const overall = concentrationMetrics(supplierRows);
  const categoryRows = [...categorySupplierMap.entries()].map(([category, supplierValues]) => {
    const metrics = concentrationMetrics([...supplierValues.values()]);
    return {
      category,
      total_spend: metrics.total_spend,
      supplier_count: metrics.supplier_count,
      top_supplier_share_percent: metrics.top_supplier_share_percent,
      top_three_supplier_share_percent: metrics.top_three_supplier_share_percent,
      supplier_concentration_index: metrics.supplier_concentration_index,
      concentration_band: metrics.concentration_band,
      leading_suppliers: metrics.suppliers.slice(0, 3)
    };
  }).sort((a, b) => b.total_spend - a.total_spend);

  const productRows = [...productMap.values()].map((row) => ({
    product_id: row.product_id, sku: row.sku, product_name: row.product_name,
    category: row.category, supplier_count: row.supplier_ids.size,
    ordered_units: row.ordered_units, ordered_value: round(row.ordered_value),
    sourcing_status: row.supplier_ids.size === 1 ? 'SINGLE_SOURCE' : 'MULTI_SOURCE'
  })).sort((a, b) => b.ordered_value - a.ordered_value);

  const months = [...monthMap.values()].map((row) => ({
    month: row.month, ordered_value: round(row.ordered_value),
    purchase_order_lines: row.purchase_order_lines
  })).sort((a, b) => a.month.localeCompare(b.month));

  const monthlyConcentration = [...monthlySupplierMap.entries()].map(([month, suppliers]) => {
    const metrics = concentrationMetrics([...suppliers.values()]);
    return {
      month,
      total_spend: metrics.total_spend,
      supplier_count: metrics.supplier_count,
      top_supplier_share_percent: metrics.top_supplier_share_percent,
      supplier_concentration_index: metrics.supplier_concentration_index,
      concentration_band: metrics.concentration_band,
      leading_supplier: metrics.suppliers[0] || null
    };
  }).sort((a, b) => a.month.localeCompare(b.month));

  const totalOrderedValue = round(totals.ordered_value);
  const totalReceivedValue = round(totals.received_value);
  const singleSourceProducts = productRows.filter((row) => row.sourcing_status === 'SINGLE_SOURCE');
  return {
    concentration: {
      total_spend: overall.total_spend,
      supplier_count: overall.supplier_count,
      top_supplier_share_percent: overall.top_supplier_share_percent,
      top_three_supplier_share_percent: overall.top_three_supplier_share_percent,
      supplier_concentration_index: overall.supplier_concentration_index,
      concentration_band: overall.concentration_band,
      suppliers: overall.suppliers
    },
    categories: categoryRows,
    products: productRows.slice(0, limit),
    monthly_spend: months,
    monthly_concentration: monthlyConcentration,
    purchase_order_lines: rows.slice(offset, offset + limit),
    summary: {
      purchase_order_lines: totals.purchase_order_lines,
      purchase_orders: totals.purchase_orders.size,
      ordered_units: totals.ordered_units,
      received_units: totals.received_units,
      ordered_value: totalOrderedValue,
      received_value: totalReceivedValue,
      fulfillment_percent: totals.ordered_units ? round(totals.received_units / totals.ordered_units * 100, 1) : 0,
      single_source_products: singleSourceProducts.length,
      products_reviewed: productRows.length,
      single_source_spend: round(singleSourceProducts.reduce((sum, row) => sum + row.ordered_value, 0))
    },
    filters: { from, to, status: status || null, supplier_id: supplierId, product_id: productId },
    pagination: {
      limit, offset, returned: Math.min(limit, Math.max(0, rows.length - offset)),
      total: rows.length, products_returned: Math.min(limit, productRows.length)
    },
    methodology: 'Spend is calculated from recorded purchase order line totals and grouped by supplier and product category. The concentration index is the sum of squared supplier spend shares expressed on a 0-10,000 scale. Bands are descriptive screening thresholds (LOW below 1,500; MODERATE 1,500-2,500; HIGH above 2,500), not a substitute for procurement risk review. Single-source products are products represented by exactly one supplier in the selected purchase-order history; this does not prove that no alternative supplier exists.'
  };
}

module.exports = { getSupplierSpendConcentration };
