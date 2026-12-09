const express = require('express');
const movementController = require('../controllers/movementController');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.get('/', asyncHandler(movementController.listMovements));

module.exports = router;
