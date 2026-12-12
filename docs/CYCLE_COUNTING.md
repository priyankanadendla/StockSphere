# Cycle Counting & Physical Stock Reconciliation

Cycle counts are protected by the normal authenticated API middleware.

## Workflow

1. Create a count sheet with a title. By default it snapshots every current product and its on-hand quantity; optionally pass `productIds` to count a selected subset.
2. Enter non-negative whole-number physical quantities for each product.
3. Save the counted quantities.
4. Reconcile only after every item has a physical count. Reconciliation adjusts each product from its *current* on-hand quantity to the recorded physical quantity and writes a stock movement for each non-zero adjustment.
5. A count can be cancelled while it is in progress. Reconciled and cancelled counts are immutable.

The expected quantity is the snapshot at count creation. The displayed variance is physical count minus snapshot quantity. If normal stock movements occur after the snapshot, reconciliation applies the delta from the current quantity, preventing those intervening movements from being overwritten.

## API

- `GET /api/cycle-counts` — list count sheets and progress totals.
- `POST /api/cycle-counts` — create a count sheet: `{ "title": "December count" }`; optional `productIds: [1,2]` selects specific products.
- `GET /api/cycle-counts/:id` — read snapshot, counted quantities and variances.
- `PUT /api/cycle-counts/:id/items` — save: `{ "items": [{ "productId": 1, "countedQuantity": 8 }] }`.
- `POST /api/cycle-counts/:id/reconcile` — reconcile a complete count.
- `POST /api/cycle-counts/:id/cancel` — cancel an in-progress count.

Migration `003_cycle_counts.sql` creates the count and count-item tables. Reconciliation movements use reason `Cycle count reconciliation` and include the count reference and snapshot/count values in the note.
