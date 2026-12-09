# Inventory Disposal Records

Record stock removed from a batch because it is expired, damaged, recalled, or otherwise unusable. Batch quantity, product quantity, and the disposal record are updated atomically in one SQLite transaction.

## API
- `GET /api/inventory-disposals` — list disposal records.
- `POST /api/inventory-disposals` — record a disposal.

Example request:
```json
{
  "batch_id": 12,
  "quantity": 3,
  "reason": "EXPIRED",
  "notes": "Expired during routine inspection"
}
```

Allowed reasons: `EXPIRED`, `DAMAGED`, `RECALLED`, `OTHER`. The endpoint requires authentication.
