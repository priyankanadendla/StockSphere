const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-movement-service-${process.pid}-${Date.now()}.db`);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const productService = require('../src/services/productService');
const movementService = require('../src/services/movementService');

function makeProduct() {
  return productService.createProduct({
    sku: `MOV-${Date.now()}-${Math.random()}`,
    name: 'Movement service fixture',
    quantity: 5,
    reorder_level: 2,
    unit_price: 10
  });
}

test('lists stock movements with product details, movement types and aggregate totals', () => {
  const product = makeProduct();
  productService.adjustStock(product.id, { change_amount: -2, reason: 'Customer sale', note: 'Order 1001' });
  productService.adjustStock(product.id, { change_amount: 3, reason: 'Manual adjustment', note: 'Count correction' });

  const result = movementService.listMovements({ product_id: product.id, limit: 20 });

  assert.equal(result.pagination.total, 3);
  assert.equal(result.summary.total_movements, 3);
  assert.equal(result.summary.total_stock_in, 8);
  assert.equal(result.summary.total_stock_out, 2);
  assert.ok(result.movements.every(item => item.product_name === product.name && item.sku === product.sku));
  assert.deepEqual(
    result.movements.map(item => item.movement_type).sort(),
    ['ADJUSTMENT', 'IN', 'OUT'].sort()
  );
});

test('filters movements by direction, adjustment reason and text search', () => {
  const product = makeProduct();
  productService.adjustStock(product.id, { change_amount: -1, reason: 'Customer sale', note: 'Special order' });
  productService.adjustStock(product.id, { change_amount: 2, reason: 'Manual adjustment', note: 'Cycle count correction' });

  const inbound = movementService.listMovements({ product_id: product.id, type: 'IN' });
  const outbound = movementService.listMovements({ product_id: product.id, type: 'OUT' });
  const adjustments = movementService.listMovements({ product_id: product.id, type: 'ADJUSTMENT' });
  const searched = movementService.listMovements({ product_id: product.id, search: 'Special order' });

  assert.equal(inbound.pagination.total, 1);
  assert.equal(outbound.pagination.total, 1);
  assert.equal(adjustments.pagination.total, 1);
  assert.equal(searched.pagination.total, 1);
  assert.equal(searched.movements[0].note, 'Special order');
});

test('paginates movement history and returns stable summary values for the filtered set', () => {
  const product = makeProduct();
  productService.adjustStock(product.id, { change_amount: -1, reason: 'Sale one' });
  productService.adjustStock(product.id, { change_amount: -1, reason: 'Sale two' });

  const first = movementService.listMovements({ product_id: product.id, page: 1, limit: 2 });
  const second = movementService.listMovements({ product_id: product.id, page: 2, limit: 2 });

  assert.equal(first.pagination.total, 3);
  assert.equal(first.pagination.totalPages, 2);
  assert.equal(first.movements.length, 2);
  assert.equal(second.movements.length, 1);
  assert.equal(first.summary.total_stock_in, 5);
  assert.equal(first.summary.total_stock_out, 2);
});

test('rejects invalid movement filters and date values', () => {
  assert.throws(() => movementService.listMovements({ product_id: 'not-a-number' }), /Invalid product_id/);
  assert.throws(() => movementService.listMovements({ type: 'TRANSFER' }), /type must be IN, OUT, or ADJUSTMENT/);
  assert.throws(() => movementService.listMovements({ from: 'not-a-date' }), /Invalid from date/);
  assert.throws(() => movementService.listMovements({ to: 'not-a-date' }), /Invalid to date/);
});
