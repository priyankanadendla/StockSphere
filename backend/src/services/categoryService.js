const db = require('../db');
const { ValidationError, NotFoundError, ConflictError, mapDatabaseError } = require('../utils/errors');

function listCategories() {
  return db.prepare(`
    SELECT c.*,
      (SELECT COUNT(*) FROM products p WHERE p.category = c.name) AS product_count
    FROM categories c
    ORDER BY c.name COLLATE NOCASE
  `).all();
}

function createCategory(payload = {}) {
  const name = typeof payload.name === 'string' ? payload.name.trim() : '';
  const description = typeof payload.description === 'string' ? payload.description.trim() : '';
  if (!name) throw new ValidationError('Category name is required');
  if (name.length > 80) throw new ValidationError('Category name must be 80 characters or fewer');
  if (description.length > 300) throw new ValidationError('Description must be 300 characters or fewer');
  try {
    const result = db.prepare('INSERT INTO categories(name, description) VALUES (?, ?)').run(name, description);
    return db.prepare('SELECT * FROM categories WHERE id = ?').get(result.lastInsertRowid);
  } catch (error) {
    const mapped = mapDatabaseError(error, { unique: 'A category with this name already exists' });
    if (mapped) throw mapped;
    throw error;
  }
}

function updateCategory(rawId, payload = {}) {
  const id = Number(rawId);
  const current = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  if (!current) throw new NotFoundError('Category not found');
  const name = payload.name === undefined ? current.name : String(payload.name).trim();
  const description = payload.description === undefined ? current.description : String(payload.description).trim();
  if (!name) throw new ValidationError('Category name is required');
  if (name.length > 80 || description.length > 300) throw new ValidationError('Category fields exceed their maximum length');

  const run = db.transaction(() => {
    db.prepare('UPDATE categories SET name = ?, description = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(name, description, id);
    if (name !== current.name) {
      db.prepare('UPDATE products SET category = ?, updated_at = CURRENT_TIMESTAMP WHERE category = ?')
        .run(name, current.name);
    }
    return db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  });
  try {
    return run();
  } catch (error) {
    const mapped = mapDatabaseError(error, { unique: 'A category with this name already exists' });
    if (mapped) throw mapped;
    throw error;
  }
}

function deleteCategory(rawId) {
  const id = Number(rawId);
  const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(id);
  if (!category) throw new NotFoundError('Category not found');
  const used = db.prepare('SELECT COUNT(*) AS count FROM products WHERE category = ?').get(category.name).count;
  if (used > 0) throw new ConflictError('This category is assigned to products. Reassign those products before deleting it.');
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
}

module.exports = { listCategories, createCategory, updateCategory, deleteCategory };
