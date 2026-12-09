const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-supplier-interactions-${process.pid}-${Date.now()}.db`);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const supplierService = require('../src/services/supplierService');
const interactionsService = require('../src/services/supplierInteractionsService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function setup() {
  const supplier = supplierService.createSupplier({ name: `Interaction supplier ${Date.now()}-${Math.random()}` });
  return supplier;
}

test('creates normalized supplier interactions and lists joined supplier details', () => {
  const supplier = setup();
  const interaction = interactionsService.create({
    supplier_id: supplier.id,
    interaction_type: 'email',
    subject: '  Quarterly pricing update  ',
    notes: 'Discussed revised rates',
    follow_up_at: '2027-01-15'
  }, null);

  assert.equal(interaction.supplier_id, supplier.id);
  assert.equal(interaction.interaction_type, 'EMAIL');
  assert.equal(interaction.subject, 'Quarterly pricing update');
  assert.equal(interaction.notes, 'Discussed revised rates');
  assert.equal(interaction.follow_up_at, '2027-01-15');

  const all = interactionsService.list().interactions;
  const listed = all.find(item => item.id === interaction.id);
  assert.equal(listed.supplier_name, supplier.name);
  assert.equal(interactionsService.list(supplier.id).interactions.length, 1);
  assert.equal(interactionsService.list(supplier.id + 100000).interactions.length, 0);
});

test('accepts each supported interaction type and records the creator', () => {
  const supplier = setup();
  for (const [index, type] of ['CALL', 'EMAIL', 'MEETING', 'ISSUE', 'FOLLOW_UP'].entries()) {
    const item = interactionsService.create({
      supplier_id: supplier.id,
      interaction_type: type,
      subject: `Interaction ${type} ${index}`
    }, null);
    assert.equal(item.interaction_type, type);
    assert.equal(item.notes, '');
    assert.equal(item.follow_up_at, null);
  }
  assert.equal(interactionsService.list(supplier.id).interactions.length, 5);
});

test('rejects invalid suppliers, interaction types, subjects and list filters', () => {
  const supplier = setup();
  const valid = {
    supplier_id: supplier.id,
    interaction_type: 'CALL',
    subject: 'Valid supplier call'
  };

  for (const payload of [
    {},
    { ...valid, supplier_id: 0 },
    { ...valid, supplier_id: 'invalid' },
    { ...valid, interaction_type: 'SMS' },
    { ...valid, interaction_type: '' },
    { ...valid, subject: '   ' },
    { ...valid, subject: 'x'.repeat(161) }
  ]) {
    assert.throws(() => interactionsService.create(payload), ValidationError);
  }

  assert.throws(() => interactionsService.create({ ...valid, supplier_id: 999999 }), NotFoundError);
  assert.throws(() => interactionsService.list('invalid'), ValidationError);
  assert.throws(() => interactionsService.list(0), ValidationError);
  assert.throws(() => interactionsService.list(-1), ValidationError);
});

test('limits notes to 2000 characters and preserves valid interaction data', () => {
  const supplier = setup();
  const item = interactionsService.create({
    supplier_id: supplier.id,
    interaction_type: 'ISSUE',
    subject: 'Damaged shipment follow-up',
    notes: 'n'.repeat(2100)
  });
  assert.equal(item.notes.length, 2000);
  assert.equal(item.notes, 'n'.repeat(2000));
});
