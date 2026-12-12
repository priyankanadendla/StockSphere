const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-supplier-service-${process.pid}-${Date.now()}.db`);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const supplierService = require('../src/services/supplierService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

test('creates suppliers with trimmed names and lists them alphabetically', () => {
  const suffix = `${Date.now()}-${Math.random()}`;
  const zulu = supplierService.createSupplier({ name: `  Zulu Supplier ${suffix}  `, email: 'zulu@example.test' });
  const alpha = supplierService.createSupplier({ name: `Alpha Supplier ${suffix}`, company: 'Alpha Trading' });

  assert.equal(zulu.name, `Zulu Supplier ${suffix}`);
  assert.equal(zulu.email, 'zulu@example.test');
  assert.equal(alpha.company, 'Alpha Trading');

  const listed = supplierService.listSuppliers();
  const zuluIndex = listed.findIndex(item => item.id === zulu.id);
  const alphaIndex = listed.findIndex(item => item.id === alpha.id);
  assert.ok(alphaIndex >= 0);
  assert.ok(zuluIndex >= 0);
  assert.ok(alphaIndex < zuluIndex);
});

test('rejects missing, non-string and blank supplier names', () => {
  for (const payload of [{}, { name: '' }, { name: '   ' }, { name: 123 }, { name: null }]) {
    assert.throws(() => supplierService.createSupplier(payload), ValidationError);
  }
});

test('updates only supplied supplier fields and preserves omitted values', () => {
  const supplier = supplierService.createSupplier({
    name: `Original Supplier ${Date.now()}-${Math.random()}`,
    email: 'original@example.test',
    phone: '111-222',
    company: 'Original Company'
  });

  const updated = supplierService.updateSupplier(supplier.id, {
    name: 'Updated Supplier',
    phone: '333-444'
  });

  assert.equal(updated.name, 'Updated Supplier');
  assert.equal(updated.email, 'original@example.test');
  assert.equal(updated.phone, '333-444');
  assert.equal(updated.company, 'Original Company');
});

test('reports missing suppliers for update and delete operations', () => {
  assert.throws(() => supplierService.updateSupplier(999999, { name: 'Missing' }), NotFoundError);
  assert.throws(() => supplierService.deleteSupplier(999999), NotFoundError);
});

test('deletes an existing supplier and removes it from subsequent listings', () => {
  const supplier = supplierService.createSupplier({ name: `Delete Supplier ${Date.now()}-${Math.random()}` });
  assert.ok(supplierService.listSuppliers().some(item => item.id === supplier.id));

  supplierService.deleteSupplier(supplier.id);

  assert.ok(!supplierService.listSuppliers().some(item => item.id === supplier.id));
  assert.throws(() => supplierService.deleteSupplier(supplier.id), NotFoundError);
});
