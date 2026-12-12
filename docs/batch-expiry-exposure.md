# Batch Expiry Exposure Report

## Endpoint

GET /api/reports/batch-expiry-exposure

## Filters

- horizon_days: report horizon from 1 to 365 days; defaults to 90.
- category, product_id, supplier_id, warehouse_id: optional exact filters.
- limit and offset: pagination controls.

## Exposure bands

- EXPIRED: expiry date is before the current date.
- NEXT_7_DAYS: expiry occurs within 7 days.
- NEXT_30_DAYS: expiry occurs after 7 and within 30 days.
- NEXT_HORIZON: expiry occurs after 30 days and within the configured horizon.
- LATER: expiry is beyond the configured horizon.
- UNKNOWN: no expiry date is recorded.

## Valuation

Cost exposure equals available batch units multiplied by the recorded batch unit cost. Retail value exposure uses the current product unit price and is not a realized loss estimate. Unknown expiry is not treated as known expiry. The report does not dispose, reserve, or change stock.

Use FEFO procedures and local regulatory requirements when deciding what to do with near-expiry stock.
