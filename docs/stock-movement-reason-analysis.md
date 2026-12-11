# Stock Movement Reason Analysis

## Endpoint

GET /api/reports/stock-movement-reasons

## Filters

- from and to: optional movement creation dates.
- reason: exact stored reason string.
- product_id, supplier_id, category: optional filters.
- limit and offset: pagination.

## Metrics

The report provides signed net units, inbound and outbound units, movement counts by reason and product, and the ten largest absolute stock changes.

Reason values are grouped exactly as stored. The report does not infer that every negative movement is a sale or that every positive movement is a receipt. Review notes and source workflows when investigating unusual movements. This is a read-only audit report.
