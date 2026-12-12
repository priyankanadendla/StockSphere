# Inventory planning and valuation

StockSphere provides authenticated purchasing and valuation reports.

## Reorder recommendations

`GET /api/inventory-planning/reorder-recommendations`

Optional parameters: `historyDays` (7–730, default 90), `leadTimeDays` (1–365, default 7), `reviewPeriodDays` (1–365, default 30), `serviceLevel` (0–4, default 1.65), and `search` (up to 100 characters).

The planning calculations are:

- Lead-time demand = average daily outbound units × supplier lead time.
- Safety stock = service-level factor × daily demand standard deviation × square root of lead time.
- Reorder point = lead-time demand + safety stock.
- Target stock = reorder point + expected demand during the review period.
- Suggested order = max(0, target stock − current quantity).

The current schema does not store sales orders or supplier lead-time history. Outbound stock movements are therefore a demand proxy and lead time is supplied by the caller. Results are estimates, not a sales forecast. Products with no outbound movements should be reviewed before automated purchasing decisions.

## Inventory valuation

`GET /api/inventory-planning/valuation?groupBy=category`

Use `groupBy=category` or `groupBy=supplier`. The response includes product counts, total units, inventory value and low-stock counts per group and in aggregate. Products without a supplier appear under **Unassigned**.

Both endpoints are behind the existing JWT authentication middleware. Grouping expressions are selected from a fixed allow-list; arbitrary user-provided SQL identifiers are not accepted.
