const express = require('express');
const movementController = require('../controllers/movementController');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.get('/export.csv', asyncHandler(movementController.exportMovements));
router.get('/', asyncHandler(movementController.listMovements));

module.exports = router;
