const express = require('express');

const auth = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const healthController = require('../controllers/healthController');
const authController = require('../controllers/authController');

const authRoutes = require('./authRoutes');
const dashboardRoutes = require('./dashboardRoutes');
const productRoutes = require('./productRoutes');
const movementRoutes = require('./movementRoutes');
const supplierRoutes = require('./supplierRoutes');
const reportRoutes = require('./reportRoutes');

const router = express.Router();

// Public routes
router.get('/health', asyncHandler(healthController.getHealth));
router.use('/auth', authRoutes);

// Protected API routes
router.use(auth);
router.get('/me', asyncHandler(authController.getMe));
router.use('/dashboard', dashboardRoutes);
router.use('/products', productRoutes);
router.use('/movements', movementRoutes);
router.use('/suppliers', supplierRoutes);
router.use('/reports', reportRoutes);

module.exports = router;
