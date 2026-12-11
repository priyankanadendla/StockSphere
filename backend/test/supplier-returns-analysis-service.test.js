const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), 'stocksphere-supplier-returns-' + process.pid + '-' + Date.now() + '.db');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const service = require('../src/services/supplierReturnsAnalysisService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function addReturn(suffix, reason, status, quantity, price) {
  const supplier = db.prepare('INSERT INTO suppliers(name,company) VALUES(?,?)').run('Return supplier ' + suffix, 'Return Co');
  const product = db.prepare('INSERT INTO products(sku,name,category,quantity,unit_price,supplier_id) VALUES(?,?,?,?,?,?)')
    .run('RET-' + suffix + '-' + Date.now(), 'Return product ' + suffix, 'Returns Test', 10, price, Number(supplier.lastInsertRowid));
  db.prepare('INSERT INTO supplier_returns(supplier_id,product_id,quantity,reason,status,reference) VALUES(?,?,?,?,?,?)')
    .run(Number(supplier.lastInsertRowid), Number(product.lastInsertRowid), quantity, reason, status, 'RET-REF-' + suffix + '-' + Date.now());
  return { supplierId: Number(supplier.lastInsertRowid), productId: Number(product.lastInsertRowid) };
}

test('summarizes supplier returns by status, supplier and reason', () => {
  addReturn('A', 'DAMAGED PACKAGING', 'CLOSED', 3, 5);
  addReturn('B', 'QUALITY DEFECT', 'REQUESTED', 2, 8);
  const result = service.getSupplierReturnsAnalysis({ category: 'Returns Test' });
  assert.equal(result.summary.return_records, 2);
  assert.equal(result.summary.returned_units, 5);
  assert.equal(result.summary.estimated_current_value, 31);
  assert.equal(result.summary.closed, 1);
  assert.equal(result.summary.requested, 1);
  assert.equal(result.reasons.length, 2);
});

test('filters return records and validates inputs', () => {
  const fixture = addReturn('FILTER', 'WRONG ITEM', 'APPROVED', 1, 12);
  const result = service.getSupplierReturnsAnalysis({ supplier_id: fixture.supplierId, status: 'APPROVED' });
  assert.equal(result.returns.length, 1);
  assert.equal(result.returns[0].estimated_current_value, 12);
  assert.throws(() => service.getSupplierReturnsAnalysis({ status: 'IN_TRANSIT' }), ValidationError);
  assert.throws(() => service.getSupplierReturnsAnalysis({ from: 'bad' }), ValidationError);
  assert.throws(() => service.getSupplierReturnsAnalysis({ product_id: 999999 }), NotFoundError);
  assert.throws(() => service.getSupplierReturnsAnalysis({ limit: 0 }), ValidationError);
});
