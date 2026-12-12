const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-po-spend-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/purchaseOrderSpendAnalysisService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function addOrder(suffix, status, ordered, received, cost, date) {
  const supplier = db.prepare('INSERT INTO suppliers(name,company) VALUES(?,?)').run('Spend supplier ' + suffix, 'Spend Co');
  const product = db.prepare('INSERT INTO products(sku,name,quantity,unit_price) VALUES(?,?,?,?)')
    .run('SPEND-' + suffix + '-' + Date.now(), 'Spend product ' + suffix, 10, cost);
  const order = db.prepare('INSERT INTO purchase_orders(po_number,supplier_id,status,order_date,subtotal) VALUES(?,?,?,?,?)')
    .run('PO-SPEND-' + suffix + '-' + Date.now(), Number(supplier.lastInsertRowid), status, date, ordered * cost);
  db.prepare('INSERT INTO purchase_order_items(purchase_order_id,product_id,product_sku,product_name,quantity_ordered,quantity_received,unit_cost,line_total) VALUES(?,?,?,?,?,?,?,?)')
    .run(Number(order.lastInsertRowid), Number(product.lastInsertRowid), 'SPEND-' + suffix, 'Spend product ' + suffix, ordered, received, cost, ordered * cost);
  return { supplierId: Number(supplier.lastInsertRowid), productId: Number(product.lastInsertRowid) };
}

test('calculates ordered spend, received value and open commitment', () => {
  addOrder('OPEN', 'PARTIALLY_RECEIVED', 10, 4, 5, '2026-02-10');
  addOrder('DONE', 'RECEIVED', 6, 6, 7, '2026-03-10');
  const result = service.getPurchaseOrderSpendAnalysis();
  assert.equal(result.summary.units_ordered, 16);
  assert.equal(result.summary.units_received, 10);
  assert.equal(result.summary.ordered_value, 92);
  assert.equal(result.summary.received_value, 62);
  assert.equal(result.summary.open_commitment_value, 30);
  assert.equal(result.summary.open_commitment_units, 6);
  assert.equal(result.by_month.length, 2);
});

test('filters purchase spend and validates inputs', () => {
  const fixture = addOrder('FILTER', 'SENT', 3, 0, 9, '2026-04-10');
  const result = service.getPurchaseOrderSpendAnalysis({ supplier_id: fixture.supplierId, status: 'SENT' });
  assert.equal(result.purchase_order_lines.length, 1);
  assert.equal(result.summary.open_commitment_value, 27);
  assert.throws(() => service.getPurchaseOrderSpendAnalysis({ status: 'INVALID' }), ValidationError);
  assert.throws(() => service.getPurchaseOrderSpendAnalysis({ from: 'bad' }), ValidationError);
  assert.throws(() => service.getPurchaseOrderSpendAnalysis({ supplier_id: 999999 }), NotFoundError);
  assert.throws(() => service.getPurchaseOrderSpendAnalysis({ limit: 0 }), ValidationError);
});
