const express = require('express');
const controller = require('../controllers/reportController');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.get('/inventory/summary', asyncHandler(controller.getInventorySummary));
router.get('/inventory', asyncHandler(controller.getInventory));
router.get('/inventory/export.csv', asyncHandler(controller.exportInventory));
router.get('/reorder', asyncHandler(controller.getReorderReport));
router.get('/movements/trend', asyncHandler(controller.getMovementTrend));
router.get('/products/top-moving', asyncHandler(controller.getTopMovingProducts));

module.exports = router;
