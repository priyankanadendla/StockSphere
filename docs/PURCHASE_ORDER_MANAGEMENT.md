# Purchase Order Management

StockSphere supports a supplier-linked purchasing workflow with draft purchase orders, immutable product line snapshots, calculated subtotals, submission and cancellation.

## Lifecycle

`DRAFT → SENT → PARTIALLY_RECEIVED → RECEIVED`

A draft can be edited or cancelled. Submitted orders cannot be edited; a sent order can only be cancelled before receiving. Detailed goods receipt and partial receiving are handled by the follow-up Goods Receipt feature.

## API

All endpoints require authentication.

- `GET /api/purchase-orders?status=DRAFT&supplier_id=1` — list and filter purchase orders.
- `POST /api/purchase-orders` — create a draft with `supplier_id`, optional `expected_date` and `notes`, and `items: [{ product_id, quantity_ordered, unit_cost }]`.
- `GET /api/purchase-orders/:id` — retrieve order and line snapshots.
- `PUT /api/purchase-orders/:id` — replace draft header fields and/or lines.
- `POST /api/purchase-orders/:id/submit` — submit a non-empty draft (status becomes `SENT`).
- `POST /api/purchase-orders/:id/cancel` — cancel before receiving.

Each line stores product SKU/name at order creation, ordered quantity, unit cost and calculated line total. The PO subtotal is recalculated transactionally. Purchase orders do not change on-hand inventory; stock is updated only by goods receipt.
