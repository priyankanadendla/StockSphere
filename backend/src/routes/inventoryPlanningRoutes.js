const express = require('express');
const controller = require('../controllers/inventoryPlanningController');
const asyncHandler = require('../utils/asyncHandler');
const router = express.Router();
router.get('/reorder-recommendations', asyncHandler(controller.listReorderRecommendations));
router.get('/valuation', asyncHandler(controller.getInventoryValuation));
module.exports = router;
