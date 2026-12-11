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
