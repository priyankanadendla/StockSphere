const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-csv-import-${process.pid}-${Date.now()}.db`);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const { importProductsCsv } = require('../src/services/productCsvImportService');
const { ValidationError } = require('../src/utils/errors');

test('CSV import creates valid products, initial stock movements, and reports rejected rows', () => {
  const suffix = `${Date.now()}-${process.pid}`;
  const existingSku = `EXISTING-${suffix}`;
  db.prepare(`
    INSERT INTO products(sku,name,category,quantity,reorder_level,unit_price)
    VALUES(?, 'Existing product', 'General', 0, 5, 0)
  `).run(existingSku);

  const csv = [
    'sku,name,category,description,quantity,reorder_level,unit_price',
    `${existingSku},Duplicate product,General,,1,5,10`,
    `CSV-${suffix}-1,"Widget, Large",Hardware,"Quoted, description",12,3,19.5`,
    `CSV-${suffix}-2,Second widget,General,,0,5,4`,
    `CSV-${suffix}-1,Repeated SKU,General,,1,5,1`,
    ',Missing SKU,General,,0,5,0',
    `CSV-${suffix}-3,Invalid quantity,General,,1.5,5,2`
  ].join('\n');

  const result = importProductsCsv(csv);
  assert.equal(result.importedCount, 2);
  assert.equal(result.skippedCount, 4);
  assert.equal(result.imported[0].sku, `CSV-${suffix}-1`);
  assert.ok(result.skipped.some((row) => row.reason.includes('already exists')));
  assert.ok(result.skipped.some((row) => row.reason.includes('duplicate SKU in this file')));
  assert.ok(result.skipped.some((row) => row.reason.includes('required')));
  assert.ok(result.skipped.some((row) => row.reason.includes('whole number')));

  const product = db.prepare('SELECT * FROM products WHERE sku=?').get(`CSV-${suffix}-1`);
  assert.equal(product.name, 'Widget, Large');
  assert.equal(product.description, 'Quoted, description');
  assert.equal(product.quantity, 12);
  const movement = db.prepare('SELECT * FROM stock_movements WHERE product_id=?').get(product.id);
  assert.equal(movement.change_amount, 12);
  assert.equal(movement.reason, 'Initial stock');
  assert.equal(movement.note, 'Imported from CSV');

  db.prepare('DELETE FROM product_batches WHERE product_id IN (SELECT id FROM products WHERE sku IN (?, ?, ?))').run(
    existingSku, `CSV-${suffix}-1`, `CSV-${suffix}-2`
  );
  db.prepare('DELETE FROM products WHERE sku IN (?, ?, ?)').run(
    existingSku, `CSV-${suffix}-1`, `CSV-${suffix}-2`
  );
});

test('CSV import validates headers, quoted fields, file size, and row limits', () => {
  assert.throws(() => importProductsCsv('name,category\nWidget,Tools'), ValidationError);
  assert.throws(() => importProductsCsv('sku,name,sku\nA,Widget,A'), ValidationError);
  assert.throws(() => importProductsCsv('sku,name,unknown\nA,Widget,x'), ValidationError);
  assert.throws(() => importProductsCsv('sku,name\nA,"Unclosed'), ValidationError);
  assert.throws(() => importProductsCsv('sku,name\nA,Widget' + ' '.repeat(1024 * 1024)), ValidationError);
});

test('CSV import skips rows with missing supplier references without inserting them', () => {
  const suffix = `${Date.now()}-${process.pid}`;
  const result = importProductsCsv(
    `sku,name,supplier_id\nCSV-SUP-${suffix},Supplier missing,999999999`
  );
  assert.equal(result.importedCount, 0);
  assert.equal(result.skippedCount, 1);
  assert.match(result.skipped[0].reason, /Supplier does not exist/);
  assert.equal(db.prepare('SELECT COUNT(*) AS count FROM products WHERE sku=?').get(`CSV-SUP-${suffix}`).count, 0);
});
