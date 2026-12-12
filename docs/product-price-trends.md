# Product Price Trend Analysis

## Endpoint

GET /api/reports/product-price-trends

## Filters

- from and to: optional price-history event dates.
- product_id, supplier_id, category: optional filters.
- limit and offset: pagination.

## Metrics

For each product, the report calculates starting and ending recorded price, net amount and percentage change, minimum and maximum observed price, average observed price, price range, and number of update events. Summary counts products with increased, decreased, and unchanged prices.

The starting price uses the old_price value on the first event when available. For an INITIAL event it uses that event's new_price. Percentage change is null if the starting price is zero.

This is a price-history analysis, not a forecast or a supplier invoice reconciliation. Current product price is shown for context; historical events are not rewritten.
