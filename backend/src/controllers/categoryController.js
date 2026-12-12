const categoryService = require('../services/categoryService');

function listCategories(req, res) {
  res.json({ categories: categoryService.listCategories() });
}
function createCategory(req, res) {
  res.status(201).json({ category: categoryService.createCategory(req.body || {}) });
}
function updateCategory(req, res) {
  res.json({ category: categoryService.updateCategory(req.params.id, req.body || {}) });
}
function deleteCategory(req, res) {
  categoryService.deleteCategory(req.params.id);
  res.json({ message: 'Category deleted' });
}

module.exports = { listCategories, createCategory, updateCategory, deleteCategory };
