const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-warehouse-service-${process.pid}-${Date.now()}.db`);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const warehouseService = require('../src/services/warehouseService');
const productService = require('../src/services/productService');
const { ValidationError, NotFoundError, ConflictError } = require('../src/utils/errors');

function createWarehouse(suffix = `${Date.now()}-${Math.random()}`) {
  return warehouseService.createWarehouse({
    name: `Warehouse ${suffix}`,
    code: `WH-${String(suffix).replace(/[^a-z0-9]/gi, '').slice(-10).toUpperCase()}`,
    address: 'Test address'
  });
}

test('creates warehouses with normalized fields and rejects invalid or duplicate values', () => {
  const suffix = `${Date.now()}-${Math.random()}`;
  const warehouse = warehouseService.createWarehouse({
    name: `  North Hub ${suffix}  `,
    code: ` north-${String(Date.now()).slice(-5)} `,
    address: '  12 Test Road  '
  });

  assert.equal(warehouse.name, `North Hub ${suffix}`);
  assert.match(warehouse.code, /^NORTH-/);
  assert.equal(warehouse.address, '12 Test Road');
  assert.throws(() => warehouseService.createWarehouse({ name: ' ', code: 'WH-INVALID' }), ValidationError);
  assert.throws(() => warehouseService.createWarehouse({ name: 'Invalid code', code: 'X' }), ValidationError);
  assert.throws(() => warehouseService.createWarehouse({ name: 'Invalid code', code: 'BAD CODE' }), ValidationError);
  assert.throws(() => warehouseService.createWarehouse({ name: 'x'.repeat(121), code: 'WH-LONG' }), ValidationError);
  assert.throws(() => warehouseService.createWarehouse({ name: 'Long address', code: 'WH-ADDR', address: 'x'.repeat(501) }), ValidationError);
  assert.throws(() => warehouseService.createWarehouse({ name: warehouse.name, code: 'WH-DUP' }), ConflictError);
  assert.throws(() => warehouseService.createWarehouse({ name: 'Different name', code: warehouse.code }), ConflictError);
});

test('updates warehouse name and address while preserving omitted fields', () => {
  const warehouse = createWarehouse();
  const updated = warehouseService.updateWarehouse(warehouse.id, { name: 'Renamed Hub', address: 'Updated address' });
  assert.equal(updated.name, 'Renamed Hub');
  assert.equal(updated.address, 'Updated address');
  assert.equal(updated.code, warehouse.code);
  assert.throws(() => warehouseService.updateWarehouse(warehouse.id, { name: ' ' }), ValidationError);
  assert.throws(() => warehouseService.updateWarehouse(999999, { name: 'Missing' }), NotFoundError);
});

test('lists inactive warehouses only when explicitly requested', () => {
  const warehouse = createWarehouse();
  warehouseService.setWarehouseActive(warehouse.id, false);
  const active = warehouseService.listWarehouses().warehouses;
  const all = warehouseService.listWarehouses({ include_inactive: 'true' }).warehouses;
  assert.ok(!active.some(item => item.id === warehouse.id));
  assert.ok(all.some(item => item.id === warehouse.id && item.is_active === 0));
});

test('protects the main warehouse and prevents deactivation while stock remains', () => {
  assert.throws(() => warehouseService.setWarehouseActive(1, false), ConflictError);
  const warehouse = createWarehouse();
  const product = productService.createProduct({
    sku: `WH-STOCK-${Date.now()}-${Math.random()}`,
    name: 'Warehouse stock fixture',
    quantity: 0,
    unit_price: 2
  });
  db.prepare('INSERT INTO warehouse_stock(warehouse_id, product_id, quantity) VALUES(?,?,?)')
    .run(warehouse.id, product.id, 4);

  assert.throws(() => warehouseService.setWarehouseActive(warehouse.id, false), ConflictError);
  db.prepare('DELETE FROM warehouse_stock WHERE warehouse_id=? AND product_id=?').run(warehouse.id, product.id);
  assert.equal(warehouseService.setWarehouseActive(warehouse.id, false).is_active, 0);
  assert.equal(warehouseService.setWarehouseActive(warehouse.id, true).is_active, 1);
  db.prepare('DELETE FROM warehouse_stock WHERE product_id=?').run(product.id);
  db.prepare('DELETE FROM products WHERE id=?').run(product.id);
});

test('validates warehouse IDs and active flags and reports missing warehouses', () => {
  for (const id of [0, -1, 'invalid', 1.5]) {
    assert.throws(() => warehouseService.getWarehouseOrThrow(id), ValidationError);
  }
  assert.throws(() => warehouseService.getWarehouseOrThrow(999999), NotFoundError);
  assert.throws(() => warehouseService.setWarehouseActive(1, 'false'), ValidationError);
  assert.throws(() => warehouseService.listWarehouseStock(999999), NotFoundError);
});

test('lists positive warehouse stock with product details and aggregate units', () => {
  const warehouse = createWarehouse();
  const productA = productService.createProduct({
    sku: `WH-A-${Date.now()}-${Math.random()}`,
    name: 'Alpha warehouse item',
    category: 'Hardware',
    quantity: 0,
    unit_price: 12
  });
  const productB = productService.createProduct({
    sku: `WH-B-${Date.now()}-${Math.random()}`,
    name: 'Beta warehouse item',
    quantity: 0,
    unit_price: 8
  });
  db.prepare('INSERT INTO warehouse_stock(warehouse_id, product_id, quantity) VALUES(?,?,?)')
    .run(warehouse.id, productA.id, 3);
  db.prepare('INSERT INTO warehouse_stock(warehouse_id, product_id, quantity) VALUES(?,?,?)')
    .run(warehouse.id, productB.id, 2);
  db.prepare('INSERT INTO warehouse_stock(warehouse_id, product_id, quantity) VALUES(?,?,?)')
    .run(warehouse.id, 999999, 0);

  const result = warehouseService.listWarehouseStock(warehouse.id);
  assert.equal(result.warehouse.id, warehouse.id);
  assert.equal(result.totalUnits, 5);
  assert.deepEqual(result.products.map(item => item.name), ['Alpha warehouse item', 'Beta warehouse item']);
  assert.equal(result.products[0].quantity, 3);

  db.prepare('DELETE FROM warehouse_stock WHERE warehouse_id=?').run(warehouse.id);
  db.prepare('DELETE FROM products WHERE id IN (?,?)').run(productA.id, productB.id);
});
