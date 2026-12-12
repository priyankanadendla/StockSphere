# FEFO Batch Issue

## Endpoint

POST /api/batches/fefo-issue

## Request body

- product_id: required product identifier.
- quantity: required positive whole number.
- warehouse_id: optional warehouse restriction.

## Allocation rules

The service selects available batches for the product and sorts known expiry dates earliest first. Batches with unknown expiry dates are considered only after batches with known expiry. Expired batches are excluded.

The operation is transactional: it checks eligible quantity, updates each allocated batch, decrements product on-hand quantity, and records one stock movement containing the batch allocation summary. If eligible stock is insufficient, no stock changes are committed.

This implements FEFO (first-expiry-first-out), not FIFO. Operators should verify lot eligibility and any product-specific handling restrictions before issuing stock.
