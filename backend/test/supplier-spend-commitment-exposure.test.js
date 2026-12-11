const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-supplier-commitment-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/supplierSpendConcentrationService');

let sequence = 0;
function createSupplier() {
  return Number(db.prepare('INSERT INTO suppliers(name,company) VALUES(?,?)')
    .run('Commitment supplier ' + (++sequence), 'Commitment test').lastInsertRowid);
}
function createProduct() {
  const suffix = ++sequence;
  return Number(db.prepare('INSERT INTO products(sku,name,quantity,unit_price,category) VALUES(?,?,?,?,?)')
    .run('COMMIT-' + suffix, 'Commitment product ' + suffix, 0, 5, 'Commitments').lastInsertRowid);
}
function createOrder(supplierId, productId, suffix, status, orderDate, ordered, received, unitCost) {
  const orderId = Number(db.prepare(
    'INSERT INTO purchase_orders(po_number,supplier_id,status,order_date,expected_date,subtotal) VALUES(?,?,?,?,?,?)'
  ).run('PO-COMMIT-' + suffix, supplierId, status, orderDate, orderDate, ordered * unitCost).lastInsertRowid);
  db.prepare(
    'INSERT INTO purchase_order_items(purchase_order_id,product_id,product_sku,product_name,quantity_ordered,quantity_received,unit_cost,line_total) VALUES(?,?,?,?,?,?,?,?)'
  ).run(orderId, productId, 'COMMIT-' + suffix, 'Commitment item ' + suffix,
    ordered, received, unitCost, ordered * unitCost);
  return orderId;
}

test('reports open and overdue commitment values separately from historical spend', () => {
  const supplierId = createSupplier();
  const productId = createProduct();
  createOrder(supplierId, productId, 'RECEIVED', 'RECEIVED', '2026-12-02', 10, 10, 10);
  createOrder(supplierId, productId, 'LATE', 'SENT', '2026-12-01', 10, 2, 5);
  createOrder(supplierId, productId, 'FUTURE', 'PARTIALLY_RECEIVED', '2026-12-30', 4, 1, 5);
  const result = service.getSupplierSpendConcentration({ from: '2026-12-01', to: '2026-12-31' });
  const supplier = result.concentration.suppliers[0];
  assert.equal(supplier.ordered_value, 170);
  assert.equal(supplier.open_commitment_units, 11);
  assert.equal(supplier.open_commitment_value, 55);
  assert.equal(supplier.overdue_commitment_units, 8);
  assert.equal(supplier.overdue_commitment_value, 40);
  assert.equal(supplier.overdue_purchase_order_count, 1);
});

test('status filters scope commitment metrics to the selected purchase orders', () => {
  const supplierId = createSupplier();
  const productId = createProduct();
  createOrder(supplierId, productId, 'STATUS-RECEIVED', 'RECEIVED', '2027-01-03', 5, 5, 8);
  createOrder(supplierId, productId, 'STATUS-OPEN', 'SENT', '2027-01-04', 5, 0, 8);
  const result = service.getSupplierSpendConcentration({
    from: '2027-01-01', to: '2027-01-31', status: 'RECEIVED'
  });
  const supplier = result.concentration.suppliers[0];
  assert.equal(supplier.ordered_value, 40);
  assert.equal(supplier.open_commitment_units, 0);
  assert.equal(supplier.open_commitment_value, 0);
  assert.equal(supplier.overdue_purchase_order_count, 0);
});

test('reports zero commitment exposure when supplier history contains only received orders', () => {
  const supplierId = createSupplier();
  const productId = createProduct();
  createOrder(supplierId, productId, 'CLOSED-ONLY', 'RECEIVED', '2026-12-05', 3, 3, 12);
  const result = service.getSupplierSpendConcentration({ supplier_id: supplierId });
  const supplier = result.concentration.suppliers[0];
  assert.equal(supplier.open_commitment_units, 0);
  assert.equal(supplier.open_commitment_value, 0);
  assert.equal(supplier.overdue_commitment_units, 0);
  assert.equal(supplier.overdue_commitment_value, 0);
  assert.equal(supplier.overdue_purchase_order_count, 0);
});

test('counts an overdue purchase order once when it contains multiple product lines', () => {
  const supplierId = createSupplier();
  const productA = createProduct();
  const productB = createProduct();
  const orderId = Number(db.prepare(
    'INSERT INTO purchase_orders(po_number,supplier_id,status,order_date,expected_date,subtotal) VALUES(?,?,?,?,?,?)'
  ).run('PO-COMMIT-MULTI-' + (++sequence), supplierId, 'SENT', '2025-02-01', '2025-02-01', 50).lastInsertRowid);
  for (const [productId, suffix, quantity, cost] of [[productA, 'A', 3, 10], [productB, 'B', 4, 5]]) {
    db.prepare(
      'INSERT INTO purchase_order_items(purchase_order_id,product_id,product_sku,product_name,quantity_ordered,quantity_received,unit_cost,line_total) VALUES(?,?,?,?,?,?,?,?)'
    ).run(orderId, productId, 'MULTI-' + suffix, 'Multi line ' + suffix, quantity, 0, cost, quantity * cost);
  }
  const result = service.getSupplierSpendConcentration({ from: '2025-02-01', to: '2027-02-28' });
  const supplier = result.concentration.suppliers[0];
  assert.equal(result.purchase_order_lines.length, 2);
  const expectedUnits = result.purchase_order_lines.reduce((sum, row) => sum + row.quantity_ordered - row.quantity_received, 0);
  const expectedValue = result.purchase_order_lines.reduce((sum, row) => sum + (row.quantity_ordered - row.quantity_received) * row.unit_cost, 0);
  assert.equal(supplier.overdue_commitment_units, expectedUnits);
  assert.equal(supplier.overdue_commitment_value, expectedValue);
  assert.equal(supplier.overdue_purchase_order_count, 1);
});
