# Warehouse Transfer Performance

## Endpoint

GET /api/reports/warehouse-transfer-performance

## Filters

- from and to: optional transfer creation dates.
- status: PENDING, DISPATCHED, RECEIVED, or CANCELLED.
- source_warehouse_id, destination_warehouse_id, product_id: optional record filters.
- aging_days: age threshold for pending or dispatched transfers; defaults to 3 days.
- limit and offset: pagination controls.

## Report fields

The report returns transfer details, source/destination route totals, units transferred, received units, status counts, aging counts, completion rate, and a recorded completion interval for received transfers.

## Timestamp limitation

The existing transfer table has created_at and updated_at but no dedicated dispatched_at or received_at fields. For received transfers, the report therefore uses updated_at minus created_at as a workflow-duration proxy. It must not be interpreted as exact physical transit time. Add explicit transition timestamps in a future schema migration if operational transit SLAs are required.

The report is read-only and does not alter transfer records or stock balances.
