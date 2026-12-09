const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/cycleCountController');

const router = express.Router();
router.get('/', asyncHandler(controller.list));
router.post('/', asyncHandler(controller.create));
router.get('/:id', asyncHandler(controller.get));
router.put('/:id/items', asyncHandler(controller.record));
router.post('/:id/reconcile', asyncHandler(controller.reconcile));
router.post('/:id/cancel', asyncHandler(controller.cancel));
module.exports = router;
