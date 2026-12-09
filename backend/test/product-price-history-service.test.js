const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-price-history-${process.pid}-${Date.now()}.db`);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const productService = require('../src/services/productService');
const historyService = require('../src/services/productPriceHistoryService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

test('lists initial and updated product prices in newest-first order', () => {
  const product = productService.createProduct({
    sku: `PRICE-${Date.now()}-${Math.random()}`,
    name: 'Price history fixture',
    quantity: 0,
    unit_price: 12.5
  });
  productService.updateProduct(product.id, { unit_price: 15 });
  productService.updateProduct(product.id, { unit_price: 18.25 });

  const result = historyService.list(product.id);
  assert.equal(result.product.id, product.id);
  assert.equal(result.product.unit_price, 18.25);
  assert.equal(result.count, 3);
  assert.deepEqual(result.history.map(row => row.change_type), ['UPDATE', 'UPDATE', 'INITIAL']);
  assert.equal(result.history[0].old_price, 15);
  assert.equal(result.history[0].new_price, 18.25);
  assert.equal(result.history[2].old_price, null);
  assert.equal(result.history[2].new_price, 12.5);
});

test('validates product IDs and history limits and reports missing products', () => {
  assert.throws(() => historyService.list('bad'), ValidationError);
  assert.throws(() => historyService.list(1, 0), ValidationError);
  assert.throws(() => historyService.list(1, 101), ValidationError);
  assert.throws(() => historyService.list(999999), NotFoundError);
});