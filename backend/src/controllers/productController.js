const productService = require('../services/productService');

function listProducts(req, res) {
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const pageSizeValue = req.query.pageSize ?? req.query.limit;
  const pageSize = pageSizeValue === undefined ? 10 : Number(pageSizeValue);
  const lowStockValue = req.query.low_stock;
  if (lowStockValue !== undefined && !['true', 'false'].includes(String(lowStockValue).toLowerCase())) {
    const { ValidationError } = require('../utils/errors');
    throw new ValidationError('low_stock must be true or false');
  }

  const result = productService.listProducts({
    q: req.query.q,
    page,
    pageSize,
    lowStockOnly: String(lowStockValue).toLowerCase() === 'true'
  });
  res.json(result);
}

function createProduct(req, res) {
  const product = productService.createProduct(req.body || {});
  res.status(201).json({ product });
}

function updateProduct(req, res) {
  const product = productService.updateProduct(req.params.id, req.body || {});
  res.json({ product });
}

function deleteProduct(req, res) {
  productService.deleteProduct(req.params.id);
  res.json({ message: 'Product deleted' });
}

function adjustStock(req, res) {
  const product = productService.adjustStock(req.params.id, req.body || {});
  res.json({ product });
}

module.exports = {
  listProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  adjustStock
};
