const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-barcode-edge-${process.pid}-${Date.now()}.db`);
const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const products = require('../src/services/productService');
const barcodes = require('../src/services/barcodeService');
const { ValidationError, NotFoundError } = require('../src/utils/errors');

test('validates EAN-13 and UPC-A check digits and barcode lookup errors', () => {
  const product = products.createProduct({ sku: `BC-${Date.now()}`, name: 'Barcode edge item', quantity: 0, unit_price: 1 });
  assert.throws(() => barcodes.createBarcode({ product_id: product.id, code: '4006381333932', symbology: 'EAN13' }), ValidationError);
  assert.throws(() => barcodes.createBarcode({ product_id: product.id, code: '036000291453', symbology: 'UPC_A' }), ValidationError);
  assert.throws(() => barcodes.createBarcode({ product_id: product.id, code: 'ABC123', symbology: 'UNKNOWN' }), ValidationError);
  const ean = barcodes.createBarcode({ product_id: product.id, code: '4006381333931', symbology: 'EAN13', is_primary: true });
  assert.equal(barcodes.lookupBarcode(ean.code).product.id, product.id);
  assert.throws(() => barcodes.lookupBarcode('NO-SUCH-BARCODE'), NotFoundError);
  db.prepare('DELETE FROM product_barcodes WHERE product_id=?').run(product.id);
  db.prepare('DELETE FROM products WHERE id=?').run(product.id);
});