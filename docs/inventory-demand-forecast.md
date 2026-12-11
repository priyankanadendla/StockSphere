# Inventory demand forecast

The protected endpoint `GET /api/reports/demand-forecast` estimates upcoming stock demand from recorded outbound stock movements.

## Query parameters

- `history_days`: number of calendar days used to measure historical outbound movement (default: 90; allowed: 1–365).
- `forecast_days`: number of calendar days to forecast (default: 30; allowed: 1–365).
- `product_id`: optional positive product ID to limit the result to one product.

Example: `GET /api/reports/demand-forecast?history_days=90&forecast_days=30`

## Calculation

For each product, the service sums the absolute quantities of negative stock movements in the history window. Average daily demand is outbound units divided by the full number of history days. Forecast demand is the ceiling of average daily demand multiplied by forecast days. Projected quantity is current on-hand quantity minus forecast demand. The suggested reorder quantity adds the product's configured reorder level as a simple safety buffer.

## Risk values

- `SHORTAGE`: projected quantity is below zero.
- `LOW_COVER`: estimated days of stock cover are below the forecast window.
- `HEALTHY`: projected stock covers the forecast window.
- `NO_DEMAND_HISTORY`: no outbound movements exist in the selected history window; the service does not infer demand or recommend a quantity.

## Interpretation and limitations

This is a transparent baseline forecast, not a machine-learning prediction. It treats every negative stock movement as a demand proxy. If the system records damage, disposal, corrections, or other non-demand reductions as negative movements, those events can inflate the estimate. Results depend on the accuracy and completeness of movement history and do not account for seasonality, promotions, supplier lead time, or future purchase orders. Review recommendations before ordering.
