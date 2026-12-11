# Historical Stockout Analysis

## Endpoint

GET /api/reports/historical-stockout-analysis

## Parameters

- history_days: 7 to 365 days; defaults to 90.
- product_id: optional product filter.
- include_daily: set true to include the reconstructed daily stock timeline.

## Measures

The report reconstructs opening and daily closing stock from the current product quantity and signed stock movements. It reports stockout days, transitions into stockout, days at or below reorder level, lowest reconstructed quantity, and first/last stockout dates.

## Important limitation

The calculation assumes the stock movement ledger is complete. If the derived opening quantity is negative, the product is flagged for data-quality review. A missing movement history is returned as NO_MOVEMENT_HISTORY rather than treated as zero demand or zero stock. This is an operational reconstruction, not a substitute for physical inventory snapshots.
