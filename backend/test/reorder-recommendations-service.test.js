const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-reorder-service-${process.pid}-${Date.now()}.db`);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const productService = require('../src/services/productService');
const service = require('../src/services/reorder-recommendationsService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

test('generates reorder quantities for low-stock products and lists product details', () => {
  const product = productService.createProduct({ sku: `REORDER-${Date.now()}`, name: 'Reorder fixture', quantity: 2, reorder_level: 5, unit_price: 3 });
  const generated = service.generate();
  const item = generated.recommendations.find(row => row.product_id === product.id);
  assert.ok(item);
  assert.equal(item.suggested_quantity, 8);
  assert.equal(item.current_quantity, 2);
  const listed = service.list().recommendations.find(row => row.product_id === product.id);
  assert.equal(listed.product_name, product.name);
  assert.equal(listed.status, 'OPEN');
});

test('updates recommendation status and rejects invalid statuses or missing records', () => {
  const product = productService.createProduct({ sku: `REORDER-STATUS-${Date.now()}`, name: 'Reorder status fixture', quantity: 0, reorder_level: 4, unit_price: 1 });
  service.generate();
  const recommendation = service.list().recommendations.find(row => row.product_id === product.id);
  assert.ok(recommendation);
  assert.equal(service.setStatus(recommendation.id, 'ordered').status, 'ORDERED');
  assert.throws(() => service.setStatus(recommendation.id, 'UNKNOWN'), ValidationError);
  assert.throws(() => service.setStatus(999999, 'OPEN'), NotFoundError);
});