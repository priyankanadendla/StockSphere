# Stock Movement CSV Export

Export the stock movement ledger for spreadsheet analysis and reconciliation.

## API

`GET /api/movements/export.csv`

The endpoint requires the existing API authentication. It accepts the same filters as `GET /api/movements`:

- `product_id`: positive product ID
- `type`: `IN`, `OUT`, or `ADJUSTMENT`
- `from` and `to`: date boundaries
- `search`: matches product name, SKU, reason, and note

Example: `GET /api/movements/export.csv?type=OUT&from=2026-01-01&to=2026-01-31`

The response is a UTF-8 CSV download with a date-stamped filename. Columns include movement ID, product, SKU, movement type, quantity change, reason, note, and timestamp. Exports are capped at 10,000 rows; narrow the filters when the cap is exceeded. Text cells are quoted and spreadsheet formula prefixes are neutralized.
