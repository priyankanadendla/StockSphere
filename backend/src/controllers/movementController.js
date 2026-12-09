const movementService = require('../services/movementService');

function listMovements(req, res) {
  const result = movementService.listMovements(req.query);
  res.json(result);
}

module.exports = { listMovements };
