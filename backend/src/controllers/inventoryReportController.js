const service = require('../services/inventoryReportService');
const movementTrendsService = require('../services/inventoryMovementTrendsService');
const demandForecastService = require('../services/inventoryDemandForecastService');
const abcAnalysisService = require('../services/inventoryAbcAnalysisService');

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

module.exports = { valuation, aging, movementTrends, demandForecast, abcAnalysis };
