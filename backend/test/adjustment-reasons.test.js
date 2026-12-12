const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-adjustment-reasons-${process.pid}-${Date.now()}.db`);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const reasonsService = require('../src/services/adjustmentReasonsService');
const { ValidationError, NotFoundError, ConflictError } = require('../src/utils/errors');

let sequence = 0;
function uniqueCode() {
  sequence += 1;
  return `TEST_REASON_${process.pid}_${sequence}`;
}

test('creates normalized adjustment reasons and lists their persisted details', () => {
  const code = uniqueCode();
  const reason = reasonsService.create({
    code: `  ${code.toLowerCase()}  `,
    label: `  Cycle count variance ${sequence}  `,
    requires_note: true
  });

  assert.equal(reason.code, code);
  assert.equal(reason.label, `Cycle count variance ${sequence}`);
  assert.equal(reason.requires_note, 1);
  assert.equal(reason.is_active, 1);

  const listed = reasonsService.list().reasons;
  assert.ok(listed.some(item => item.id === reason.id && item.code === code));
});

test('rejects malformed adjustment reason fields and duplicate codes or labels', () => {
  assert.throws(() => reasonsService.create({ code: 'X', label: 'Too short' }), ValidationError);
  assert.throws(() => reasonsService.create({ code: 'INVALID CODE', label: 'Invalid code' }), ValidationError);
  assert.throws(() => reasonsService.create({ code: uniqueCode(), label: '' }), ValidationError);
  assert.throws(() => reasonsService.create({ code: uniqueCode(), label: 'x'.repeat(101) }), ValidationError);

  const code = uniqueCode();
  const label = `Unique reason label ${sequence}`;
  reasonsService.create({ code, label });
  assert.throws(() => reasonsService.create({ code, label: `Another label ${sequence}` }), ConflictError);
  assert.throws(() => reasonsService.create({ code: uniqueCode(), label }), ConflictError);
});

test('activates and deactivates reasons and validates status updates', () => {
  const reason = reasonsService.create({ code: uniqueCode(), label: `Toggle reason ${sequence}` });

  const inactive = reasonsService.setActive(reason.id, false);
  assert.equal(inactive.is_active, 0);

  const active = reasonsService.setActive(reason.id, true);
  assert.equal(active.is_active, 1);

  assert.throws(() => reasonsService.setActive(reason.id, 1), ValidationError);
  assert.throws(() => reasonsService.setActive(999999, false), NotFoundError);
  assert.equal(db.prepare('SELECT is_active FROM inventory_adjustment_reasons WHERE id=?').get(reason.id).is_active, 1);
});
