const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-low-alerts-${process.pid}-${Date.now()}.db`);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const productService = require('../src/services/productService');
const alertService = require('../src/services/lowStockAlertService');
const { ValidationError, ConflictError } = require('../src/utils/errors');

function makeProduct(quantity=5,reorder=5) {
  return productService.createProduct({sku:`ALERT-${Date.now()}-${Math.random()}`,name:'Alert test product',quantity,reorder_level:reorder,unit_price:10});
}

test('custom and reorder-level rules create one event per low-stock crossing',()=>{
  const product=makeProduct(8,5);
  const rule=alertService.createRule({product_id:product.id,threshold_quantity:6});
  assert.equal(rule.effective_threshold,6);
  assert.equal(alertService.evaluateLowStockAlerts().created,0);
  db.prepare('UPDATE products SET quantity=6 WHERE id=?').run(product.id);
  assert.equal(alertService.evaluateLowStockAlerts().created,1);
  assert.equal(alertService.evaluateLowStockAlerts().created,0);
  db.prepare('UPDATE products SET quantity=7 WHERE id=?').run(product.id);
  alertService.evaluateLowStockAlerts();
  db.prepare('UPDATE products SET quantity=4 WHERE id=?').run(product.id);
  assert.equal(alertService.evaluateLowStockAlerts().created,1);
  const data=alertService.listAlertData();
  assert.equal(data.events.length,2);
  assert.equal(data.unreadCount,2);
});

test('rules support default reorder thresholds, enable/disable, update and deletion',()=>{
  const product=makeProduct(3,4);
  const rule=alertService.createRule({product_id:product.id});
  assert.equal(rule.effective_threshold,4);
  assert.equal(alertService.listAlertData().events.filter(e=>e.product_id===product.id).length,1);
  const updated=alertService.updateRule(rule.id,{threshold_quantity:2,enabled:false});
  assert.equal(updated.enabled,0);
  db.prepare('UPDATE products SET quantity=0 WHERE id=?').run(product.id);
  assert.equal(alertService.evaluateLowStockAlerts().created,0);
  assert.deepEqual(alertService.deleteRule(rule.id),{deleted:true,id:rule.id});
  assert.equal(db.prepare('SELECT COUNT(*) n FROM low_stock_alert_events WHERE rule_id=?').get(rule.id).n,0);
});

test('duplicate rules, invalid thresholds and repeated acknowledgements are rejected',()=>{
  const product=makeProduct(10,5);
  const rule=alertService.createRule({product_id:product.id,threshold_quantity:5});
  assert.throws(()=>alertService.createRule({product_id:product.id}),ConflictError);
  assert.throws(()=>alertService.createRule({product_id:product.id+999}),/Product not found/);
  assert.throws(()=>alertService.updateRule(rule.id,{threshold_quantity:-1}),ValidationError);
  db.prepare('UPDATE products SET quantity=0 WHERE id=?').run(product.id);
  alertService.evaluateLowStockAlerts();
  const event=alertService.listAlertData().events[0];
  assert.equal(alertService.acknowledgeEvent(event.id).status,'ACKNOWLEDGED');
  assert.throws(()=>alertService.acknowledgeEvent(event.id),ConflictError);
});
