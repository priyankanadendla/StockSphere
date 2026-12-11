# Warehouse Stock Reconciliation

## Endpoint

GET /api/reports/stock-reconciliation

## Query parameters

- category: optional exact product category.
- product_id: optional positive product ID.
- warehouse_id: optional positive warehouse ID.
- limit: page size from 1 to 500; defaults to 100.
- offset: zero-based row offset; defaults to 0.

## Checks

1. Product master quantity versus available batch quantity.
2. Available batch quantity versus the warehouse stock projection.
3. Per-warehouse batch and projected stock totals for each returned product.

A product is MATCHED only when both aggregate comparisons reconcile. Signed deltas show which side is higher.

## Safety

This endpoint is read-only. It does not adjust product, batch, or warehouse balances. Investigate source transactions and the stock movement audit trail before correcting a discrepancy. Depleted batches remain in history but contribute zero available stock.

## Example

\`\`\`http
GET /api/reports/stock-reconciliation?category=Medicines&limit=100&offset=0
\`\`\`
