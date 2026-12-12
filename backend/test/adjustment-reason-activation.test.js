const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-adjustment-reason-${process.pid}-${Date.now()}.db`);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const service = require('../src/services/adjustmentReasonsService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

test('normalizes reason codes and toggles active state', () => {
  const suffix = Date.now().toString().slice(-8);
  const reason = service.create({ code: `test_${suffix}`, label: 'Cycle count variance', requires_note: true });
  assert.equal(reason.code, `TEST_${suffix}`);
  assert.equal(reason.requires_note, 1);
  assert.equal(service.setActive(reason.id, false).is_active, 0);
  assert.equal(service.setActive(reason.id, true).is_active, 1);
  assert.throws(() => service.setActive(reason.id, 'true'), ValidationError);
  assert.throws(() => service.setActive(999999, true), NotFoundError);
});

test('rejects malformed reason codes and oversized labels', () => {
  assert.throws(() => service.create({ code: 'x', label: 'Too short code' }), ValidationError);
  assert.throws(() => service.create({ code: 'VALID-CODE', label: 'x'.repeat(101) }), ValidationError);
});