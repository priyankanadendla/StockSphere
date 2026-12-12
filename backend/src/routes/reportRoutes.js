const express = require('express');
const reportController = require('../controllers/reportController');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.get('/inventory', asyncHandler(reportController.getInventoryReport));
router.get('/inventory.csv', asyncHandler(reportController.getInventoryCsv));
router.get('/reorder', asyncHandler(reportController.getReorderReport));
router.get('/movement-trend', asyncHandler(reportController.getMovementTrend));
router.get('/stock-forecast', asyncHandler(reportController.getStockForecast));

module.exports = router;
