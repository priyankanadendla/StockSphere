# Stock Reservation Expiry

Stock reservations with a due `expires_at` timestamp can be expired in one atomic operation.

## Endpoint

`POST /api/stock-reservations/expire-due`

The authenticated endpoint finds reservations whose status is `ACTIVE` and whose non-null `expires_at` timestamp is at or before the current database time. It changes those records to `EXPIRED` and updates `updated_at`.

## Response

The response includes `expired_count` and the updated reservation `items`. Running the operation repeatedly is safe: already expired, released, fulfilled, and non-expiring reservations are left unchanged.

Call this endpoint from a scheduled job or an administrator maintenance action. The operation is transactional, so the selected records are updated together.
