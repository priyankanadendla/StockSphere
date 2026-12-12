# Inventory Turnover and Movement Status

## Endpoint

GET /api/reports/inventory-turnover

## Filters

- period_days: optional whole number from 1 to 730; defaults to 90.
- product_id: optional positive product ID.
- category: optional exact category name.
- supplier_id: optional positive supplier ID.

## Calculations

The report reads the current product quantity and the signed stock movements recorded inside the selected period.

- Opening quantity = current closing quantity minus net movement during the period.
- Average inventory = (opening quantity + closing quantity) / 2.
- Inventory turnover ratio = outbound units / average inventory.
- Days inventory on hand = average inventory / average daily outbound units.
- Average inventory value = average inventory multiplied by the current unit price.

Average inventory is an arithmetic period-end approximation. It is not a daily weighted average. Current unit price is used as a valuation proxy, not a historical cost ledger.

## Movement status

- FAST_MOVING: turnover ratio is at least 1.
- SLOW_MOVING: last outbound movement was at least 90 days ago.
- DEAD_STOCK: last outbound movement was at least 180 days ago.
- NO_OUTBOUND_HISTORY: no recorded negative movement exists.
- NO_OUTBOUND_IN_PERIOD: historical outbound activity exists but none in the selected period.
- NO_AVERAGE_STOCK: outbound units exist but derived average inventory is not positive.
- ACTIVE: other products with recent outbound movement.

The 90-day and 180-day boundaries are operational defaults, not universal accounting standards.

## Data integrity

No synthetic transactions are generated. The calculation assumes the stock movement ledger reconciles to the current product quantity. A negative derived opening quantity is returned with a data-quality warning rather than silently corrected. Negative movements may include adjustments or disposals, not only customer sales.
