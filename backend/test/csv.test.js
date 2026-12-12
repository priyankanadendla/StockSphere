const { test } = require('node:test');
const assert = require('node:assert/strict');
const { escapeCsvCell, toCsv } = require('../src/utils/csv');

test('CSV cells are quoted and embedded quotes are escaped', () => {
  assert.equal(escapeCsvCell('Northwind, Inc.'), '"Northwind, Inc."');
  assert.equal(escapeCsvCell('A "quoted" value'), '"A ""quoted"" value"');
  assert.equal(escapeCsvCell(null), '');
  assert.equal(escapeCsvCell(42), '"42"');
});

test('CSV export protects spreadsheet formula prefixes', () => {
  assert.equal(escapeCsvCell('=1+1'), '"\'=1+1"');
  assert.equal(escapeCsvCell('  @SUM(A1:A2)'), '"\'  @SUM(A1:A2)"');
  assert.equal(escapeCsvCell('-10'), '"\'-10"');
});

test('CSV serializer writes a header and stable row order', () => {
  const csv = toCsv([
    { sku: 'A-1', name: 'Keyboard', quantity: 3 },
    { sku: 'B-2', name: 'Mouse', quantity: 7 }
  ], [
    { key: 'sku', label: 'SKU' },
    { key: 'name', label: 'Product Name' },
    { key: 'quantity', label: 'Quantity' }
  ]);

  assert.equal(csv, [
    '"SKU","Product Name","Quantity"',
    '"A-1","Keyboard","3"',
    '"B-2","Mouse","7"'
  ].join('\\r\\n'));
});

test('CSV serializer supports derived columns and rejects invalid inputs', () => {
  const csv = toCsv([{ quantity: 4, unit_price: 2.5 }], [
    { label: 'Stock Value', value: (row) => row.quantity * row.unit_price }
  ]);
  assert.equal(csv, '"Stock Value"\\r\\n"10"');
  assert.throws(() => toCsv({}, []), /must be arrays/);
});
