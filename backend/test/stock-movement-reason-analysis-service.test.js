const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-movement-reasons-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/stockMovementReasonAnalysisService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function addMovement(suffix, amount, reason) {
  const product = db.prepare('INSERT INTO products(sku,name,category,quantity,unit_price) VALUES(?,?,?,?,?)')
    .run('MOV-' + suffix + '-' + Date.now(), 'Movement product ' + suffix, 'Movement Test', 10, 2);
  db.prepare('INSERT INTO stock_movements(product_id,change_amount,reason,note) VALUES(?,?,?,?)')
    .run(Number(product.lastInsertRowid), amount, reason, 'Recorded movement fixture');
  return Number(product.lastInsertRowid);
}

test('aggregates movement reasons and signed stock changes', () => {
  const productId = addMovement('IN', 12, 'Goods receipt');
  db.prepare('INSERT INTO stock_movements(product_id,change_amount,reason) VALUES(?,?,?)')
    .run(productId, -5, 'Sale');
  addMovement('ADJ', -2, 'Damage adjustment');
  const result = service.getStockMovementReasonAnalysis({ category: 'Movement Test' });
  assert.equal(result.summary.movement_count, 3);
  assert.equal(result.summary.inbound_units, 12);
  assert.equal(result.summary.outbound_units, 7);
  assert.equal(result.summary.net_units, 5);
  assert.equal(result.summary.distinct_reasons, 3);
  assert.equal(result.by_reason.length, 3);
});

test('filters movement records and validates input', () => {
  const productId = addMovement('FILTER', -4, 'Cycle count');
  const result = service.getStockMovementReasonAnalysis({ product_id: productId, reason: 'Cycle count' });
  assert.equal(result.movements.length, 1);
  assert.equal(result.movements[0].change_amount, -4);
  assert.throws(() => service.getStockMovementReasonAnalysis({ from: 'bad' }), ValidationError);
  assert.throws(() => service.getStockMovementReasonAnalysis({ from: '2026-05-01', to: '2026-04-01' }), ValidationError);
  assert.throws(() => service.getStockMovementReasonAnalysis({ product_id: 999999 }), NotFoundError);
  assert.throws(() => service.getStockMovementReasonAnalysis({ limit: 0 }), ValidationError);
});
