# Warehouse Stock Valuation

## Endpoint

GET /api/reports/warehouse-stock-valuation

## Filters

- warehouse_id, product_id, category: optional filters.
- limit and offset: pagination.

## Valuation

The report groups on-hand units by warehouse and product. Cost value includes only batch quantities with positive recorded unit cost. Unknown-cost units are reported separately rather than assigned an invented cost. Retail value is current product unit price multiplied by warehouse quantity.

The report uses the warehouse stock projection and product batch ledger. It is read-only and does not transfer stock or correct discrepancies. Use the stock reconciliation report to investigate differences between product, batch, and warehouse balances.
