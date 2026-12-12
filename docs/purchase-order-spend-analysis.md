# Purchase Order Spend Analysis

## Endpoint

GET /api/reports/purchase-order-spend

## Filters

- from and to: purchase order date range.
- status: DRAFT, SENT, PARTIALLY_RECEIVED, RECEIVED, or CANCELLED.
- supplier_id and product_id: optional filters.
- limit and offset: pagination.

## Metrics

The report groups line-item spend by supplier, product, and order month. It separates ordered value, received value, received units, and open commitments.

Open commitment is outstanding ordered units multiplied by the purchase order unit cost, and is included only for SENT and PARTIALLY_RECEIVED orders. Drafts and cancelled orders are excluded from commitment totals.

This is purchase order analysis, not an invoice or payment ledger. Received value is based on purchase order unit cost and receipt quantity; it does not establish that an invoice was approved or paid.
