const express = require('express');
const supplierController = require('../controllers/supplierController');
const asyncHandler = require('../utils/asyncHandler');
const { validateBody } = require('../middleware/validate');

const router = express.Router();

const supplierRules = {
  name: { type: 'string', max: 160 },
  email: { type: 'string', max: 254, email: true },
  phone: { type: 'string', max: 30 },
  company: { type: 'string', max: 160 }
};

router.get('/analytics', asyncHandler(supplierController.getSupplierAnalytics));
router.get('/', asyncHandler(supplierController.listSuppliers));
router.post('/', validateBody(supplierRules), asyncHandler(supplierController.createSupplier));
router.put('/:id', validateBody(supplierRules), asyncHandler(supplierController.updateSupplier));
router.delete('/:id', asyncHandler(supplierController.deleteSupplier));

module.exports = router;
