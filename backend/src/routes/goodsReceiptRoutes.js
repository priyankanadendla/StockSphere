const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/goodsReceiptController');
const router = express.Router();
router.get('/', asyncHandler(controller.list));
router.get('/:id', asyncHandler(controller.get));
router.post('/purchase-orders/:purchaseOrderId/receive', asyncHandler(controller.receive));
module.exports = router;
