const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-disposal-analysis-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/inventoryDisposalAnalysisService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function addDisposal(reason, suffix, quantity, cost) {
  const product = db.prepare('INSERT INTO products(sku,name,category,quantity,unit_price) VALUES(?,?,?,?,?)')
    .run('DSP-' + suffix + '-' + Date.now(), 'Disposal product ' + suffix, 'Disposal Test', 10, 9);
  const batch = db.prepare('INSERT INTO product_batches(product_id,batch_number,quantity_received,quantity_available,unit_cost) VALUES(?,?,?,?,?)')
    .run(Number(product.lastInsertRowid), 'DSP-B-' + suffix + '-' + Date.now(), 10, 10 - quantity, cost);
  db.prepare('INSERT INTO inventory_disposals(batch_id,quantity,reason,notes) VALUES(?,?,?,?)')
    .run(Number(batch.lastInsertRowid), quantity, reason, 'Recorded disposal fixture');
}

test('aggregates disposal units and recorded batch cost by reason and product', () => {
  addDisposal('EXPIRED', 'EX', 3, 2);
  addDisposal('DAMAGED', 'DM', 2, 5);
  const result = service.getInventoryDisposalAnalysis({ category: 'Disposal Test' });
  assert.equal(result.summary.disposal_records, 2);
  assert.equal(result.summary.disposed_units, 5);
  assert.equal(result.summary.disposal_cost, 16);
  assert.equal(result.summary.expired.units, 3);
  assert.equal(result.summary.damaged.cost, 10);
  assert.equal(result.by_reason.length, 2);
});

test('filters disposal ledger and validates filter values', () => {
  addDisposal('RECALLED', 'RC', 1, 7);
  const result = service.getInventoryDisposalAnalysis({ reason: 'RECALLED', limit: 1 });
  assert.equal(result.disposals.length, 1);
  assert.equal(result.disposals[0].disposal_cost, 7);
  assert.throws(() => service.getInventoryDisposalAnalysis({ reason: 'SALE' }), ValidationError);
  assert.throws(() => service.getInventoryDisposalAnalysis({ from: 'bad-date' }), ValidationError);
  assert.throws(() => service.getInventoryDisposalAnalysis({ product_id: 999999 }), NotFoundError);
  assert.throws(() => service.getInventoryDisposalAnalysis({ limit: 0 }), ValidationError);
});
