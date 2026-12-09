const os=require('node:os');
const path=require('node:path');
process.env.DB_PATH=path.join(os.tmpdir(),`stocksphere-barcodes-${process.pid}-${Date.now()}.db`);
const {test}=require('node:test');
const assert=require('node:assert/strict');
const productService=require('../src/services/productService');
const barcodeService=require('../src/services/barcodeService');
const {ValidationError,ConflictError}=require('../src/utils/errors');

function product(){return productService.createProduct({sku:`BAR-${Date.now()}-${Math.random()}`,name:'Barcode product',quantity:2,unit_price:9})}
test('barcodes can be assigned, promoted, searched and scanned back to product stock',()=>{
 const p=product();
 const first=barcodeService.createBarcode({product_id:p.id,code:'STOCK-0001',symbology:'CODE128',is_primary:true});
 const second=barcodeService.createBarcode({product_id:p.id,code:'STOCK-0002',symbology:'QR'});
 assert.equal(first.is_primary,1);
 assert.equal(barcodeService.updateBarcode(second.id,{is_primary:true}).is_primary,1);
 assert.equal(barcodeService.getBarcodeOrThrow(first.id).is_primary,0);
 assert.equal(barcodeService.lookupBarcode('STOCK-0002').product.quantity,2);
 assert.equal(barcodeService.listBarcodes({q:'STOCK-000'}).barcodes.length,2);
});
test('barcode codes are globally unique and symbology checksums are validated',()=>{
 const p=product();
 barcodeService.createBarcode({product_id:p.id,code:'DUPLICATE-1',symbology:'CODE128'});
 assert.throws(()=>barcodeService.createBarcode({product_id:p.id,code:'DUPLICATE-1',symbology:'QR'}),ConflictError);
 assert.throws(()=>barcodeService.createBarcode({product_id:p.id,code:'1234567890123',symbology:'EAN13'}),ValidationError);
 assert.throws(()=>barcodeService.createBarcode({product_id:p.id,code:'123456789012',symbology:'UPC_A'}),ValidationError);
 assert.throws(()=>barcodeService.createBarcode({product_id:p.id,code:'X',symbology:'CODE128'}),ValidationError);
});
test('barcode deletion and unknown lookups return explicit outcomes',()=>{
 const p=product();const b=barcodeService.createBarcode({product_id:p.id,code:'DELETE-01',symbology:'CODE128'});
 assert.deepEqual(barcodeService.deleteBarcode(b.id),{deleted:true,id:b.id});
 assert.throws(()=>barcodeService.lookupBarcode('DELETE-01'),/No product is assigned/);
});
