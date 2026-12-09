const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-disposal-guards-${process.pid}-${Date.now()}.db`);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/services/inventoryDisposalsService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

test('rejects invalid disposal quantities, reasons, and missing batches', () => {
  assert.throws(() => service.create({ batch_id: 0, quantity: 1, reason: 'EXPIRED' }), ValidationError);
  assert.throws(() => service.create({ batch_id: 1, quantity: 0, reason: 'EXPIRED' }), ValidationError);
  assert.throws(() => service.create({ batch_id: 1, quantity: 1, reason: 'UNKNOWN' }), ValidationError);
  assert.throws(() => service.create({ batch_id: 999999, quantity: 1, reason: 'EXPIRED' }), NotFoundError);
});