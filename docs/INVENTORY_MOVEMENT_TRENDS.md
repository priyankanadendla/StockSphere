# Inventory Movement Trends

Analyze stock movement activity over time through the authenticated reporting API.

## Endpoint

`GET /api/reports/movement-trends`

### Query parameters

- `period`: `day` (default), `week`, or `month`
- `from`: optional inclusive start date
- `to`: optional inclusive end date
- `product_id`: optional positive product ID

Example: `GET /api/reports/movement-trends?period=week&from=2026-01-01&to=2026-03-31`

The response contains chronological buckets with movement count, units received, units issued, and net quantity change, plus totals for the selected filters. Weeks are grouped from Monday. Invalid periods, dates, reversed date ranges, and invalid product IDs are rejected.
