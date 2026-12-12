const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-movement-export-${process.pid}-${Date.now()}.db`);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const productService = require('../src/services/productService');
const exportService = require('../src/services/movementExportService');

test('exports filtered movements with headers, UTF-8 BOM and escaped CSV values', () => {
  const product = productService.createProduct({
    sku: `EXPORT-${Date.now()}`,
    name: '=HYPERLINK("https://example.test","unsafe")',
    quantity: 0,
    unit_price: 4
  });
  productService.adjustStock(product.id, { change_amount: 2, reason: 'Stock received', note: 'supplier, "north"' });
  productService.adjustStock(product.id, { change_amount: -1, reason: 'Customer sale', note: 'packed' });

  const result = exportService.exportMovements({ product_id: product.id });
  assert.equal(result.count, 2);
  assert.ok(result.csv.startsWith('\uFEFF'));
  assert.ok(result.csv.includes('"Movement ID"'));
  assert.ok(result.csv.includes('"supplier, ""north"""'));
  assert.ok(result.csv.includes("'=HYPERLINK"));
  assert.equal(result.csv.split('\r\n').length, 3);
});

test('returns a header-only export when no movements match the filters', () => {
  const result = exportService.exportMovements({ product_id: 999999 });
  assert.equal(result.count, 0);
  assert.equal(result.csv.split('\r\n').length, 1);
  assert.ok(result.csv.includes('"Created At"'));
});