const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-replenishment-plan-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/leadTimeReplenishmentService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function addProduct(suffix, quantity) {
  return Number(db.prepare('INSERT INTO products(sku,name,quantity,unit_price) VALUES(?,?,?,?)')
    .run('PLAN-' + suffix + '-' + Date.now(), 'Plan product ' + suffix, quantity, 4).lastInsertRowid);
}
function addDemand(productId, days = 30) {
  const insert = db.prepare("INSERT INTO stock_movements(product_id,change_amount,reason,created_at) VALUES(?,?,?,datetime('now',?))");
  for (let day = 1; day <= days; day += 1) {
    const quantity = day % 2 === 0 ? -3 : -1;
    insert.run(productId, quantity, 'Sale', '-' + day + ' days');
  }
}
function addCompletedPurchase(productId, suffix, orderDate, receiptDate) {
  const supplier = db.prepare('INSERT INTO suppliers(name,company) VALUES(?,?)').run('Plan supplier ' + suffix, 'Plan Co');
  const po = db.prepare('INSERT INTO purchase_orders(po_number,supplier_id,status,order_date,subtotal) VALUES(?,?,?,?,?)')
    .run('PO-PLAN-' + suffix + '-' + Date.now(), Number(supplier.lastInsertRowid), 'RECEIVED', orderDate, 20);
  const item = db.prepare('INSERT INTO purchase_order_items(purchase_order_id,product_id,product_sku,product_name,quantity_ordered,quantity_received,unit_cost,line_total) VALUES(?,?,?,?,?,?,?,?)')
    .run(Number(po.lastInsertRowid), productId, 'PLAN-' + suffix, 'Plan product', 5, 5, 4, 20);
  const receipt = db.prepare('INSERT INTO goods_receipts(receipt_number,purchase_order_id,supplier_id,received_at) VALUES(?,?,?,?)')
    .run('GR-PLAN-' + suffix + '-' + Date.now(), Number(po.lastInsertRowid), Number(supplier.lastInsertRowid), receiptDate);
  db.prepare('INSERT INTO goods_receipt_items(goods_receipt_id,purchase_order_item_id,product_id,product_sku,product_name,batch_number,quantity_received,unit_cost) VALUES(?,?,?,?,?,?,?,?)')
    .run(Number(receipt.lastInsertRowid), Number(item.lastInsertRowid), productId, 'PLAN-' + suffix, 'Plan product', 'B-' + suffix, 5, 4);
}

test('combines actual demand, completed supplier lead times and open commitments', () => {
  const productId = addProduct('ACTIVE', 10);
  addDemand(productId, 30);
  addCompletedPurchase(productId, 'ONE', '2026-01-01', '2026-01-11 10:00:00');
  addCompletedPurchase(productId, 'TWO', '2026-02-01', '2026-02-11 10:00:00');
  addCompletedPurchase(productId, 'THREE', '2026-03-01', '2026-03-11 10:00:00');
  const result = service.getLeadTimeReplenishmentPlan({ product_id: productId, history_days: 30, review_days: 10 });
  assert.equal(result.plans[0].average_daily_demand, 2);
  assert.equal(result.plans[0].average_lead_time_days, 10);
  assert.equal(result.plans[0].lead_time_observations, 3);
  assert.ok(result.plans[0].safety_stock > 0);
  assert.equal(result.plans[0].confidence_note, 'BASED_ON_RECORDED_HISTORY');
});

test('does not invent a reorder recommendation without demand or lead-time history', () => {
  const productId = addProduct('NO-HISTORY', 8);
  const result = service.getLeadTimeReplenishmentPlan({ product_id: productId });
  assert.equal(result.plans[0].planning_status, 'NO_DEMAND_HISTORY');
  assert.equal(result.plans[0].recommended_order_quantity, null);
});

test('validates service level, history window and product ID', () => {
  assert.throws(() => service.getLeadTimeReplenishmentPlan({ service_level: 0.8 }), ValidationError);
  assert.throws(() => service.getLeadTimeReplenishmentPlan({ history_days: 0 }), ValidationError);
  assert.throws(() => service.getLeadTimeReplenishmentPlan({ product_id: 999999 }), NotFoundError);
});
