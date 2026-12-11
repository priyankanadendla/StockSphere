# Stock Reservation Utilization

## Endpoint

GET /api/reports/reservation-utilization

## Filters

- from and to: reservation creation dates.
- status: ACTIVE, RELEASED, FULFILLED, or EXPIRED.
- product_id: optional product filter.
- limit and offset: pagination.

## Metrics

The report summarizes reservation lifecycle counts, reserved units, active reserved units, fulfilment and release rates, and reservations expiring within 24 hours. Product summaries calculate active reserved quantity, free-to-promise quantity, and reserved percentage.

## Active reservation rule

A reservation is currently active only when its status is ACTIVE and its expiry is either null or in the future. Expired timestamps are not counted as reserved stock even if a background expiry task has not yet updated the row status.

The report is read-only. It does not expire, release, or fulfil reservations.
