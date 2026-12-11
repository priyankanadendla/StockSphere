const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-po-cost-variance-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/purchaseCostVarianceService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function addSupplier() {
  return Number(db.prepare('INSERT INTO suppliers(name,company) VALUES(?,?)').run('Variance supplier', 'Variance Co').lastInsertRowid);
}
function addProduct() {
  return Number(db.prepare('INSERT INTO products(sku,name,quantity,unit_price) VALUES(?,?,?,?)')
    .run('VAR-' + Date.now(), 'Variance product', 10, 10).lastInsertRowid);
}
function addOrder(supplierId, productId, suffix, date, quantity, cost) {
  const order = db.prepare('INSERT INTO purchase_orders(po_number,supplier_id,status,order_date,subtotal) VALUES(?,?,?,?,?)')
    .run('PO-VAR-' + suffix + '-' + Date.now(), supplierId, 'RECEIVED', date, quantity * cost);
  db.prepare('INSERT INTO purchase_order_items(purchase_order_id,product_id,product_sku,product_name,quantity_ordered,quantity_received,unit_cost,line_total) VALUES(?,?,?,?,?,?,?,?)')
    .run(Number(order.lastInsertRowid), productId, 'VAR', 'Variance product', quantity, quantity, cost, quantity * cost);
}

test('compares purchase prices against prior quantity-weighted supplier cost', () => {
  const supplierId = addSupplier();
  const productId = addProduct();
  addOrder(supplierId, productId, 'ONE', '2026-01-01', 10, 10);
  addOrder(supplierId, productId, 'TWO', '2026-02-01', 10, 12);
  addOrder(supplierId, productId, 'THREE', '2026-03-01', 20, 9);
  const result = service.getPurchaseCostVariance({ supplier_id: supplierId });
  assert.equal(result.purchase_order_lines[0].comparison_status, 'NO_PRIOR_PRICE');
  assert.equal(result.purchase_order_lines[1].prior_weighted_average_unit_cost, 10);
  assert.equal(result.purchase_order_lines[1].variance_percent, 20);
  assert.equal(result.purchase_order_lines[1].extended_variance, 20);
  assert.equal(result.summary.price_increases, 1);
  assert.equal(result.summary.price_decreases, 1);
});

test('validates filters and pagination', () => {
  assert.throws(() => service.getPurchaseCostVariance({ from: 'bad' }), ValidationError);
  assert.throws(() => service.getPurchaseCostVariance({ from: '2026-04-01', to: '2026-03-01' }), ValidationError);
  assert.throws(() => service.getPurchaseCostVariance({ product_id: 999999 }), NotFoundError);
  assert.throws(() => service.getPurchaseCostVariance({ limit: 0 }), ValidationError);
});
