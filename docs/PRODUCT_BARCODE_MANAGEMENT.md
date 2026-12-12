# Product Barcode Management

Products can have multiple unique barcode identifiers. Supported symbologies are CODE128, EAN-13, UPC-A and QR. EAN-13 and UPC-A values are validated with their check digits. One barcode per product may be marked primary.

## API

- `GET /api/barcodes?q=...` — search by code, product SKU or product name.
- `POST /api/barcodes` — assign a code to a product.
- `PUT /api/barcodes/:id` — update the code, symbology or primary designation.
- `DELETE /api/barcodes/:id` — remove an assignment.
- `GET /api/barcodes/lookup/:code` — resolve a scanned value to product and current stock.

The management screen includes a scan/lookup field intended for keyboard-wedge USB/Bluetooth scanners. Barcode image generation and camera-based scanning are separate future features; this module stores and resolves identifiers without claiming to render barcode graphics.
