# Purchase Cost Variance Analysis

## Endpoint

GET /api/reports/purchase-cost-variance

## Filters

- from and to: purchase order dates.
- product_id and supplier_id: optional filters.
- limit and offset: pagination.

## Calculation

Each purchase order line is compared with the quantity-weighted average unit cost of earlier lines for the same product and supplier in the selected period. The report returns prior baseline cost, per-unit variance, percentage variance, extended variance, and supplier summaries.

The first line in each product/supplier history has no prior baseline and is not counted as an increase or decrease. This comparison is a procurement trend indicator, not an invoice price variance or a confirmed savings calculation.
