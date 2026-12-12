# Open Purchase Order Aging

## Endpoint

GET /api/reports/open-purchase-order-aging

## Filters

- supplier_id and product_id: optional filters.
- overdue_only: true to include only orders past expected_date.
- minimum_age_days: minimum age since order_date.
- limit and offset: pagination.

## Metrics

The report includes open line quantities and values, age buckets, supplier totals, overdue units, and overdue value. Only SENT and PARTIALLY_RECEIVED orders with remaining quantities are included.

Age is calculated from order_date. Overdue days are calculated from expected_date. Outstanding value is the unreceived quantity multiplied by the purchase order line unit cost. Drafts, cancelled orders, and fully received lines are excluded.
