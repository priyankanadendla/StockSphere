# Cycle Count Accuracy Analytics

## Endpoint

GET /api/reports/cycle-count-accuracy

## Filters

- from and to: optional cycle-count creation dates.
- status: IN_PROGRESS, RECONCILED, or CANCELLED.
- limit and offset: paginate cycle-count sessions.

## Metrics

- Completion percentage: counted items divided by scheduled items.
- Accuracy percentage: counted observations with zero variance divided by all counted observations.
- Absolute unit variance: sum of the magnitude of physical-count differences.
- Net unit variance: signed sum of differences; positive indicates surplus and negative indicates shortage.
- Product variance value: absolute unit variance multiplied by current product unit price.

## Interpretation

Only recorded physical counts contribute to variance metrics. Uncounted rows are excluded from accuracy denominators. Product variance value uses today's product price as a proxy and is not a historical accounting valuation. The endpoint is read-only and does not reconcile or adjust stock.
