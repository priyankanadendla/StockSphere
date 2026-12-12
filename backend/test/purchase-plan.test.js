const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  parseBudget,
  priorityScore,
  buildSupplierPurchasePlan,
  purchasePlanToCsv
} = require('../src/services/purchasePlanService');

test('parseBudget returns null when no spending limit is supplied', () => {
  assert.equal(parseBudget(undefined), null);
  assert.equal(parseBudget(''), null);
});

test('parseBudget accepts zero and positive monetary limits', () => {
  assert.equal(parseBudget('0'), 0);
  assert.equal(parseBudget('1250.50'), 1250.5);
});

test('parseBudget rejects negative, infinite, and non-numeric values', () => {
  for (const value of ['-1', 'Infinity', 'not-money']) {
    assert.throws(() => parseBudget(value), /non-negative amount/);
  }
});

test('priority score places urgent low-cover products first', () => {
  assert.ok(priorityScore({ days_of_cover: 2 }) < priorityScore({ days_of_cover: 15 }));
  assert.ok(priorityScore({ days_of_cover: 15 }) < priorityScore({ days_of_cover: null }));
});

test('purchase plan groups requested items by supplier', () => {
  const result = buildSupplierPurchasePlan([
    { id: 1, sku: 'A', name: 'Alpha', supplier_name: 'Supplier A', suggested_order_quantity: 5, unit_price: 10, days_of_cover: 2 },
    { id: 2, sku: 'B', name: 'Beta', supplier_name: 'Supplier A', suggested_order_quantity: 2, unit_price: 20, days_of_cover: 5 },
    { id: 3, sku: 'C', name: 'Gamma', supplier_name: 'Supplier B', suggested_order_quantity: 1, unit_price: 30, days_of_cover: 8 }
  ]);
  assert.equal(result.supplier_count, 2);
  assert.equal(result.planned_line_count, 3);
  assert.equal(result.planned_cost, 120);
  assert.equal(result.suppliers[0].supplier_name, 'Supplier A');
  assert.equal(result.suppliers[0].total_units, 7);
});

test('purchase plan spends no more than the configured budget', () => {
  const result = buildSupplierPurchasePlan([
    { id: 1, sku: 'A', name: 'Urgent', supplier_name: 'Supplier A', suggested_order_quantity: 10, unit_price: 10, days_of_cover: 1 },
    { id: 2, sku: 'B', name: 'Later', supplier_name: 'Supplier B', suggested_order_quantity: 10, unit_price: 10, days_of_cover: 20 }
  ], { budget: 50 });
  assert.equal(result.planned_cost, 50);
  assert.equal(result.budget_remaining, 0);
  assert.equal(result.items[0].approved_quantity, 5);
  assert.equal(result.items[0].partially_funded, true);
  assert.equal(result.deferred_line_count, 1);
});

test('purchase plan prioritizes lowest days of cover when budget is limited', () => {
  const result = buildSupplierPurchasePlan([
    { id: 1, sku: 'LATER', name: 'Later', supplier_name: 'B', suggested_order_quantity: 2, unit_price: 10, days_of_cover: 30 },
    { id: 2, sku: 'URGENT', name: 'Urgent', supplier_name: 'A', suggested_order_quantity: 2, unit_price: 10, days_of_cover: 2 }
  ], { budget: 20 });
  assert.equal(result.items[0].sku, 'URGENT');
  assert.equal(result.items[1].sku, 'LATER');
});

test('purchase plan can exclude products without an assigned supplier', () => {
  const result = buildSupplierPurchasePlan([
    { id: 1, sku: 'A', name: 'Assigned', supplier_name: 'Supplier A', suggested_order_quantity: 1, unit_price: 10, days_of_cover: 2 },
    { id: 2, sku: 'B', name: 'Unassigned', supplier_name: null, suggested_order_quantity: 1, unit_price: 10, days_of_cover: 1 }
  ], { include_unassigned: 'false' });
  assert.equal(result.planned_line_count, 1);
  assert.equal(result.items[0].sku, 'A');
});

test('purchase plan returns no line items when there are no reorder candidates', () => {
  const result = buildSupplierPurchasePlan([
    { id: 1, sku: 'A', suggested_order_quantity: 0, unit_price: 10, days_of_cover: 10 }
  ]);
  assert.equal(result.planned_line_count, 0);
  assert.equal(result.planned_cost, 0);
  assert.equal(result.supplier_count, 0);
});

test('purchase plan does not exceed budget when a line costs more than remaining funds', () => {
  const result = buildSupplierPurchasePlan([
    { id: 1, sku: 'A', supplier_name: 'Supplier A', suggested_order_quantity: 1, unit_price: 100, days_of_cover: 1 }
  ], { budget: 50 });
  assert.equal(result.planned_line_count, 0);
  assert.equal(result.deferred_line_count, 1);
  assert.equal(result.planned_cost, 0);
  assert.equal(result.budget_remaining, 50);
});

test('purchase plan supports zero-cost inventory items without division errors', () => {
  const result = buildSupplierPurchasePlan([
    { id: 1, sku: 'FREE', supplier_name: 'Supplier A', suggested_order_quantity: 3, unit_price: 0, days_of_cover: 1 }
  ], { budget: 0 });
  assert.equal(result.planned_line_count, 1);
  assert.equal(result.items[0].approved_quantity, 3);
  assert.equal(result.planned_cost, 0);
});


test('purchase plan CSV includes procurement columns and approved quantities', () => {
  const csv = purchasePlanToCsv({
    items: [{
      supplier_name: 'Supplier A',
      sku: 'SKU-1',
      product_name: 'Widget',
      days_of_cover: 3,
      requested_quantity: 10,
      approved_quantity: 5,
      unit_price: 12,
      line_total: 60,
      partially_funded: true
    }]
  });
  assert.ok(csv.startsWith('"Supplier","SKU","Product"'));
  assert.ok(csv.includes('"Supplier A","SKU-1","Widget"'));
  assert.ok(csv.includes('"10","5","12","60","true"'));
});

test('purchase plan CSV protects spreadsheet formulas', () => {
  const csv = purchasePlanToCsv({
    items: [{
      supplier_name: '=1+1',
      sku: '+SUM(1,1)',
      product_name: '@unsafe',
      days_of_cover: null,
      requested_quantity: 1,
      approved_quantity: 1,
      unit_price: 1,
      line_total: 1,
      partially_funded: false
    }]
  });
  assert.ok(csv.includes("'=1+1"));
  assert.ok(csv.includes("'+SUM"));
  assert.ok(csv.includes("'@unsafe"));
});

test('purchase plan CSV handles an empty plan', () => {
  const csv = purchasePlanToCsv({ items: [] });
  assert.equal(csv.split('\\r\\n').length, 1);
  assert.ok(csv.includes('"Supplier"'));
});

test('purchase plan reports partial funding and supplier totals consistently', () => {
  const result = buildSupplierPurchasePlan([
    { id: 1, sku: 'A', supplier_name: 'Supplier A', suggested_order_quantity: 4, unit_price: 12.5, days_of_cover: 3 }
  ], { budget: 25 });
  assert.equal(result.partially_funded_count, 1);
  assert.equal(result.suppliers[0].estimated_cost, 25);
  assert.equal(result.suppliers[0].total_units, 2);
});
