const movementService = require('../services/movementService');

function listMovements(req, res) {
  const movements = movementService.listMovements();
  res.json({ movements });
}

module.exports = {
  listMovements
};
