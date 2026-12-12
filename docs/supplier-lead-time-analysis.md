# Supplier Purchase Order Lead-Time Analysis

## Endpoint

GET /api/reports/supplier-lead-times

## Filters

- from and to: optional order-date boundaries in YYYY-MM-DD format.
- supplier_id: optional existing supplier ID.
- limit: page size from 1 to 500; defaults to 100.
- offset: zero-based page offset.

## Metrics

- First receipt lead time: purchase order date to the first goods receipt.
- Completion lead time: purchase order date to the last goods receipt.
- Expected-date variance: final receipt date minus expected date; positive values are late.
- Average, median, and p90 supplier lead times: calculated only from completed orders with actual receipt timestamps.
- Open and overdue counts: derived from recorded order status and expected dates.

Partial receipts can produce a first receipt lead time earlier than final completion. Orders without receipts have null lead-time values; no estimated receipt dates are fabricated. This is operational analysis, not a contractual service-level determination.
