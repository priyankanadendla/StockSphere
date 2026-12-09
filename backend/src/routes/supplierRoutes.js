const express = require('express');
const supplierController = require('../controllers/supplierController');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.get('/', asyncHandler(supplierController.listSuppliers));
router.post('/', asyncHandler(supplierController.createSupplier));
router.put('/:id', asyncHandler(supplierController.updateSupplier));
router.delete('/:id', asyncHandler(supplierController.deleteSupplier));

module.exports = router;
