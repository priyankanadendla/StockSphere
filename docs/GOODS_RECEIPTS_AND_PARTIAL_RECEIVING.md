# Goods Receipts and Partial Receiving

Goods receipts record physical deliveries against submitted purchase orders.

## Workflow

1. Open a purchase order in **SENT** or **PARTIALLY_RECEIVED** status.
2. Enter the received quantity for one or more outstanding lines.
3. Record a supplier batch number and optional future expiry date for each line.
4. Submit the receipt. The operation runs in one SQLite transaction.
5. Product stock, batch stock, stock movements, receipt history, and PO received quantities are updated together.

A PO becomes **PARTIALLY_RECEIVED** while any ordered quantity remains outstanding and **RECEIVED** only when every line is fully received. Draft and cancelled POs cannot receive goods. Over-receiving is rejected.

## API

- `GET /api/goods-receipts?purchase_order_id=1`
- `GET /api/goods-receipts/:id`
- `POST /api/goods-receipts/purchase-orders/:purchaseOrderId/receive`

Example request:

```json
{
  "notes": "Delivery note DN-204",
  "items": [
    {
      "purchase_order_item_id": 12,
      "quantity_received": 4,
      "batch_number": "LOT-2027-01",
      "expiry_date": "2027-06-30"
    }
  ]
}
```

Receipt line costs are snapshotted from the purchase-order line. Reusing a product batch number is allowed only when expiry, supplier, and unit cost match the existing batch. All stock and receipt writes roll back together on failure.
