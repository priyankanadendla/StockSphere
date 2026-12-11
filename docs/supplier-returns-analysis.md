# Supplier Returns Analysis

## Endpoint

GET /api/reports/supplier-returns-analysis

## Filters

- from and to: optional return creation dates.
- status: REQUESTED, APPROVED, REJECTED, SHIPPED, or CLOSED.
- supplier_id and product_id: optional filters.
- limit and offset: pagination.

## Metrics

The report summarizes returned records, units, estimated current value, supplier totals, and reason totals by workflow status.

Estimated current value uses the product's current unit price. The supplier return schema does not store a negotiated credit value or a historical price snapshot, so the amount is not an accounts-payable credit. Return reason values are shown as recorded rather than normalized into guessed categories.
