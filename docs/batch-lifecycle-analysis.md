# Batch Lifecycle Analysis

## Endpoint

GET /api/reports/batch-lifecycle-analysis

## Filters

- product_id, supplier_id, warehouse_id, category: optional filters.
- limit and offset: pagination.

## Lifecycle measures

The report calculates stock age from received_at, days until expiry, shelf-life elapsed percentage when manufacture and expiry dates are both recorded, remaining quantity percentage, and remaining cost value using batch unit cost.

Statuses are DEPLETED, EXPIRED, NEAR_EXPIRY (within 30 days), IN_DATE, and UNKNOWN_EXPIRY. Unknown dates are never replaced with estimates.

The shelf-life elapsed percentage can exceed 100 for expired stock. It describes elapsed calendar shelf life, not a quality or stability test. Follow product-specific storage and regulatory requirements before disposition.
