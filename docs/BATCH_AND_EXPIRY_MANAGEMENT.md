# Batch and Expiry Management

StockSphere tracks physical stock in product batches while keeping `products.quantity` as the aggregate quantity used by existing product, dashboard and reporting screens.

## Existing inventory

Migration `004_product_batches.sql` backfills each product with positive existing stock into a `LEGACY-<SKU>` batch. Its expiry date is deliberately unknown; the migration does not invent dates. Products with zero stock do not receive an empty legacy batch.

## Receiving and stock movement

- Receive a new lot with a product, unique batch number, positive quantity, expiry date, and optional manufacture date, supplier and unit cost.
- Receipt increases both batch available quantity and aggregate product quantity in one transaction, and records a `Batch receipt` stock movement.
- Issue stock from a selected non-expired batch. The batch and product totals decrease together and a `Batch issue` movement is written.
- Dispose available stock as `DAMAGED`, `RECALLED`, or `EXPIRED`. The `EXPIRED` reason is accepted only after the expiry date has passed. A corresponding negative stock movement is recorded.

Existing manual product quantity edits, stock adjustments, CSV initial stock, and cycle-count reconciliation also update batch balances. Decreases consume lots in expiry-date order (unknown-expiry legacy stock last), preserving the batch-to-product quantity total.

## Expiry status

- `EXPIRED`: expiry date is before today and quantity remains.
- `EXPIRING_SOON`: expiry date is within the selected window (30 days by default).
- `ACTIVE`: expiry is beyond the selected window.
- `UNKNOWN`: available quantity has no known expiry date.
- `DEPLETED`: no available quantity remains.

## API

- `GET /api/batches?status=EXPIRED` — list batches; optional `status` values: `ACTIVE`, `EXPIRING_SOON`, `EXPIRED`, `UNKNOWN`, `DEPLETED`; optional `product_id` and `expiringInDays` filters.
- `POST /api/batches` — receive a lot: `{ "product_id": 1, "batch_number": "LOT-001", "quantity": 20, "expiry_date": "2027-06-30", "manufacture_date": "2026-06-30", "unit_cost": 12.5, "supplier_id": 1 }`.
- `POST /api/batches/:id/issue` — issue: `{ "quantity": 4, "note": "Dispatch" }`.
- `POST /api/batches/:id/dispose` — dispose: `{ "quantity": 2, "reason": "DAMAGED", "note": "Packaging damage" }`.

All routes are behind the existing authentication middleware. Product deletion is restricted by the batch foreign key so lot history cannot silently disappear.
