const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), \`stocksphere-abc-analysis-\${process.pid}-\${Date.now()}.db\`);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const productService = require('../src/services/productService');
const service = require('../src/services/inventoryAbcAnalysisService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

function createProduct(suffix, unitPrice) {
  return productService.createProduct({
    sku: \`ABC-\${suffix}-\${Date.now()}\`,
    name: \`ABC fixture \${suffix}\`,
    category: 'ABC Test',
    quantity: 100,
    unit_price: unitPrice
  });
}

function addOutbound(productId, units, daysAgo = 2) {
  db.prepare(\`
    INSERT INTO stock_movements (product_id, change_amount, reason, note, created_at)
    VALUES (?, ?, 'Sale', 'ABC analysis fixture', datetime('now', ?))
  \`).run(productId, -units, \`-\${daysAgo} days\`);
}

test('classifies products using real outbound quantity and current unit price', () => {
  const highValue = createProduct('HIGH', 100);
  const mediumValue = createProduct('MEDIUM', 10);
  const lowValue = createProduct('LOW', 1);
  const noHistory = createProduct('NO-HISTORY', 5);
  addOutbound(highValue.id, 80);
  addOutbound(mediumValue.id, 100);
  addOutbound(lowValue.id, 100);

  const result = service.getAbcInventoryAnalysis({ lookback_days: 30, category: 'ABC Test' });
  const byId = new Map(result.products.map((product) => [product.product_id, product]));

  assert.equal(byId.get(highValue.id).consumption_value, 8000);
  assert.equal(byId.get(highValue.id).abc_class, 'A');
  assert.equal(byId.get(mediumValue.id).consumption_value, 1000);
  assert.equal(byId.get(mediumValue.id).abc_class, 'B');
  assert.equal(byId.get(lowValue.id).abc_class, 'C');
  assert.equal(byId.get(noHistory.id).abc_class, 'UNCLASSIFIED');
  assert.equal(result.summary.total_products, 4);
  assert.equal(result.summary.unclassified.products, 1);
});

test('supports supplier filtering and configurable cumulative thresholds', () => {
  const supplier = db.prepare('INSERT INTO suppliers(name, company) VALUES (?, ?)').run('ABC Supplier', 'ABC Co');
  const product = productService.createProduct({
    sku: \`ABC-SUP-\${Date.now()}\`,
    name: 'Supplier ABC fixture',
    quantity: 8,
    unit_price: 12,
    supplier_id: Number(supplier.lastInsertRowid)
  });
  addOutbound(product.id, 2);

  const result = service.getAbcInventoryAnalysis({
    supplier_id: Number(supplier.lastInsertRowid),
    a_threshold: 75,
    b_threshold: 90
  });
  assert.equal(result.products.length, 1);
  assert.equal(result.products[0].abc_class, 'A');
  assert.equal(result.filters.a_threshold, 75);
  assert.equal(result.filters.b_threshold, 90);
});

test('rejects invalid windows, thresholds, and unknown suppliers', () => {
  assert.throws(() => service.getAbcInventoryAnalysis({ lookback_days: 0 }), ValidationError);
  assert.throws(() => service.getAbcInventoryAnalysis({ lookback_days: 731 }), ValidationError);
  assert.throws(() => service.getAbcInventoryAnalysis({ a_threshold: 95, b_threshold: 80 }), ValidationError);
  assert.throws(() => service.getAbcInventoryAnalysis({ a_threshold: 0 }), ValidationError);
  assert.throws(() => service.getAbcInventoryAnalysis({ supplier_id: 'bad' }), ValidationError);
  assert.throws(() => service.getAbcInventoryAnalysis({ supplier_id: 999999 }), NotFoundError);
});
