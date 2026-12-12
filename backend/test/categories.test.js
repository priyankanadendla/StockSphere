const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const categoryService = require('../src/services/categoryService');
const { ConflictError } = require('../src/utils/errors');

test('category CRUD preserves product references and blocks deleting an assigned category', () => {
  const suffix = String(Date.now()) + '-' + process.pid;
  const name = 'Test category ' + suffix;
  const renamed = 'Renamed category ' + suffix;
  let category;
  let productId;

  try {
    category = categoryService.createCategory({ name, description: 'Created by automated test' });
    assert.equal(category.name, name);
    assert.equal(category.description, 'Created by automated test');

    const duplicate = categoryService.createCategory.bind(null, { name: name.toLowerCase() });
    assert.throws(duplicate, /already exists/i);

    db.prepare(`
      INSERT INTO products(sku, name, category, quantity, reorder_level, unit_price)
      VALUES (?, ?, ?, 0, 5, 1)
    `).run('CAT-' + suffix, 'Category test product', name);
    productId = db.prepare('SELECT id FROM products WHERE sku = ?').get('CAT-' + suffix).id;

    assert.throws(() => categoryService.deleteCategory(category.id), ConflictError);

    const updated = categoryService.updateCategory(category.id, { name: renamed });
    assert.equal(updated.name, renamed);
    assert.equal(db.prepare('SELECT category FROM products WHERE id = ?').get(productId).category, renamed);

    db.prepare('DELETE FROM products WHERE id = ?').run(productId);
    productId = null;
    categoryService.deleteCategory(category.id);
    assert.equal(db.prepare('SELECT id FROM categories WHERE id = ?').get(category.id), undefined);
  } finally {
    if (productId) db.prepare('DELETE FROM products WHERE id = ?').run(productId);
    if (category) db.prepare('DELETE FROM categories WHERE id = ?').run(category.id);
  }
});

test('category service rejects blank and overlong names', () => {
  assert.throws(() => categoryService.createCategory({ name: '   ' }), /required/i);
  assert.throws(() => categoryService.createCategory({ name: 'x'.repeat(81) }), /80 characters/i);
});
