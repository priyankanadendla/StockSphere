# Inventory Demand Pattern Analysis

## Endpoint

GET /api/reports/demand-pattern-analysis

## Filters

- history_days: 7 to 365 calendar days; defaults to 90.
- product_id, supplier_id, category: optional filters.

## Pattern classes

- NO_OUTBOUND_HISTORY: no recorded negative stock movement in the period.
- INTERMITTENT: outbound activity on 25% or fewer calendar days.
- STABLE: coefficient of variation at or below 0.5.
- VARIABLE: coefficient of variation above 0.5 and at or below 1.
- HIGHLY_VARIABLE: coefficient of variation above 1.

Coefficient of variation is population standard deviation divided by average daily outbound quantity. Zero-demand calendar days are included, which is important for identifying intermittent demand.

The source is the stock movement ledger, not a sales-order ledger. Negative movements may include non-sales adjustments, so review movement reasons before treating the profile as customer demand. No demand values are imputed for dates with no movement; those dates are explicitly treated as zero outbound movement.
