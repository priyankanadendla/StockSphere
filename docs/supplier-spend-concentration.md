# Supplier Spend Concentration and Sourcing Risk

## Endpoint

`GET /api/reports/supplier-spend-concentration`

## Query parameters

- `from`, `to`: optional inclusive order-date range in `YYYY-MM-DD` format.
- `status`: optional `SENT`, `PARTIALLY_RECEIVED`, or `RECEIVED` status filter.
- `supplier_id`, `product_id`: optional positive ID filters.
- `limit`, `offset`: line-item and product result pagination (limit 1–500).

Draft and cancelled purchase orders are excluded by default. All figures are derived from stored purchase-order lines; no supplier scores, prices, or orders are generated.

## Measures

- Supplier spend share: supplier ordered value divided by total ordered value.
- Concentration index: sum of squared supplier spend shares on a 0–10,000 scale.
- Top supplier and top-three shares: portion of spend represented by the largest suppliers.
- Category concentration: the same metrics calculated independently within each product category.
- Monthly concentration trend: monthly supplier counts, top-supplier share, concentration index, and leading supplier, calculated independently for each order month.
- Single-source exposure: products associated with exactly one supplier in the selected PO history.
- Fulfillment: received units divided by ordered units; this is descriptive and does not determine concentration.

The LOW / MODERATE / HIGH bands use explicit screening cutoffs of below 1,500, 1,500–2,500, and above 2,500. They are descriptive indicators, not a regulatory determination or proof of supply-chain risk. A product marked SINGLE_SOURCE only has one supplier in the selected purchase-order history; it does not prove that no alternative supplier exists.

## Interpretation cautions

The analysis uses PO line ordered value, not invoice-paid amounts or negotiated contract commitments. Historical supplier presence depends on the selected date and status filters. Review supplier capacity, substitution options, contract terms, and lead-time evidence before making procurement decisions.

## Example requests

```http
GET /api/reports/supplier-spend-concentration?from=2026-01-01&to=2026-06-30
GET /api/reports/supplier-spend-concentration?status=RECEIVED&limit=50
GET /api/reports/supplier-spend-concentration?supplier_id=12&product_id=45
```

The response is organized into:

- `concentration`: overall spend, supplier count, share metrics, concentration index, and supplier ranking.
- `categories`: category-level concentration and up to three leading suppliers per category.
- `products`: products ranked by ordered value with observed supplier count and sourcing status.
- `monthly_spend`: monthly purchase-order value and line counts.
- `monthly_concentration`: month-specific supplier concentration metrics and the leading supplier for that month.
- `purchase_order_lines`: paginated underlying PO lines used in the calculation.
- `summary`, `filters`, and `pagination`: totals and the effective query settings.

## Reading the monthly trend

Compare each month's concentration index and leading supplier to identify whether spend is becoming more dependent on a smaller supplier set. A month with one observed supplier has an index of 10,000; two suppliers with equal spend have an index of 5,000. Monthly figures are recalculated from that month's actual PO lines rather than reusing the full-period supplier shares.

## Open commitment exposure by supplier

Each supplier row also includes outstanding purchase-order units and value, overdue commitment units and value, and the count of overdue purchase orders. These figures are derived from SENT and PARTIALLY_RECEIVED lines using remaining quantity multiplied by the recorded PO unit cost. An order is considered overdue only when it has an expected date earlier than the current date and a positive outstanding quantity. When a status filter is supplied, commitment metrics are scoped to that same filtered purchase-order set.

These values describe outstanding procurement exposure; they are not invoices payable, cash forecasts, or supplier credit balances.
