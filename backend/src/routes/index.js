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
const categoryRoutes = require('./categoryRoutes');
const cycleCountRoutes = require('./cycleCountRoutes');
const batchRoutes = require('./batchRoutes');
const purchaseOrderRoutes = require('./purchaseOrderRoutes');
const lowStockAlertRoutes = require('./lowStockAlertRoutes');
const supplierAnalyticsRoutes = require('./supplierAnalyticsRoutes');
const goodsReceiptRoutes = require('./goodsReceiptRoutes');
const barcodeRoutes = require('./barcodeRoutes');
const auditLogger = require('../middleware/auditLogger');
const auditLogRoutes = require('./auditLogRoutes');
const inventoryReportRoutes = require('./inventoryReportRoutes');
const warehouseRoutes = require('./warehouseRoutes');
const interWarehouseTransfersRoutes = require('./inter-warehouse-transfersRoutes');
const stockReservationsRoutes = require('./stock-reservationsRoutes');
const supplierReturnsRoutes = require('./supplier-returnsRoutes');
const reorderRecommendationsRoutes = require('./reorder-recommendationsRoutes');
const productArchiveRestoreRoutes = require('./product-archive-restoreRoutes');
const purchaseApprovalsRoutes = require('./purchase-approvalsRoutes');
const adjustmentReasonsRoutes = require('./adjustmentreasonsRoutes');

const inventoryDisposalsRoutes = require('./inventorydisposalsRoutes');

const supplierInteractionsRoutes = require('./supplierInteractionsRoutes');

const router = express.Router();

// Public routes
router.get('/health', asyncHandler(healthController.getHealth));
router.use('/auth', authRoutes);

// Protected API routes
router.use(auth);
router.use(auditLogger);
router.get('/me', asyncHandler(authController.getMe));
router.use('/dashboard', dashboardRoutes);
router.use('/products', productRoutes);
router.use('/movements', movementRoutes);
router.use('/suppliers', supplierRoutes);
router.use('/categories', categoryRoutes);
router.use('/cycle-counts', cycleCountRoutes);
router.use('/batches', batchRoutes);
router.use('/purchase-orders', purchaseOrderRoutes);
router.use('/goods-receipts', goodsReceiptRoutes);
router.use('/low-stock-alerts', lowStockAlertRoutes);
router.use('/supplier-analytics', supplierAnalyticsRoutes);
router.use('/barcodes', barcodeRoutes);
router.use('/audit-logs', auditLogRoutes);
router.use('/reports', inventoryReportRoutes);
router.use('/warehouses', warehouseRoutes);
router.use('/warehouse-transfers', interWarehouseTransfersRoutes);
router.use('/stock-reservations', stockReservationsRoutes);
router.use('/supplier-returns', supplierReturnsRoutes);
router.use('/reorder-recommendations', reorderRecommendationsRoutes);
router.use('/product-lifecycle', productArchiveRestoreRoutes);
router.use('/purchase-approvals', purchaseApprovalsRoutes);
router.use('/adjustment-reasons', adjustmentReasonsRoutes);

router.use('/inventory-disposals', inventoryDisposalsRoutes);

router.use('/supplier-interactions', supplierInteractionsRoutes);

module.exports = router;
