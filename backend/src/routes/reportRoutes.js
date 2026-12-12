const express = require('express');
const controller = require('../controllers/reportController');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.get('/inventory/summary', asyncHandler(controller.getInventorySummary));
router.get('/inventory/health', asyncHandler(controller.getStockHealth));
router.get('/procurement/plan', asyncHandler(controller.getPurchasePlan));
router.get('/procurement/plan.csv', asyncHandler(controller.exportPurchasePlan));
router.get('/inventory/abc', asyncHandler(controller.getAbcAnalysis));
router.get('/inventory/forecast', asyncHandler(controller.getDemandForecast));
router.get('/inventory/exceptions', asyncHandler(controller.getInventoryExceptions));
router.get('/inventory', asyncHandler(controller.getInventory));
router.get('/inventory/export.csv', asyncHandler(controller.exportInventory));
router.get('/reorder', asyncHandler(controller.getReorderReport));
router.get('/movements/trend', asyncHandler(controller.getMovementTrend));
router.get('/products/top-moving', asyncHandler(controller.getTopMovingProducts));

module.exports = router;
