const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const service = require('../services/inventoryDisposalsService');
const router = express.Router();

router.get('/', asyncHandler((req, res) => res.json(service.list())));
router.post('/', asyncHandler((req, res) => res.status(201).json({ disposal: service.create(req.body || {}, req.user?.id || null) })));

module.exports = router;
