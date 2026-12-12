const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-reservation-capacity-${process.pid}-${Date.now()}.db`);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const products = require('../src/services/productService');
const reservations = require('../src/services/stock-reservationsService');
const { ConflictError, ValidationError } = require('../src/utils/errors');

test('prevents over-reservation and makes released stock available again', () => {
  const product = products.createProduct({ sku: `RSV-CAP-${Date.now()}`, name: 'Reservation capacity item', quantity: 10, unit_price: 2 });
  const first = reservations.create({ product_id: product.id, order_reference: 'CAP-ORDER-1', quantity: 7 });
  assert.throws(() => reservations.create({ product_id: product.id, order_reference: 'CAP-ORDER-2', quantity: 4 }), ConflictError);
  reservations.updateStatus(first.id, 'RELEASED');
  const second = reservations.create({ product_id: product.id, order_reference: 'CAP-ORDER-3', quantity: 10 });
  assert.equal(second.quantity, 10);
  assert.throws(() => reservations.create({ product_id: product.id, order_reference: 'CAP-ORDER-4', quantity: 0 }), ValidationError);
});