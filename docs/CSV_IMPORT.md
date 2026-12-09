# Bulk Product CSV Import

The authenticated product API accepts CSV uploads as JSON text:

`POST /api/products/import`

Request body:

```json
{
  "csvText": "sku,name,category,description,quantity,reorder_level,unit_price,supplier_id\nSKU-100,Desk Lamp,Lighting,LED desk lamp,25,5,799.00,"
}
```

## Supported columns

Required: `sku`, `name`.

Optional: `category`, `description`, `quantity`, `reorder_level`, `unit_price`, `supplier_id`.

Defaults are General, empty description, 0 quantity, reorder level 5, unit price 0, and no supplier. Quantity and reorder level must be non-negative whole numbers; price must be a non-negative number. A supplied supplier ID must exist.

## Import behavior

- CSV headers are case-insensitive; quoted values, commas, escaped quotes, and line breaks in quoted fields are supported.
- Maximum upload size is 1 MB and maximum data rows is 1,000.
- Existing SKUs and repeated SKUs in the same file are skipped and reported.
- Invalid rows and missing supplier references are skipped with their source row number and reason.
- Valid rows are inserted in one database transaction. Initial quantities also create an `Initial stock` movement with the note `Imported from CSV`.
- The response reports imported and skipped counts and row-level details.

The Products page includes an Import CSV action and displays the import summary and skipped-row reasons.
