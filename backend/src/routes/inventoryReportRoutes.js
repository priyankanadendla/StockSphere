const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/inventoryReportController');

const router = express.Router();
router.get('/inventory-valuation', asyncHandler(controller.valuation));
router.get('/stock-aging', asyncHandler(controller.aging));
router.get('/movement-trends', asyncHandler(controller.movementTrends));

module.exports = router;
