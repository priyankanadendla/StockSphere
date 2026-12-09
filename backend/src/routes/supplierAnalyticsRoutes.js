const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/supplierAnalyticsController');
const router = express.Router();
router.get('/', asyncHandler(controller.list));
module.exports = router;
