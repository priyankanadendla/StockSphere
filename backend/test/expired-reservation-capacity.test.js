const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-expired-reservation-capacity-${process.pid}-${Date.now()}.db`);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const products = require('../src/services/productService');
const reservations = require('../src/services/stock-reservationsService');

test('reservations with past expiry timestamps do not consume available stock', () => {
  const product = products.createProduct({
    sku: `RSV-EXPIRED-${Date.now()}`,
    name: 'Expired reservation capacity item',
    quantity: 10,
    unit_price: 2
  });

  const expired = reservations.create({
    product_id: product.id,
    order_reference: 'EXPIRED-ORDER',
    quantity: 8,
    expires_at: '2000-01-01 00:00:00'
  });

  assert.equal(expired.status, 'ACTIVE');

  const current = reservations.create({
    product_id: product.id,
    order_reference: 'CURRENT-ORDER',
    quantity: 10
  });

  assert.equal(current.quantity, 10);
  assert.equal(current.status, 'ACTIVE');
});
