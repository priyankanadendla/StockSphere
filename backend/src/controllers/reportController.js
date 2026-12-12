const reportService = require('../services/reportService');

function getInventoryReport(req, res) {
  res.json(reportService.getInventoryReport());
}

function getReorderReport(req, res) {
  res.json(reportService.getReorderReport(req.query));
}

function getMovementTrend(req, res) {
  res.json(reportService.getMovementTrend(req.query));
}

module.exports = { getInventoryReport, getReorderReport, getMovementTrend };
