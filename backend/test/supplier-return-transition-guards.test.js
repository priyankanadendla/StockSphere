const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-return-guards-${process.pid}-${Date.now()}.db`);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const suppliers = require('../src/services/supplierService');
const products = require('../src/services/productService');
const returns = require('../src/services/supplier-returnsService');
const { ValidationError, ConflictError } = require('../src/utils/errors');

test('enforces valid supplier return status transitions and terminal states', () => {
  const supplier = suppliers.createSupplier({ name: `Return supplier ${Date.now()}` });
  const product = products.createProduct({ sku: `RET-${Date.now()}`, name: 'Return item', quantity: 0, unit_price: 3, supplier_id: supplier.id });
  const item = returns.create({ supplier_id: supplier.id, product_id: product.id, quantity: 1, reason: 'Damaged packaging' });
  assert.throws(() => returns.setStatus(item.id, 'CLOSED'), ConflictError);
  const approved = returns.setStatus(item.id, 'APPROVED');
  assert.equal(approved.status, 'APPROVED');
  const shipped = returns.setStatus(item.id, 'SHIPPED');
  assert.equal(shipped.status, 'SHIPPED');
  assert.throws(() => returns.setStatus(item.id, 'REJECTED'), ConflictError);
  assert.equal(returns.setStatus(item.id, 'CLOSED').status, 'CLOSED');
  assert.throws(() => returns.setStatus(item.id, 'APPROVED'), ConflictError);
  assert.throws(() => returns.setStatus(item.id, 'UNKNOWN'), ValidationError);
});