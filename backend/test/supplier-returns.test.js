const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-supplier-returns-${process.pid}-${Date.now()}.db`);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const productService = require('../src/services/productService');
const supplierService = require('../src/services/supplierService');
const returnService = require('../src/services/supplier-returnsService');
const { ValidationError, ConflictError, NotFoundError } = require('../src/utils/errors');

function setup() {
  const suffix = `${Date.now()}-${Math.random()}`;
  const supplier = supplierService.createSupplier({ name: `Return Supplier ${suffix}` });
  const product = productService.createProduct({
    sku: `RETURN-${suffix}`,
    name: 'Supplier return test product',
    quantity: 20,
    unit_price: 15
  });
  return { supplier, product };
}

function createReturn({ supplier, product, ...overrides }) {
  return returnService.create({
    supplier_id: supplier.id,
    product_id: product.id,
    quantity: 2,
    reason: 'Damaged packaging',
    reference: `RET-TEST-${Date.now()}-${Math.random()}`,
    ...overrides
  });
}

test('creates supplier return requests and lists joined supplier and product details', () => {
  const { supplier, product } = setup();
  const item = createReturn({ supplier, product });

  assert.equal(item.supplier_id, supplier.id);
  assert.equal(item.product_id, product.id);
  assert.equal(item.quantity, 2);
  assert.equal(item.reason, 'Damaged packaging');
  assert.equal(item.status, 'REQUESTED');

  const listed = returnService.list().returns.find((row) => row.id === item.id);
  assert.equal(listed.supplier_name, supplier.name);
  assert.equal(listed.product_name, product.name);
  assert.equal(listed.sku, product.sku);
});

test('rejects missing fields, invalid identifiers, quantities and oversized reasons', () => {
  const { supplier, product } = setup();
  const valid = {
    supplier_id: supplier.id,
    product_id: product.id,
    quantity: 1,
    reason: 'Return requested'
  };

  for (const payload of [
    {},
    { ...valid, supplier_id: 0 },
    { ...valid, product_id: -1 },
    { ...valid, quantity: 0 },
    { ...valid, quantity: 1.5 },
    { ...valid, reason: '   ' },
    { ...valid, reason: 'x'.repeat(501) }
  ]) {
    assert.throws(() => returnService.create(payload), ValidationError);
  }
  assert.throws(() => returnService.create({ ...valid, supplier_id: 999999 }), ValidationError);
  assert.throws(() => returnService.create({ ...valid, product_id: 999999 }), ValidationError);
});

test('enforces unique return references', () => {
  const { supplier, product } = setup();
  const reference = `RET-DUP-${Date.now()}-${Math.random()}`;
  createReturn({ supplier, product, reference });
  assert.throws(
    () => createReturn({ supplier, product, reference }),
    ConflictError
  );
});

test('allows only valid return status transitions and keeps terminal states closed', () => {
  const { supplier, product } = setup();
  const item = createReturn({ supplier, product });

  assert.equal(returnService.setStatus(item.id, 'APPROVED').status, 'APPROVED');
  assert.equal(returnService.setStatus(item.id, 'SHIPPED').status, 'SHIPPED');
  assert.equal(returnService.setStatus(item.id, 'CLOSED').status, 'CLOSED');
  assert.throws(() => returnService.setStatus(item.id, 'APPROVED'), ConflictError);
  assert.throws(() => returnService.setStatus(item.id, 'CLOSED'), ConflictError);
});

test('supports rejection from requested or approved states and validates status input', () => {
  const { supplier, product } = setup();
  const requested = createReturn({ supplier, product });
  assert.equal(returnService.setStatus(requested.id, 'rejected').status, 'REJECTED');
  assert.throws(() => returnService.setStatus(requested.id, 'APPROVED'), ConflictError);

  const approved = createReturn({ supplier, product });
  returnService.setStatus(approved.id, 'APPROVED');
  assert.equal(returnService.setStatus(approved.id, 'REJECTED').status, 'REJECTED');
  assert.throws(() => returnService.setStatus(approved.id, 'SHIPPED'), ConflictError);
  assert.throws(() => returnService.setStatus(approved.id, 'UNKNOWN'), ValidationError);
  assert.throws(() => returnService.setStatus(approved.id, ''), ValidationError);
});

test('reports missing return records when changing status', () => {
  assert.throws(() => returnService.setStatus(999999, 'APPROVED'), NotFoundError);
});
