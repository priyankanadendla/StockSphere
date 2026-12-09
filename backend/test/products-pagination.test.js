const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-pagination-${process.pid}-${Date.now()}.db`);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const productService = require('../src/services/productService');
const { ValidationError } = require('../src/utils/errors');

test('product listing returns stable pages and accurate totals', () => {
  const suffix = String(Date.now()) + '-' + process.pid;
  const ids = [];

  try {
    for (let index = 1; index <= 5; index += 1) {
      const result = db.prepare(`
        INSERT INTO products(sku, name, category, quantity, reorder_level, unit_price)
        VALUES (?, ?, 'Pagination Test', ?, 3, 10)
      `).run(`PAGE-${suffix}-${index}`, `Pagination Product ${suffix} ${index}`, index === 1 ? 1 : 10);
      ids.push(Number(result.lastInsertRowid));
    }

    const first = productService.listProducts({ q: suffix, page: 1, pageSize: 2 });
    const second = productService.listProducts({ q: suffix, page: 2, pageSize: 2 });
    const last = productService.listProducts({ q: suffix, page: 3, pageSize: 2 });

    assert.equal(first.pagination.totalItems, 5);
    assert.equal(first.pagination.totalPages, 3);
    assert.equal(first.pagination.hasPreviousPage, false);
    assert.equal(first.pagination.hasNextPage, true);
    assert.equal(first.products.length, 2);
    assert.equal(second.products.length, 2);
    assert.equal(second.pagination.hasPreviousPage, true);
    assert.equal(second.pagination.hasNextPage, true);
    assert.equal(last.products.length, 1);
    assert.equal(last.pagination.hasNextPage, false);

    const returnedIds = [...first.products, ...second.products, ...last.products].map((product) => product.id);
    assert.deepEqual(returnedIds, [...ids].reverse());
  } finally {
    if (ids.length) {
      const placeholders = ids.map(() => '?').join(',');
      db.prepare(`DELETE FROM products WHERE id IN (${placeholders})`).run(...ids);
    }
  }
});

test('product pagination supports low-stock filtering and search together', () => {
  const suffix = String(Date.now()) + '-' + process.pid;
  const ids = [];
  try {
    const low = db.prepare(`
      INSERT INTO products(sku, name, category, quantity, reorder_level, unit_price)
      VALUES (?, ?, 'Pagination Filter', 1, 5, 10)
    `).run(`LOW-${suffix}`, `Low Pagination ${suffix}`);
    ids.push(Number(low.lastInsertRowid));

    const healthy = db.prepare(`
      INSERT INTO products(sku, name, category, quantity, reorder_level, unit_price)
      VALUES (?, ?, 'Pagination Filter', 20, 5, 10)
    `).run(`HIGH-${suffix}`, `Healthy Pagination ${suffix}`);
    ids.push(Number(healthy.lastInsertRowid));

    const result = productService.listProducts({
      q: suffix,
      page: 1,
      pageSize: 10,
      lowStockOnly: true
    });
    assert.equal(result.pagination.totalItems, 1);
    assert.equal(result.products.length, 1);
    assert.equal(result.products[0].id, ids[0]);
  } finally {
    if (ids.length) db.prepare('DELETE FROM products WHERE id IN (?, ?)').run(...ids);
  }
});

test('product listing rejects invalid page and page size values', () => {
  assert.throws(() => productService.listProducts({ page: 0 }), ValidationError);
  assert.throws(() => productService.listProducts({ page: 1.5 }), ValidationError);
  assert.throws(() => productService.listProducts({ pageSize: 0 }), ValidationError);
  assert.throws(() => productService.listProducts({ pageSize: 101 }), ValidationError);
});
