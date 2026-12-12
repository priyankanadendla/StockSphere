# add inter-warehouse stock transfers

Track stock transfer requests between warehouses with quantity, status, dispatch and receipt timestamps.

## API
- GET /api/warehouse-transfers — list recent records.
- POST /api/warehouse-transfers — create a validated record.
- PATCH /api/warehouse-transfers/:id/status — apply a supported lifecycle status.

Database changes are delivered through migration 011. Endpoints are protected by the API authentication middleware.
