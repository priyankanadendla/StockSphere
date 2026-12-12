const service = require('../services/inventoryPlanningService');
function listReorderRecommendations(req, res) { res.json(service.listReorderRecommendations(req.query)); }
function getInventoryValuation(req, res) { res.json(service.getInventoryValuation(req.query)); }
module.exports = { listReorderRecommendations, getInventoryValuation };
