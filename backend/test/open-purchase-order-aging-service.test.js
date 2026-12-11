const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-open-po-aging-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/openPurchaseOrderAgingService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function addOpenOrder(suffix, status, expectedDate, ordered, received, cost) {
  const supplier = db.prepare('INSERT INTO suppliers(name,company) VALUES(?,?)').run('Aging supplier ' + suffix, 'Aging Co');
  const product = db.prepare('INSERT INTO products(sku,name,quantity,unit_price) VALUES(?,?,?,?)')
    .run('AGE-' + suffix + '-' + Date.now(), 'Aging product ' + suffix, 10, cost);
  const order = db.prepare('INSERT INTO purchase_orders(po_number,supplier_id,status,order_date,expected_date,subtotal) VALUES(?,?,?,?,?,?)')
    .run('PO-AGE-' + suffix + '-' + Date.now(), Number(supplier.lastInsertRowid), status, '2026-01-01', expectedDate, ordered * cost);
  db.prepare('INSERT INTO purchase_order_items(purchase_order_id,product_id,product_sku,product_name,quantity_ordered,quantity_received,unit_cost,line_total) VALUES(?,?,?,?,?,?,?,?)')
    .run(Number(order.lastInsertRowid), Number(product.lastInsertRowid), 'AGE-' + suffix, 'Aging product ' + suffix, ordered, received, cost, ordered * cost);
  return Number(supplier.lastInsertRowid);
}

test('summarizes outstanding purchase commitments and overdue exposure', () => {
  addOpenOrder('LATE', 'SENT', '2026-01-05', 10, 4, 5);
  addOpenOrder('PARTIAL', 'PARTIALLY_RECEIVED', '2027-01-05', 8, 3, 4);
  const result = service.getOpenPurchaseOrderAging();
  assert.equal(result.summary.open_purchase_orders, 2);
  assert.equal(result.summary.outstanding_units, 11);
  assert.equal(result.summary.outstanding_value, 50);
  assert.equal(result.summary.overdue_units, 6);
  assert.equal(result.summary.overdue_value, 30);
  assert.equal(result.suppliers.length, 2);
});

test('filters overdue lines and validates inputs', () => {
  const supplierId = addOpenOrder('FILTER', 'SENT', '2026-01-01', 5, 0, 3);
  const result = service.getOpenPurchaseOrderAging({ supplier_id: supplierId, overdue_only: true });
  assert.equal(result.purchase_order_lines.length, 1);
  assert.equal(result.purchase_order_lines[0].outstanding_value, 15);
  assert.throws(() => service.getOpenPurchaseOrderAging({ minimum_age_days: -1 }), ValidationError);
  assert.throws(() => service.getOpenPurchaseOrderAging({ supplier_id: 999999 }), NotFoundError);
  assert.throws(() => service.getOpenPurchaseOrderAging({ limit: 0 }), ValidationError);
});
