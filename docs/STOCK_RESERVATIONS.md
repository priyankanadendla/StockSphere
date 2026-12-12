# add stock reservation management

Reserve available inventory for customer orders and release or fulfil reservations with audit-friendly status transitions.

## API
- GET /api/stock-reservations — list recent records.
- POST /api/stock-reservations — create a validated record.
- PATCH /api/stock-reservations/:id/status — apply a supported lifecycle status.

Database changes are delivered through migration 012. Endpoints are protected by the API authentication middleware.
