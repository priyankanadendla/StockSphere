const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-csv-optional-columns-${process.pid}-${Date.now()}.db`);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const { importProductsCsv } = require('../src/services/productCsvImportService');

test('CSV import applies defaults when optional trailing columns are omitted', () => {
  const suffix = `${Date.now()}-${process.pid}`;
  const shortRowSku = `CSV-OPTIONAL-${suffix}`;
  const blankTailSku = `CSV-BLANK-TAIL-${suffix}`;

  const result = importProductsCsv([
    'sku,name,category,description,quantity,reorder_level,unit_price',
    `${shortRowSku},Short row`,
    `${blankTailSku},Blank tail,General,,,,`
  ].join('\n'));

  assert.equal(result.importedCount, 2);
  assert.equal(result.skippedCount, 0);

  const shortRow = db.prepare('SELECT * FROM products WHERE sku=?').get(shortRowSku);
  const blankTail = db.prepare('SELECT * FROM products WHERE sku=?').get(blankTailSku);

  assert.ok(shortRow);
  assert.equal(shortRow.category, 'General');
  assert.equal(shortRow.description, '');
  assert.equal(shortRow.quantity, 0);
  assert.equal(shortRow.reorder_level, 5);
  assert.equal(shortRow.unit_price, 0);

  assert.ok(blankTail);
  assert.equal(blankTail.quantity, 0);
  assert.equal(blankTail.reorder_level, 5);
  assert.equal(blankTail.unit_price, 0);

  db.prepare('DELETE FROM products WHERE sku IN (?, ?)').run(shortRowSku, blankTailSku);
});
