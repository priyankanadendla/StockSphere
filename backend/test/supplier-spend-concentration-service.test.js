const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-supplier-concentration-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/supplierSpendConcentrationService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

let fixtureSequence = 0;
function addSupplier(label) {
  const result = db.prepare('INSERT INTO suppliers(name,company) VALUES(?,?)')
    .run('Concentration supplier ' + label + ' ' + fixtureSequence, 'Concentration test');
  return Number(result.lastInsertRowid);
}
function addProduct(label, category) {
  const suffix = ++fixtureSequence;
  const result = db.prepare('INSERT INTO products(sku,name,quantity,unit_price,category) VALUES(?,?,?,?,?)')
    .run('CONC-' + label + '-' + suffix, 'Concentration product ' + label, 20, 10, category);
  return Number(result.lastInsertRowid);
}
function addOrder(label, supplierId, productId, orderDate, quantity, unitCost, status = 'RECEIVED', received = quantity) {
  const suffix = ++fixtureSequence;
  const order = db.prepare(
    'INSERT INTO purchase_orders(po_number,supplier_id,status,order_date,expected_date,subtotal) VALUES(?,?,?,?,?,?)'
  ).run('PO-CONC-' + label + '-' + suffix, supplierId, status, orderDate, orderDate, quantity * unitCost);
  db.prepare(
    'INSERT INTO purchase_order_items(purchase_order_id,product_id,product_sku,product_name,quantity_ordered,quantity_received,unit_cost,line_total) VALUES(?,?,?,?,?,?,?,?)'
  ).run(Number(order.lastInsertRowid), productId, 'CONC-' + label, 'Concentration product ' + label,
    quantity, received, unitCost, quantity * unitCost);
  return Number(order.lastInsertRowid);
}

test('calculates supplier spend shares and concentration index from recorded PO lines', () => {
  const supplierA = addSupplier('A');
  const supplierB = addSupplier('B');
  const product = addProduct('SHARED', 'Medicines');
  addOrder('A1', supplierA, product, '2026-01-10', 10, 10);
  addOrder('B1', supplierB, product, '2026-02-10', 10, 10);
  const result = service.getSupplierSpendConcentration({ from: '2026-01-01', to: '2026-02-28' });
  assert.equal(result.concentration.total_spend, 200);
  assert.equal(result.concentration.supplier_count, 2);
  assert.equal(result.concentration.top_supplier_share_percent, 50);
  assert.equal(result.concentration.top_three_supplier_share_percent, 100);
  assert.equal(result.concentration.supplier_concentration_index, 5000);
  assert.equal(result.concentration.concentration_band, 'HIGH');
  assert.equal(result.summary.purchase_orders, 2);
  assert.equal(result.products[0].sourcing_status, 'MULTI_SOURCE');
});

test('identifies category concentration and single-source product exposure', () => {
  const supplierA = addSupplier('CATEGORY-A');
  const supplierB = addSupplier('CATEGORY-B');
  const medicine = addProduct('CATEGORY-MED', 'Medicines');
  const equipment = addProduct('CATEGORY-EQUIP', 'Equipment');
  addOrder('CAT-A', supplierA, medicine, '2026-03-01', 10, 20);
  addOrder('CAT-B', supplierB, medicine, '2026-03-02', 10, 20);
  addOrder('CAT-E', supplierA, equipment, '2026-03-03', 2, 100);
  const result = service.getSupplierSpendConcentration({ from: '2026-03-01', to: '2026-03-31' });
  const medicines = result.categories.find((row) => row.category === 'Medicines');
  const equipmentRow = result.categories.find((row) => row.category === 'Equipment');
  assert.equal(medicines.supplier_count, 2);
  assert.equal(medicines.supplier_concentration_index, 5000);
  assert.equal(equipmentRow.supplier_count, 1);
  assert.equal(equipmentRow.supplier_concentration_index, 10000);
  assert.equal(result.summary.single_source_products, 1);
  assert.equal(result.summary.single_source_spend, 200);
});

test('excludes drafts and cancelled orders and supports date and status filters', () => {
  const supplier = addSupplier('FILTER');
  const product = addProduct('FILTER', 'Consumables');
  addOrder('OLD', supplier, product, '2025-12-01', 5, 10, 'RECEIVED');
  addOrder('IN-RANGE', supplier, product, '2026-06-01', 4, 10, 'SENT', 0);
  addOrder('DRAFT', supplier, product, '2026-06-02', 100, 10, 'DRAFT', 0);
  addOrder('CANCELLED', supplier, product, '2026-06-03', 100, 10, 'CANCELLED', 0);
  const result = service.getSupplierSpendConcentration({ from: '2026-01-01', to: '2026-12-31', status: 'SENT' });
  assert.equal(result.summary.purchase_orders, 1);
  assert.equal(result.summary.ordered_value, 40);
  assert.equal(result.summary.received_value, 0);
  assert.equal(result.filters.status, 'SENT');
});

test('validates date ranges, status, IDs and pagination', () => {
  assert.throws(() => service.getSupplierSpendConcentration({ from: '2026-02-30' }), ValidationError);
  assert.throws(() => service.getSupplierSpendConcentration({ from: '2026-04-01', to: '2026-03-01' }), ValidationError);
  assert.throws(() => service.getSupplierSpendConcentration({ status: 'DRAFT' }), ValidationError);
  assert.throws(() => service.getSupplierSpendConcentration({ supplier_id: 0 }), ValidationError);
  assert.throws(() => service.getSupplierSpendConcentration({ product_id: 999999 }), NotFoundError);
  assert.throws(() => service.getSupplierSpendConcentration({ limit: 501 }), ValidationError);
  assert.throws(() => service.getSupplierSpendConcentration({ offset: -1 }), ValidationError);
});

test('returns empty, well-defined metrics when no purchase history matches', () => {
  const result = service.getSupplierSpendConcentration({ from: '2099-01-01' });
  assert.equal(result.concentration.total_spend, 0);
  assert.equal(result.concentration.supplier_count, 0);
  assert.equal(result.concentration.supplier_concentration_index, 0);
  assert.equal(result.concentration.concentration_band, 'LOW');
  assert.equal(result.summary.purchase_orders, 0);
  assert.deepEqual(result.categories, []);
  assert.deepEqual(result.products, []);
  assert.deepEqual(result.monthly_spend, []);
});

test('reports concentration changes across months without mixing monthly supplier shares', () => {
  const supplierA = addSupplier('TREND-A');
  const supplierB = addSupplier('TREND-B');
  const product = addProduct('TREND', 'Diagnostics');
  addOrder('TREND-A1', supplierA, product, '2028-07-02', 10, 10);
  addOrder('TREND-A2', supplierA, product, '2028-08-02', 5, 10);
  addOrder('TREND-B2', supplierB, product, '2028-08-03', 5, 10);
  const result = service.getSupplierSpendConcentration({ from: '2028-07-01', to: '2028-08-31' });
  const july = result.monthly_concentration.find((row) => row.month === '2028-07');
  const august = result.monthly_concentration.find((row) => row.month === '2028-08');
  assert.equal(july.supplier_count, 1);
  assert.equal(july.supplier_concentration_index, 10000);
  assert.equal(august.supplier_count, 2);
  assert.equal(august.supplier_concentration_index, 5000);
  assert.equal(august.top_supplier_share_percent, 50);
  assert.ok([supplierA, supplierB].includes(august.leading_supplier.supplier_id));
});

test('calculates concentration from monetary spend rather than unit counts', () => {
  const supplierA = addSupplier('WEIGHT-A');
  const supplierB = addSupplier('WEIGHT-B');
  const productA = addProduct('WEIGHT-A', 'Devices');
  const productB = addProduct('WEIGHT-B', 'Devices');
  addOrder('WEIGHT-A', supplierA, productA, '2026-09-01', 1, 80);
  addOrder('WEIGHT-B', supplierB, productB, '2026-09-02', 20, 1);
  const result = service.getSupplierSpendConcentration({ from: '2026-09-01', to: '2026-09-30' });
  assert.equal(result.concentration.total_spend, 100);
  assert.equal(result.concentration.top_supplier_share_percent, 80);
  assert.equal(result.concentration.supplier_concentration_index, 6800);
  assert.equal(result.summary.ordered_units, 21);
});

test('supplier and product filters constrain the same underlying purchase history', () => {
  const supplierA = addSupplier('FILTER-A');
  const supplierB = addSupplier('FILTER-B');
  const productA = addProduct('FILTER-A', 'Lab');
  const productB = addProduct('FILTER-B', 'Lab');
  addOrder('FILTER-A', supplierA, productA, '2026-10-01', 2, 25);
  addOrder('FILTER-B', supplierB, productB, '2026-10-02', 3, 10);
  const supplierResult = service.getSupplierSpendConcentration({ supplier_id: supplierA, from: '2026-10-01', to: '2026-10-31' });
  assert.equal(supplierResult.summary.ordered_value, 50);
  assert.equal(supplierResult.concentration.supplier_count, 1);
  const productResult = service.getSupplierSpendConcentration({ product_id: productB, from: '2026-10-01', to: '2026-10-31' });
  assert.equal(productResult.summary.ordered_value, 30);
  assert.equal(productResult.products[0].product_id, productB);
});

test('paginates detail rows while retaining complete aggregate totals', () => {
  const supplier = addSupplier('PAGE');
  const product = addProduct('PAGE', 'Supplies');
  addOrder('PAGE-1', supplier, product, '2026-11-01', 1, 10);
  addOrder('PAGE-2', supplier, product, '2026-11-02', 2, 10);
  addOrder('PAGE-3', supplier, product, '2026-11-03', 3, 10);
  const firstPage = service.getSupplierSpendConcentration({ limit: 1, offset: 0, from: '2026-11-01', to: '2026-11-30' });
  const secondPage = service.getSupplierSpendConcentration({ limit: 1, offset: 1, from: '2026-11-01', to: '2026-11-30' });
  assert.equal(firstPage.purchase_order_lines.length, 1);
  assert.equal(secondPage.purchase_order_lines.length, 1);
  assert.equal(firstPage.pagination.total, 3);
  assert.equal(firstPage.summary.ordered_value, 60);
  assert.equal(secondPage.summary.ordered_value, 60);
});
