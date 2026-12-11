const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/inventoryReportController');

const router = express.Router();
router.get('/inventory-valuation', asyncHandler(controller.valuation));
router.get('/stock-aging', asyncHandler(controller.aging));
router.get('/movement-trends', asyncHandler(controller.movementTrends));
router.get('/demand-forecast', asyncHandler(controller.demandForecast));
router.get('/abc-analysis', asyncHandler(controller.abcAnalysis));
router.get('/inventory-turnover', asyncHandler(controller.inventoryTurnover));
router.get('/stock-reconciliation', asyncHandler(controller.stockReconciliation));
router.get('/supplier-lead-times', asyncHandler(controller.supplierLeadTimes));
router.get('/warehouse-transfer-performance', asyncHandler(controller.warehouseTransferPerformance));
router.get('/batch-expiry-exposure', asyncHandler(controller.batchExpiryExposure));
router.get('/cycle-count-accuracy', asyncHandler(controller.cycleCountAccuracy));
router.get('/reservation-utilization', asyncHandler(controller.reservationUtilization));
router.get('/inventory-disposal-analysis', asyncHandler(controller.inventoryDisposalAnalysis));
router.get('/product-price-trends', asyncHandler(controller.productPriceTrends));
router.get('/supplier-returns-analysis', asyncHandler(controller.supplierReturnsAnalysis));
router.get('/demand-pattern-analysis', asyncHandler(controller.demandPatternAnalysis));
router.get('/stock-movement-reasons', asyncHandler(controller.stockMovementReasons));
router.get('/purchase-order-spend', asyncHandler(controller.purchaseOrderSpend));
router.get('/lead-time-replenishment-plan', asyncHandler(controller.leadTimeReplenishmentPlan));
router.get('/inventory-category-performance', asyncHandler(controller.inventoryCategoryPerformance));
router.get('/batch-lifecycle-analysis', asyncHandler(controller.batchLifecycleAnalysis));
router.get('/historical-stockout-analysis', asyncHandler(controller.historicalStockoutAnalysis));

module.exports = router;
