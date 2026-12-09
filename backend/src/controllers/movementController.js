const movementService = require('../services/movementService');
const movementExportService = require('../services/movementExportService');

function listMovements(req, res) {
  const result = movementService.listMovements(req.query);
  res.json(result);
}

function exportMovements(req, res) {
  const result = movementExportService.exportMovements(req.query);
  const date = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="stocksphere-movements-${date}.csv"`);
  res.setHeader('X-Export-Row-Count', String(result.count));
  res.status(200).send(result.csv);
}

module.exports = { listMovements, exportMovements };
