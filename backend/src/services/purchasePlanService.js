const { ValidationError } = require('../utils/errors');
const intelligence = require('./inventoryIntelligenceService');

function parseBudget(value) {
  if (value === undefined || value === null || value === '') return null;
  const budget = Number(value);
  if (!Number.isFinite(budget) || budget < 0 || budget > 1000000000000) {
    throw new ValidationError('budget must be a non-negative amount');
  }
  return Number(budget.toFixed(2));
}

function priorityScore(product) {
  if (product.days_of_cover === null) return 1000000;
  return Math.max(0, Number(product.days_of_cover));
}

function buildSupplierPurchasePlan(products, options = {}) {
  const budget = parseBudget(options.budget);
  const includeUnassigned = String(options.include_unassigned || 'true').toLowerCase() !== 'false';
  const candidates = products
    .filter((product) => Number(product.suggested_order_quantity) > 0)
    .filter((product) => includeUnassigned || product.supplier_name)
    .slice()
    .sort((a, b) => priorityScore(a) - priorityScore(b) ||
      Number(b.suggested_order_quantity) - Number(a.suggested_order_quantity) ||
      String(a.sku).localeCompare(String(b.sku)));

  let remainingBudget = budget;
  const plannedItems = [];
  let deferredItems = 0;

  for (const product of candidates) {
    const requestedQuantity = Math.max(0, Math.floor(Number(product.suggested_order_quantity) || 0));
    const unitPrice = Math.max(0, Number(product.unit_price) || 0);
    let approvedQuantity = requestedQuantity;

    if (remainingBudget !== null && unitPrice > 0) {
      approvedQuantity = Math.min(requestedQuantity, Math.floor((remainingBudget + 1e-9) / unitPrice));
    }

    if (approvedQuantity < 1) {
      deferredItems += 1;
      continue;
    }

    const lineTotal = Number((approvedQuantity * unitPrice).toFixed(2));
    if (remainingBudget !== null) {
      remainingBudget = Math.max(0, Number((remainingBudget - lineTotal).toFixed(2)));
    }

    plannedItems.push({
      product_id: product.id,
      sku: product.sku,
      product_name: product.name,
      supplier_name: product.supplier_name || 'Unassigned',
      days_of_cover: product.days_of_cover,
      requested_quantity: requestedQuantity,
      approved_quantity: approvedQuantity,
      unit_price: unitPrice,
      line_total: lineTotal,
      partially_funded: approvedQuantity < requestedQuantity
    });
  }

  const suppliers = new Map();
  for (const item of plannedItems) {
    const key = item.supplier_name;
    if (!suppliers.has(key)) {
      suppliers.set(key, {
        supplier_name: key,
        line_count: 0,
        total_units: 0,
        estimated_cost: 0,
        items: []
      });
    }
    const supplier = suppliers.get(key);
    supplier.line_count += 1;
    supplier.total_units += item.approved_quantity;
    supplier.estimated_cost = Number((supplier.estimated_cost + item.line_total).toFixed(2));
    supplier.items.push(item);
  }

  const supplierPlans = Array.from(suppliers.values())
    .sort((a, b) => b.estimated_cost - a.estimated_cost ||
      a.supplier_name.localeCompare(b.supplier_name));
  const plannedCost = Number(plannedItems.reduce((sum, item) => sum + item.line_total, 0).toFixed(2));

  return {
    budget,
    planned_cost: plannedCost,
    budget_remaining: remainingBudget,
    planned_line_count: plannedItems.length,
    deferred_line_count: deferredItems,
    partially_funded_count: plannedItems.filter((item) => item.partially_funded).length,
    supplier_count: supplierPlans.length,
    suppliers: supplierPlans,
    items: plannedItems
  };
}

function getSupplierPurchasePlan(options = {}) {
  const forecast = intelligence.getDemandForecast(options);
  const plan = buildSupplierPurchasePlan(forecast.products, options);
  return {
    parameters: forecast.parameters,
    ...plan
  };
}


function purchasePlanToCsv(plan) {
  const columns = [
    ['supplier_name', 'Supplier'],
    ['sku', 'SKU'],
    ['product_name', 'Product'],
    ['days_of_cover', 'Days of cover'],
    ['requested_quantity', 'Requested quantity'],
    ['approved_quantity', 'Approved quantity'],
    ['unit_price', 'Unit price'],
    ['line_total', 'Line total'],
    ['partially_funded', 'Partially funded']
  ];
  const escape = (value) => {
    const text = value === null || value === undefined ? '' : String(value);
    const safe = /^[=+@\\-]/.test(text) ? "'" + text : text;
    return '"' + safe.replace(/"/g, '""') + '"';
  };
  const rows = Array.isArray(plan.items) ? plan.items : [];
  return [
    columns.map(([, label]) => escape(label)).join(','),
    ...rows.map((row) => columns.map(([key]) => escape(row[key])).join(','))
  ].join('\\r\\n');
}

module.exports = {
  parseBudget,
  priorityScore,
  buildSupplierPurchasePlan,
  getSupplierPurchasePlan,
  purchasePlanToCsv
};
