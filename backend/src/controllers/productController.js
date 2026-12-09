const productService = require('../services/productService');

function listProducts(req, res) {
  const products = productService.listProducts(req.query.q);
  res.json({ products });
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
