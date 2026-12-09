const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `ss-disposal-notes-${process.pid}-${Date.now()}.db`);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const products = require('../src/services/productService');
const batches = require('../src/services/batchService');
const disposals = require('../src/services/inventoryDisposalsService');

test('disposal notes are bounded and optional actor metadata is persisted', () => {
  const p = products.createProduct({
    sku: 'NOTE-' + Date.now(),
    name: 'Disposal note item',
    quantity: 0,
    unit_price: 1
  });
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 60);
  const batch = batches.receiveBatch({
    product_id: p.id,
    batch_number: 'NOTE-LOT',
    quantity: 4,
    expiry_date: date.toISOString().slice(0, 10)
  });
  const user = db.prepare(
    'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)'
  ).run('Disposal Tester', `disposal-${process.pid}-${Date.now()}@example.test`, 'test-hash');

  const result = disposals.create({
    batch_id: batch.id,
    quantity: 1,
    reason: 'OTHER',
    notes: 'n'.repeat(1200)
  }, Number(user.lastInsertRowid));

  assert.equal(result.notes.length, 1000);
  assert.equal(result.recorded_by, Number(user.lastInsertRowid));
  assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(p.id).quantity, 3);
});
