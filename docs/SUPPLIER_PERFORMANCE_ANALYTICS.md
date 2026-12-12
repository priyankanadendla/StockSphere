# Supplier Performance and Purchase Analytics

The supplier analytics endpoint combines purchase-order and goods-receipt records without modifying transactional data.

Metrics include order count, completed/cancelled orders, ordered value, actual received value, units ordered/received, fulfillment rate, on-time completed orders, late completed orders, and overdue open orders. On-time performance is calculated only for completed POs with an expected date and compares the latest receipt timestamp with that date.

## API

- `GET /api/supplier-analytics`
- Optional filters: `supplier_id`, `from=YYYY-MM-DD`, `to=YYYY-MM-DD` (purchase-order date range).

The response includes per-supplier rows, applied filters, and aggregate totals. Received value is calculated from goods receipt quantities multiplied by the unit-cost snapshot on each receipt line; ordered value uses the purchase-order subtotal.
