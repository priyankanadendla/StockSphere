# Inventory Category Performance

## Endpoint

GET /api/reports/inventory-category-performance

## Parameters

- history_days: 7 to 365 days; defaults to 90.
- category: optional exact category filter.

## Category metrics

The report combines product count, on-hand units, current retail inventory value, low/out-of-stock counts, inbound and outbound movement units, stock coverage days, missing demand history, expired batch units, and units expiring within 30 days.

Demand and receipts use recorded stock movements. Products with no negative movement in the window are counted separately rather than assigned fabricated demand. Retail inventory value uses current product unit price; it is not inventory cost valuation.
