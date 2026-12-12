# Inventory Valuation and Stock Aging Reports

StockSphere provides read-only valuation and aging reports based on current product and batch balances.

## Inventory valuation

- Cost value includes only batch units with a recorded positive unit cost.
- Legacy or zero-cost batches are reported as unknown-cost units; the report does not invent historical purchase costs.
- Weighted average cost is calculated over known-cost units only.
- Retail value is current on-hand quantity multiplied by the product's unit price.

## Stock aging

Positive batch balances are grouped by days since their recorded receipt date into 0–30, 31–60, 61–90 and 90+ day buckets. The report includes batch, product, supplier, quantity and expiry context.

## API

- `GET /api/reports/inventory-valuation?category=General&supplier_id=1`
- `GET /api/reports/stock-aging?category=General&supplier_id=1`

Both endpoints support optional category and supplier filters and return aggregate summaries with their rows.
