# Demand Forecast Backtesting

## Endpoint

GET /api/reports/demand-forecast-backtest

## Parameters

- history_days: 14 to 365 calendar days; defaults to 90.
- test_days: at least 7 and less than history_days; defaults to 30.
- product_id: optional product filter.

## Method

The selected window is split chronologically. A simple average daily outbound movement baseline is calculated from the training portion, multiplied by the test-window length, and compared with actual outbound movement in the held-out test period.

The report returns signed error, absolute error, absolute percentage error where actual demand is non-zero, weighted absolute percentage error, and forecast bias.

This backtest measures a simple baseline and does not prove that future demand will follow the same pattern. Negative stock movements are a demand proxy and can include non-sales adjustments.
