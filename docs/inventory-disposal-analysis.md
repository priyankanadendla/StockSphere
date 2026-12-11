# Inventory Disposal Analysis

## Endpoint

GET /api/reports/inventory-disposal-analysis

## Filters

- from and to: optional disposal-record dates.
- reason: EXPIRED, DAMAGED, RECALLED, or OTHER.
- product_id, supplier_id, category: optional product/batch filters.
- limit and offset: pagination controls.

## Metrics

The report summarizes disposal records, units, and recorded batch cost by reason and product. It includes batch, product, supplier, and warehouse context.

Disposal cost is quantity multiplied by the batch unit cost captured on the batch. It is not a cash loss, customer refund, or recoverable amount. Only explicit inventory_disposals records are counted; negative stock movements are not treated as proof of disposal.
