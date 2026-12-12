const express = require('express');
const productController = require('../controllers/productController');
const productImportController = require('../controllers/productImportController');
const productPriceHistoryService = require('../services/productPriceHistoryService');
const asyncHandler = require('../utils/asyncHandler');
const { validateBody } = require('../middleware/validate');

const router = express.Router();

const productRules = {
  sku: { type: 'string', max: 80 },
  name: { type: 'string', max: 160 },
  category: { type: 'string', max: 100 },
  description: { type: 'string', max: 2000 },
  quantity: { type: 'number', integer: true, min: 0 },
  reorder_level: { type: 'number', min: 0 },
  unit_price: { type: 'number', min: 0 },
  supplier_id: { type: 'number', integer: true, min: 1 }
};

router.get('/', asyncHandler(productController.listProducts));
router.get('/:id/price-history', asyncHandler((req, res) => {
  res.json(productPriceHistoryService.list(req.params.id, req.query.limit ?? 50));
}));
router.post('/import', asyncHandler(productImportController.importProducts));
router.post('/', validateBody(productRules), asyncHandler(productController.createProduct));
router.put('/:id', validateBody(productRules), asyncHandler(productController.updateProduct));
router.delete('/:id', asyncHandler(productController.deleteProduct));
router.post('/:id/adjust', validateBody({
  reason: { type: 'string', max: 120 },
  note: { type: 'string', max: 500 }
}), asyncHandler(productController.adjustStock));

module.exports = router;



