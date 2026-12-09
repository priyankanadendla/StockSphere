const express = require('express');
const authController = require('../controllers/authController');
const asyncHandler = require('../utils/asyncHandler');
const { rateLimit } = require('../middleware/security');
const { validateBody } = require('../middleware/validate');

const router = express.Router();

router.post('/login',
  rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }),
  validateBody({
    email: { type: 'string', max: 254, email: true },
    password: { type: 'string', max: 128 }
  }),
  asyncHandler(authController.login)
);

module.exports = router;
