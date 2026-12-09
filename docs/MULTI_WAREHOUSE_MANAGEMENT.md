# Multi-Warehouse Management

StockSphere supports a warehouse register and per-warehouse stock balances. The migration creates a protected **Main Warehouse**, assigns all existing batches to it, and backfills warehouse balances from the batch ledger.

## Stock consistency

Warehouse balances are derived from `product_batches.quantity_available` using SQLite triggers. Batch receipt, issue, disposal, goods receipt, manual adjustments and cycle-count reconciliation therefore update the warehouse stock ledger without duplicating business logic. Product-level quantity remains the aggregate across all warehouses.

Goods receipts and batch receipts can target an active warehouse. Existing clients that omit `warehouse_id` continue to use Main Warehouse.

## API

- `GET /api/warehouses` — active warehouses and stock totals.
- `GET /api/warehouses?include_inactive=true` — include inactive warehouses.
- `POST /api/warehouses` — create a warehouse with unique name/code.
- `PUT /api/warehouses/:id` — update name/address.
- `PATCH /api/warehouses/:id/active` — activate/deactivate; deactivation is blocked while stock remains and Main Warehouse cannot be deactivated.
- `GET /api/warehouses/:id/stock` — per-product warehouse balances.
