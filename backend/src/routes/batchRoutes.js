const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const controller = require('../controllers/batchController');

const router = express.Router();
router.get('/', asyncHandler(controller.list));
router.post('/', asyncHandler(controller.receive));
router.post('/:id/issue', asyncHandler(controller.issue));
router.post('/fefo-issue', asyncHandler(controller.issueFefo));
router.post('/:id/dispose', asyncHandler(controller.dispose));
module.exports = router;
