# Lead-Time-Aware Replenishment Planner

## Endpoint

GET /api/reports/lead-time-replenishment-plan

## Parameters

- history_days: 1 to 365 days; defaults to 90.
- review_days: 1 to 365 days; defaults to 30.
- service_level: 0.9, 0.95, 0.975, or 0.99; defaults to 0.95.
- product_id: optional product ID.

## Calculation

The planner uses recorded negative stock movements for daily demand and completed purchase orders with goods receipts for supplier lead time. It calculates demand and lead-time variability, safety stock, reorder point, target stock level, and suggested order quantity.

Available inventory position is on-hand quantity less live active reservations plus outstanding units on SENT or PARTIALLY_RECEIVED purchase orders.

## Safety and limitations

A normal-approximation safety-stock formula is used. This is a planning estimate, not an ERP procurement approval. Products without actual demand history or completed purchase-order lead-time history receive no numeric recommendation. Fewer than three completed purchase orders are flagged as a low-sample estimate. Negative movements may include non-sales adjustments, so review reason codes before using them as demand.
