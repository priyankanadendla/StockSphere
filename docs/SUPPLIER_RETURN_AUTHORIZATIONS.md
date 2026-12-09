# Supplier Return Authorization Workspace

StockSphere exposes the supplier return lifecycle through the authenticated `/api/supplier-returns` API.

## Workflow
- Create a request with supplier, product, positive quantity, reason, and optional unique reference.
- Review the request and move it from REQUESTED to APPROVED or REJECTED.
- Approved returns can move to SHIPPED or REJECTED.
- Shipped returns can be marked CLOSED.
- REJECTED and CLOSED are terminal states.

## API
- `GET /api/supplier-returns` lists requests with supplier and product details.
- `POST /api/supplier-returns` creates a request.
- `PATCH /api/supplier-returns/:id/status` advances a valid status transition.

The workspace is available under **Supplier returns** in the frontend navigation. Status changes are validated by the backend; invalid transitions are rejected.
