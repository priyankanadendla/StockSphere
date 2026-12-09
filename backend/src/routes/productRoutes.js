const express = require('express');
const productController = require('../controllers/productController');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.get('/', asyncHandler(productController.listProducts));
router.post('/', asyncHandler(productController.createProduct));
router.put('/:id', asyncHandler(productController.updateProduct));
router.delete('/:id', asyncHandler(productController.deleteProduct));
router.post('/:id/adjust', asyncHandler(productController.adjustStock));

module.exports = router;
