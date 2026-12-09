# Multi-Warehouse Management

StockSphere now has a warehouse register and per-warehouse stock balances. Migration 010 creates a protected Main Warehouse, assigns existing batches to it, and backfills balances from the batch ledger.

## Stock consistency
Warehouse balances are derived from product_batches.quantity_available using SQLite triggers. Batch receipt, issue, disposal, and adjustment update the warehouse ledger. Product-level quantity remains the aggregate across warehouses.

## API
- GET /api/warehouses — active warehouses and totals.
- GET /api/warehouses?include_inactive=true — include inactive locations.
- POST /api/warehouses — create a location with unique name and code.
- PUT /api/warehouses/:id — update name/address.
- PATCH /api/warehouses/:id/active — activate/deactivate; Main Warehouse is protected and stock must be moved before deactivation.
- GET /api/warehouses/:id/stock — per-product balances.
