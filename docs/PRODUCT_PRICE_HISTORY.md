# Product Price History

StockSphere records each product's initial unit price and every subsequent unit-price change. SQLite triggers capture changes consistently, including updates made outside the product-edit endpoint.

## API
- `GET /api/products/:id/price-history`
- `GET /api/products/:id/price-history?limit=25`

Returns the product summary and newest-first history. The limit defaults to 50 and must be between 1 and 100. Entries include previous price (null for the initial record), new price, change type, and timestamp. The route uses existing API authentication.
