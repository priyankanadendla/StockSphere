const service = require('../services/inventoryReportService');
const movementTrendsService = require('../services/inventoryMovementTrendsService');
const demandForecastService = require('../services/inventoryDemandForecastService');
const abcAnalysisService = require('../services/inventoryAbcAnalysisService');
const inventoryTurnoverService = require('../services/inventoryTurnoverService');
const stockReconciliationService = require('../services/stockReconciliationService');
const supplierLeadTimeService = require('../services/supplierLeadTimeService');
const warehouseTransferPerformanceService = require('../services/warehouseTransferPerformanceService');
const batchExpiryExposureService = require('../services/batchExpiryExposureService');
const cycleCountAccuracyService = require('../services/cycleCountAccuracyService');
const reservationUtilizationService = require('../services/reservationUtilizationService');
const inventoryDisposalAnalysisService = require('../services/inventoryDisposalAnalysisService');
const productPriceTrendService = require('../services/productPriceTrendService');
const supplierReturnsAnalysisService = require('../services/supplierReturnsAnalysisService');
const demandPatternAnalysisService = require('../services/demandPatternAnalysisService');
const stockMovementReasonAnalysisService = require('../services/stockMovementReasonAnalysisService');
const purchaseOrderSpendAnalysisService = require('../services/purchaseOrderSpendAnalysisService');
const leadTimeReplenishmentService = require('../services/leadTimeReplenishmentService');
const inventoryCategoryPerformanceService = require('../services/inventoryCategoryPerformanceService');
const batchLifecycleAnalysisService = require('../services/batchLifecycleAnalysisService');
const historicalStockoutAnalysisService = require('../services/historicalStockoutAnalysisService');
const purchaseCostVarianceService = require('../services/purchaseCostVarianceService');
const demandForecastBacktestService = require('../services/demandForecastBacktestService');
const warehouseStockValuationService = require('../services/warehouseStockValuationService');
const openPurchaseOrderAgingService = require('../services/openPurchaseOrderAgingService');
const supplierSpendConcentrationService = require('../services/supplierSpendConcentrationService');

function valuation(req, res) {
  res.json(service.getInventoryValuation(req.query));
}

function aging(req, res) {
  res.json(service.getStockAging(req.query));
}

function movementTrends(req, res) {
  res.json(movementTrendsService.getMovementTrends(req.query));
}

function demandForecast(req, res) {
  res.json(demandForecastService.getDemandForecast(req.query));
}

function abcAnalysis(req, res) {
  res.json(abcAnalysisService.getAbcInventoryAnalysis(req.query));
}

function inventoryTurnover(req, res) {
  res.json(inventoryTurnoverService.getInventoryTurnover(req.query));
}

function stockReconciliation(req, res) {
  res.json(stockReconciliationService.getStockReconciliation(req.query));
}

function supplierLeadTimes(req, res) {
  res.json(supplierLeadTimeService.getSupplierLeadTime(req.query));
}

function warehouseTransferPerformance(req, res) {
  res.json(warehouseTransferPerformanceService.getWarehouseTransferPerformance(req.query));
}

function batchExpiryExposure(req, res) {
  res.json(batchExpiryExposureService.getBatchExpiryExposure(req.query));
}

function cycleCountAccuracy(req, res) {
  res.json(cycleCountAccuracyService.getCycleCountAccuracy(req.query));
}

function reservationUtilization(req, res) {
  res.json(reservationUtilizationService.getReservationUtilization(req.query));
}

function inventoryDisposalAnalysis(req, res) {
  res.json(inventoryDisposalAnalysisService.getInventoryDisposalAnalysis(req.query));
}

function productPriceTrends(req, res) {
  res.json(productPriceTrendService.getProductPriceTrend(req.query));
}

function supplierReturnsAnalysis(req, res) {
  res.json(supplierReturnsAnalysisService.getSupplierReturnsAnalysis(req.query));
}

function demandPatternAnalysis(req, res) {
  res.json(demandPatternAnalysisService.getDemandPatternAnalysis(req.query));
}

function stockMovementReasons(req, res) {
  res.json(stockMovementReasonAnalysisService.getStockMovementReasonAnalysis(req.query));
}

function purchaseOrderSpend(req, res) {
  res.json(purchaseOrderSpendAnalysisService.getPurchaseOrderSpendAnalysis(req.query));
}

function leadTimeReplenishmentPlan(req, res) {
  res.json(leadTimeReplenishmentService.getLeadTimeReplenishmentPlan(req.query));
}

function inventoryCategoryPerformance(req, res) {
  res.json(inventoryCategoryPerformanceService.getInventoryCategoryPerformance(req.query));
}

function batchLifecycleAnalysis(req, res) {
  res.json(batchLifecycleAnalysisService.getBatchLifecycleAnalysis(req.query));
}

function historicalStockoutAnalysis(req, res) {
  res.json(historicalStockoutAnalysisService.getHistoricalStockoutAnalysis(req.query));
}

function purchaseCostVariance(req, res) {
  res.json(purchaseCostVarianceService.getPurchaseCostVariance(req.query));
}

function demandForecastBacktest(req, res) {
  res.json(demandForecastBacktestService.getDemandForecastBacktest(req.query));
}

function warehouseStockValuation(req, res) {
  res.json(warehouseStockValuationService.getWarehouseStockValuation(req.query));
}

function openPurchaseOrderAging(req, res) {
  res.json(openPurchaseOrderAgingService.getOpenPurchaseOrderAging(req.query));
}

function supplierSpendConcentration(req, res) {
  res.json(supplierSpendConcentrationService.getSupplierSpendConcentration(req.query));
}

module.exports = { valuation, aging, movementTrends, demandForecast, abcAnalysis, inventoryTurnover, stockReconciliation, supplierLeadTimes, warehouseTransferPerformance, batchExpiryExposure, cycleCountAccuracy, reservationUtilization, inventoryDisposalAnalysis, productPriceTrends, supplierReturnsAnalysis, demandPatternAnalysis, stockMovementReasons, purchaseOrderSpend, leadTimeReplenishmentPlan, inventoryCategoryPerformance, batchLifecycleAnalysis, historicalStockoutAnalysis, purchaseCostVariance, demandForecastBacktest, warehouseStockValuation, openPurchaseOrderAging, supplierSpendConcentration };
