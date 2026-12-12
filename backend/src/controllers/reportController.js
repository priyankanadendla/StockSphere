const reportService = require('../services/reportService');
const intelligenceService = require('../services/inventoryIntelligenceService');
const stockHealthService = require('../services/stockHealthService');
const purchasePlanService = require('../services/purchasePlanService');

function getInventorySummary(req, res) {
  res.json({
    summary: reportService.inventorySummary(),
    categories: reportService.categoryBreakdown(),
    suppliers: reportService.supplierBreakdown()
  });
}

function getReorderReport(req, res) {
  res.json({ items: reportService.listReorderCandidates(req.query) });
}

function getMovementTrend(req, res) {
  res.json(reportService.movementTrend(req.query));
}

function getTopMovingProducts(req, res) {
  res.json(reportService.topMovingProducts(req.query));
}

function getInventory(req, res) {
  res.json(reportService.listInventory(req.query));
}

function getPurchasePlan(req, res) {
  res.json(purchasePlanService.getSupplierPurchasePlan(req.query));
}

function exportPurchasePlan(req, res) {
  const plan = purchasePlanService.getSupplierPurchasePlan(req.query);
  const today = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename=\"stocksphere-purchase-plan-' + today + '.csv\"');
  res.send('\\uFEFF' + purchasePlanService.purchasePlanToCsv(plan));
}

function getStockHealth(req, res) {
  res.json(stockHealthService.getStockHealth(req.query));
}

function getAbcAnalysis(req, res) {
  res.json(intelligenceService.getAbcAnalysis());
}

function getDemandForecast(req, res) {
  res.json(intelligenceService.getDemandForecast(req.query));
}

function getInventoryExceptions(req, res) {
  res.json(intelligenceService.getInventoryExceptions());
}

function exportInventory(req, res) {
  const csv = reportService.toCsv(reportService.inventoryCsvRows(req.query));
  const today = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="stocksphere-inventory-' + today + '.csv"');
  res.send('\uFEFF' + csv);
}

module.exports = {
  getInventorySummary,
  getReorderReport,
  getMovementTrend,
  getTopMovingProducts,
  getInventory,
  exportInventory,
  getAbcAnalysis,
  getDemandForecast,
  getInventoryExceptions,
  getStockHealth,
  getPurchasePlan,
  exportPurchasePlan
};
