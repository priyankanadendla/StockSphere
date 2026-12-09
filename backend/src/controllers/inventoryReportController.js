const service = require('../services/inventoryReportService');
const movementTrendsService = require('../services/inventoryMovementTrendsService');

function valuation(req, res) {
  res.json(service.getInventoryValuation(req.query));
}

function aging(req, res) {
  res.json(service.getStockAging(req.query));
}

function movementTrends(req, res) {
  res.json(movementTrendsService.getMovementTrends(req.query));
}

module.exports = { valuation, aging, movementTrends };
