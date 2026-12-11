const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-supplier-lead-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/supplierLeadTimeService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function fixtureOrder(suffix, status, orderDate, expectedDate, receivedAt) {
  const supplier = db.prepare('INSERT INTO suppliers(name,company) VALUES(?,?)').run('Lead supplier ' + suffix, 'Lead test');
  const product = db.prepare('INSERT INTO products(sku,name,quantity,unit_price) VALUES(?,?,?,?)').run('LEAD-' + suffix + '-' + Date.now(), 'Lead product ' + suffix, 10, 5);
  const po = db.prepare('INSERT INTO purchase_orders(po_number,supplier_id,status,order_date,expected_date,subtotal) VALUES(?,?,?,?,?,?)')
    .run('PO-LEAD-' + suffix + '-' + Date.now(), Number(supplier.lastInsertRowid), status, orderDate, expectedDate, 50);
  const item = db.prepare('INSERT INTO purchase_order_items(purchase_order_id,product_id,product_sku,product_name,quantity_ordered,quantity_received,unit_cost,line_total) VALUES(?,?,?,?,?,?,?,?)')
    .run(Number(po.lastInsertRowid), Number(product.lastInsertRowid), 'LEAD-' + suffix, 'Lead product ' + suffix, 10, receivedAt ? 10 : 0, 5, 50);
  if (receivedAt) {
    const receipt = db.prepare('INSERT INTO goods_receipts(receipt_number,purchase_order_id,supplier_id,notes,received_at) VALUES(?,?,?,?,?)')
      .run('GR-LEAD-' + suffix + '-' + Date.now(), Number(po.lastInsertRowid), Number(supplier.lastInsertRowid), '', receivedAt);
    db.prepare('INSERT INTO goods_receipt_items(goods_receipt_id,purchase_order_item_id,product_id,product_sku,product_name,batch_number,quantity_received,unit_cost) VALUES(?,?,?,?,?,?,?,?)')
      .run(Number(receipt.lastInsertRowid), Number(item.lastInsertRowid), Number(product.lastInsertRowid), 'LEAD-' + suffix, 'Lead product ' + suffix, 'B-' + suffix, 10, 5);
  }
  return { supplierId: Number(supplier.lastInsertRowid) };
}

test('calculates lead time and expected-date variance from actual receipt records', () => {
  const fixture = fixtureOrder('ONE', 'RECEIVED', '2026-01-01', '2026-01-04', '2026-01-06 10:00:00');
  const result = service.getSupplierLeadTime({ supplier_id: fixture.supplierId });
  assert.equal(result.summary.total_orders, 1);
  assert.equal(result.purchase_orders[0].completion_lead_time_days, 5);
  assert.equal(result.purchase_orders[0].expected_date_variance_days, 2);
  assert.equal(result.suppliers[0].median_completion_lead_time_days, 5);
});

test('reports overdue open orders without fabricated receipt dates', () => {
  const fixture = fixtureOrder('OPEN', 'SENT', '2026-01-01', '2026-01-02', null);
  const result = service.getSupplierLeadTime({ supplier_id: fixture.supplierId });
  assert.equal(result.purchase_orders[0].completion_lead_time_days, null);
  assert.equal(result.purchase_orders[0].delivery_status, 'OVERDUE');
  assert.equal(result.summary.overdue_orders, 1);
});

test('validates dates, supplier IDs and pagination', () => {
  assert.throws(() => service.getSupplierLeadTime({ from: 'not-a-date' }), ValidationError);
  assert.throws(() => service.getSupplierLeadTime({ from: '2026-03-01', to: '2026-02-01' }), ValidationError);
  assert.throws(() => service.getSupplierLeadTime({ supplier_id: 0 }), ValidationError);
  assert.throws(() => service.getSupplierLeadTime({ supplier_id: 999999 }), NotFoundError);
  assert.throws(() => service.getSupplierLeadTime({ limit: 501 }), ValidationError);
  assert.throws(() => service.getSupplierLeadTime({ offset: -1 }), ValidationError);
});
