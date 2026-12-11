const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-concentration-edge-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const { getSupplierSpendConcentration } = require('../src/services/supplierSpendConcentrationService');

let sequence = 0;
function supplier(name) {
  return Number(db.prepare('INSERT INTO suppliers(name,company) VALUES(?,?)')
    .run('Edge ' + name + ' ' + (++sequence), 'Edge tests').lastInsertRowid);
}
function product(name, category = 'General') {
  const suffix = ++sequence;
  return Number(db.prepare('INSERT INTO products(sku,name,quantity,unit_price,category) VALUES(?,?,?,?,?)')
    .run('EDGE-' + name + '-' + suffix, 'Edge ' + name, 0, 1, category).lastInsertRowid);
}
function order(supplierId, productId, month, amount, quantity = 1) {
  const suffix = ++sequence;
  const date = month + '-15';
  const po = Number(db.prepare(
    'INSERT INTO purchase_orders(po_number,supplier_id,status,order_date,expected_date,subtotal) VALUES(?,?,?,?,?,?)'
  ).run('EDGE-PO-' + suffix, supplierId, 'RECEIVED', date, date, amount).lastInsertRowid);
  db.prepare(
    'INSERT INTO purchase_order_items(purchase_order_id,product_id,product_sku,product_name,quantity_ordered,quantity_received,unit_cost,line_total) VALUES(?,?,?,?,?,?,?,?)'
  ).run(po, productId, 'EDGE-' + suffix, 'Edge item', quantity, quantity, amount / quantity, amount);
}

test('keeps a zero-value purchasing history finite and explicitly zero', () => {
  const s = supplier('ZERO');
  const p = product('ZERO');
  order(s, p, '2026-01', 0);
  const result = getSupplierSpendConcentration({ from: '2026-01-01', to: '2026-01-31' });
  assert.equal(result.concentration.total_spend, 0);
  assert.equal(result.concentration.top_supplier_share_percent, 0);
  assert.equal(result.concentration.supplier_concentration_index, 0);
  assert.equal(result.concentration.suppliers[0].spend_share_percent, 0);
});

test('uses rounded percentage shares consistently for equal supplier spend', () => {
  const p = product('EQUAL', 'Equal-share');
  for (let i = 0; i < 4; i += 1) {
    const s = supplier('EQUAL-' + i);
    order(s, p, '2026-02', 25);
  }
  const result = getSupplierSpendConcentration({ from: '2026-02-01', to: '2026-02-28' });
  assert.equal(result.concentration.supplier_count, 4);
  assert.equal(result.concentration.top_supplier_share_percent, 25);
  assert.equal(result.concentration.top_three_supplier_share_percent, 75);
  assert.equal(result.concentration.supplier_concentration_index, 2500);
  assert.equal(result.concentration.concentration_band, 'MODERATE');
});

test('aggregates multiple purchase lines for the same supplier before computing shares', () => {
  const s1 = supplier('MULTILINE-A');
  const s2 = supplier('MULTILINE-B');
  const p1 = product('MULTILINE-1', 'Lines');
  const p2 = product('MULTILINE-2', 'Lines');
  order(s1, p1, '2026-03', 30);
  order(s1, p2, '2026-03', 20);
  order(s2, p1, '2026-03', 50);
  const result = getSupplierSpendConcentration({ from: '2026-03-01', to: '2026-03-31' });
  const first = result.concentration.suppliers.find((row) => row.supplier_id === s1);
  assert.equal(first.ordered_value, 50);
  assert.equal(first.purchase_order_count, 2);
  assert.equal(first.spend_share_percent, 50);
  assert.equal(result.concentration.supplier_concentration_index, 5000);
});

test('sorts monthly concentration chronologically and reports distinct suppliers per month', () => {
  const s1 = supplier('MONTH-A');
  const s2 = supplier('MONTH-B');
  const p = product('MONTH', 'Monthly');
  order(s1, p, '2026-12', 10);
  order(s1, p, '2026-04', 10);
  order(s2, p, '2026-12', 10);
  const result = getSupplierSpendConcentration({ from: '2026-04-01', to: '2026-12-31' });
  assert.deepEqual(result.monthly_concentration.map((row) => row.month), ['2026-04', '2026-12']);
  assert.equal(result.monthly_concentration[0].supplier_count, 1);
  assert.equal(result.monthly_concentration[1].supplier_count, 2);
});

test('does not count a supplier twice within a category concentration group', () => {
  const s = supplier('CATEGORY-REPEAT');
  const p1 = product('CATEGORY-1', 'Category-repeat');
  const p2 = product('CATEGORY-2', 'Category-repeat');
  order(s, p1, '2026-05', 10);
  order(s, p2, '2026-05', 15);
  const result = getSupplierSpendConcentration();
  const category = result.categories.find((row) => row.category === 'Category-repeat');
  assert.equal(category.supplier_count, 1);
  assert.equal(category.supplier_concentration_index, 10000);
  assert.equal(category.total_spend, 25);
});

test('separates ordered commitment from received value for partial receipts', () => {
  const s = supplier('PARTIAL');
  const p = product('PARTIAL', 'Partials');
  const po = Number(db.prepare(
    'INSERT INTO purchase_orders(po_number,supplier_id,status,order_date,expected_date,subtotal) VALUES(?,?,?,?,?,?)'
  ).run('EDGE-PARTIAL-' + (++sequence), s, 'PARTIALLY_RECEIVED', '2027-06-10', '2027-06-20', 120).lastInsertRowid);
  db.prepare(
    'INSERT INTO purchase_order_items(purchase_order_id,product_id,product_sku,product_name,quantity_ordered,quantity_received,unit_cost,line_total) VALUES(?,?,?,?,?,?,?,?)'
  ).run(po, p, 'EDGE-PARTIAL', 'Partial item', 12, 4, 10, 120);
  const result = getSupplierSpendConcentration({ from: '2027-06-01', to: '2027-06-30' });
  assert.equal(result.concentration.total_spend, 120);
  assert.equal(result.summary.received_value, 40);
  assert.equal(result.summary.fulfillment_percent, 33.3);
  assert.equal(result.concentration.suppliers[0].fulfillment_percent, 33.3);
});
