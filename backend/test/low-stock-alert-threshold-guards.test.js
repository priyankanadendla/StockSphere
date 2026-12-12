const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-alert-guards-${process.pid}-${Date.now()}.db`);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const products = require('../src/services/productService');
const alerts = require('../src/services/lowStockAlertService');
const { ValidationError, ConflictError } = require('../src/utils/errors');

test('rejects invalid thresholds and non-boolean enabled values', () => {
  const product = products.createProduct({ sku: `ALERT-${Date.now()}`, name: 'Alert guard item', quantity: 2, reorder_level: 5, unit_price: 1 });
  assert.throws(() => alerts.createRule({ product_id: product.id, threshold_quantity: -1 }), ValidationError);
  assert.throws(() => alerts.createRule({ product_id: product.id, threshold_quantity: 1.5 }), ValidationError);
  assert.throws(() => alerts.createRule({ product_id: product.id, enabled: 'yes' }), ValidationError);
  const rule = alerts.createRule({ product_id: product.id, threshold_quantity: 3 });
  assert.throws(() => alerts.createRule({ product_id: product.id }), ConflictError);
  const updated = alerts.updateRule(rule.id, { threshold_quantity: null, enabled: false });
  assert.equal(updated.threshold_quantity, null);
  assert.equal(updated.enabled, 0);
});