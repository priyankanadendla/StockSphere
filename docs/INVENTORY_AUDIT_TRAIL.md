# Inventory Audit Trail

StockSphere records successful state-changing requests made through authenticated API routes. The append-only audit table captures actor identity, HTTP action, resource type/identifier, route, response status, timestamp and a sanitized request summary.

Credential-like keys such as passwords, tokens, secrets, authorization headers and API keys are redacted before storage. Failed API requests and read-only GET requests are not recorded. Audit events are not editable or deletable through the application API.

## API

- `GET /api/audit-logs?page=1&pageSize=25`
- Optional filters: `entity_type`, `user_id`, `action`, `from=YYYY-MM-DD`, `to=YYYY-MM-DD`.

The list is newest-first and includes pagination metadata. The audit logger is mounted after authentication, so protected mutation routes capture the authenticated actor.
