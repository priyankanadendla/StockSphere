const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-reservation-util-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/reservationUtilizationService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function addReservation(status, suffix, quantity, expiresAt = null) {
  const product = db.prepare('INSERT INTO products(sku,name,quantity,unit_price) VALUES(?,?,?,?)')
    .run('RSV-' + suffix + '-' + Date.now(), 'Reservation product ' + suffix, 20, 4);
  db.prepare('INSERT INTO stock_reservations(product_id,order_reference,quantity,status,expires_at) VALUES(?,?,?,?,?)')
    .run(Number(product.lastInsertRowid), 'ORDER-' + suffix, quantity, status, expiresAt);
  return Number(product.lastInsertRowid);
}

test('aggregates active reservations and free-to-promise stock', () => {
  const productId = addReservation('ACTIVE', 'A', 7);
  db.prepare('INSERT INTO stock_reservations(product_id,order_reference,quantity,status) VALUES(?,?,?,?)')
    .run(productId, 'ORDER-A2', 3, 'ACTIVE');
  addReservation('FULFILLED', 'B', 5);
  const result = service.getReservationUtilization({ product_id: productId });
  assert.equal(result.summary.active_reserved_units, 10);
  assert.equal(result.summary.active_reservations, 2);
  assert.equal(result.products[0].free_to_promise_quantity, 10);
  assert.equal(result.products[0].reserved_percent, 50);
  const releasedView = service.getReservationUtilization({ product_id: productId, status: 'FULFILLED' });
  assert.equal(releasedView.summary.active_reserved_units, 10);
  assert.equal(releasedView.products[0].free_to_promise_quantity, 10);
});

test('excludes expired active holds and reports lifecycle statuses', () => {
  const productId = addReservation('ACTIVE', 'EXPIRED-HOLD', 4, '2020-01-01 00:00:00');
  const result = service.getReservationUtilization({ product_id: productId });
  assert.equal(result.summary.active_reserved_units, 0);
  assert.equal(result.summary.expiring_within_24_hours, 0);
});

test('validates reservation filters and pagination', () => {
  assert.throws(() => service.getReservationUtilization({ status: 'UNKNOWN' }), ValidationError);
  assert.throws(() => service.getReservationUtilization({ from: 'bad-date' }), ValidationError);
  assert.throws(() => service.getReservationUtilization({ from: '2026-04-01', to: '2026-03-01' }), ValidationError);
  assert.throws(() => service.getReservationUtilization({ product_id: 999999 }), NotFoundError);
  assert.throws(() => service.getReservationUtilization({ limit: 0 }), ValidationError);
});
