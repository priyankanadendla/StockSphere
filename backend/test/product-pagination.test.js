const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stocksphere-products-'));
process.env.DB_PATH = path.join(tempDir, 'products.test.db');

const db = require('../src/db');
const productService = require('../src/services/productService');

function insertProduct(sku, name, category = 'General') {
  return db.prepare(
    'INSERT INTO products(sku, name, category, quantity, unit_price) VALUES (?, ?, ?, 1, 10)'
  ).run(sku, name, category).lastInsertRowid;
}

test('product listing returns a stable default page and pagination metadata', () => {
  try {
    insertProduct('SKU-1', 'Keyboard');
    insertProduct('SKU-2', 'Mouse');
    insertProduct('SKU-3', 'Monitor');

    const result = productService.listProducts({});
    assert.equal(result.products.length, 3);
    assert.deepEqual(result.products.map((item) => item.sku), ['SKU-3', 'SKU-2', 'SKU-1']);
    assert.deepEqual(result.pagination, {
      page: 1,
      limit: 20,
      total: 3,
      totalPages: 1
    });
  } finally {
    db.prepare('DELETE FROM products').run();
  }
});

test('product listing applies search before calculating page totals', () => {
  try {
    insertProduct('OFF-1', 'Office Chair', 'Furniture');
    insertProduct('OFF-2', 'Office Desk', 'Furniture');
    insertProduct('ELE-1', 'Desk Lamp', 'Electronics');

    const result = productService.listProducts({ q: 'office', page: 1, limit: 1 });
    assert.equal(result.products.length, 1);
    assert.equal(result.products[0].name, 'Office Desk');
    assert.deepEqual(result.pagination, {
      page: 1,
      limit: 1,
      total: 2,
      totalPages: 2
    });
  } finally {
    db.prepare('DELETE FROM products').run();
  }
});

test('product listing clamps oversized limits and normalizes invalid page values', () => {
  try {
    insertProduct('SKU-A', 'A');
    const result = productService.listProducts({ page: '-4', limit: '1000' });
    assert.equal(result.pagination.page, 1);
    assert.equal(result.pagination.limit, 100);
    assert.equal(result.pagination.total, 1);
  } finally {
    db.prepare('DELETE FROM products').run();
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
