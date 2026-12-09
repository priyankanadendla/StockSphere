const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const { importProductsCsv } = require('../src/services/productCsvImportService');

test('CSV import preserves escaped quotes and embedded newlines in quoted fields', () => {
  const suffix = `${Date.now()}-${process.pid}`;
  const sku = `CSV-QUOTED-${suffix}`;
  const description = 'She said "hello", then\ncontinued on the next line';

  const csv = [
    'sku,name,description,quantity',
    `${sku},Quoted field,"She said ""hello"", then`,
    'continued on the next line",0'
  ].join('\n');

  const result = importProductsCsv(csv);
  assert.equal(result.importedCount, 1);
  assert.equal(result.skippedCount, 0);
  assert.equal(result.imported[0].sku, sku);

  const product = db.prepare('SELECT name, description, quantity FROM products WHERE sku=?').get(sku);
  assert.ok(product);
  assert.equal(product.description, description);
  assert.equal(product.quantity, 0);

  db.prepare('DELETE FROM products WHERE sku=?').run(sku);
});
