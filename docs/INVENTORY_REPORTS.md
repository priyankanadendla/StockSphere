# StockSphere Inventory Reports

All endpoints in this guide are protected by the existing JWT authentication middleware. Send the token in the standard `Authorization: Bearer <token>` header.

## Inventory summary

`GET /api/reports/inventory/summary`

Returns inventory-wide totals, category breakdowns, and supplier breakdowns. Values are calculated from current product quantities and unit prices.

## Inventory catalogue

`GET /api/reports/inventory`

Supported query parameters:

| Parameter | Meaning |
| --- | --- |
| `page` | 1-based page number; defaults to 1 |
| `limit` | Page size from 1 to 200; defaults to 25 |
| `search` | Search product name, SKU, or category |
| `category` | Exact category filter |
| `stock_status` | `low`, `healthy`, or `out` |
| `sort_by` | `name`, `sku`, `quantity`, `value`, or `updated` |
| `order` | `asc` or `desc` |

Example: `GET /api/reports/inventory?stock_status=low&page=1&limit=25`

## Reorder report

`GET /api/reports/reorder`

Returns products at or below their reorder level, including the suggested quantity and estimated replenishment cost. Optional parameters: `limit` (1–200), `include_zero=false`, and `category`.

## Stock movement reports

`GET /api/reports/movements/trend`

Groups stock movement activity by day or month. Optional parameters include `from`, `to`, `interval=day|month`, and `product_id`. Dates must use the ISO `YYYY-MM-DD` format.

`GET /api/reports/products/top-moving`

Returns products ranked by the absolute number of units moved. Supports `limit` (1–100), `from`, `to`, and `product_id`.

## Inventory intelligence

`GET /api/reports/inventory/abc`

Classifies products by current inventory value using cumulative value share: A up to 80%, B up to 95%, and C for the remaining value. This is a prioritization aid, not a demand forecast.

`GET /api/reports/inventory/forecast`

Estimates average daily outbound movement over a configurable lookback window and calculates days of cover and a suggested reorder quantity. Parameters:

- `lookback_days`: 7–365; default 30.
- `lead_time_days`: 1–180; default 14.
- `safety_days`: 0–90; default 0.

The forecast uses recorded negative stock movements as outbound demand. It is an operational estimate and should be reviewed against supplier lead times and business context.

`GET /api/reports/inventory/health`

Groups stock into out-of-stock, low-cover, no-recent-movement, slow-moving, and healthy states. Optional parameters: `lookback_days` (1–365; default 30), `stale_days` (1–365; default 60), and `category`.

`GET /api/reports/inventory/exceptions`

Returns products at or below reorder level and the estimated value needed to bring them up to their reorder level.

## Supplier purchase planning

`GET /api/reports/procurement/plan`

Builds a supplier-grouped purchase suggestion from the demand forecast. It prioritizes products with fewer days of cover. Optional parameters:

- `budget`: non-negative spending limit.
- `include_unassigned=false`: omit products without a supplier.
- `lookback_days`, `lead_time_days`, and `safety_days`: same forecast settings described above.

When a budget is supplied, line quantities are reduced to whole units so the planned total does not exceed the budget. The result reports deferred and partially funded lines.

## CSV downloads

- `GET /api/reports/inventory/export.csv`
- `GET /api/reports/procurement/plan.csv`

Both exports include UTF-8 CSV content with a byte-order mark for spreadsheet compatibility. Fields that could be interpreted as spreadsheet formulas are prefixed with an apostrophe.

## Validation and interpretation

- Invalid dates, date ranges, sort fields, page sizes, and forecast windows return validation errors.
- Monetary values are estimates based on the product's current unit price.
- Forecasts use movement history and do not account for purchase orders that have not been received.
- Review suggested quantities before placing an actual supplier order.
