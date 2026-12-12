const os=require('node:os');
const path=require('node:path');
process.env.DB_PATH=path.join(os.tmpdir(),`stocksphere-inventory-reports-${process.pid}-${Date.now()}.db`);
const {test}=require('node:test');
const assert=require('node:assert/strict');
const db=require('../src/db');
const productService=require('../src/services/productService');
const supplierService=require('../src/services/supplierService');
const batchService=require('../src/services/batchService');
const reports=require('../src/services/inventoryReportService');
const {ValidationError}=require('../src/utils/errors');

test('valuation separates known batch cost from legacy unknown-cost stock',()=>{
 const supplier=supplierService.createSupplier({name:'Valuation supplier'});
 const product=productService.createProduct({sku:`VAL-${Date.now()}`,name:'Valuation product',quantity:5,unit_price:25,supplier_id:supplier.id});
 batchService.receiveBatch({product_id:product.id,batch_number:'COSTED-LOT',quantity:3,expiry_date:'2027-12-31',supplier_id:supplier.id,unit_cost:10});
 const report=reports.getInventoryValuation({supplier_id:supplier.id});
 const row=report.products.find(p=>p.id===product.id);
 assert.equal(row.quantity,8);
 assert.equal(row.known_cost_units,3);
 assert.equal(row.unknown_cost_units,5);
 assert.equal(row.cost_value,30);
 assert.equal(row.weighted_average_cost,10);
 assert.equal(row.retail_value,200);
 assert.equal(report.totals.units,8);
 assert.equal(report.totals.unknown_cost_units,5);
});

test('stock aging classifies positive batch stock and filters by category',()=>{
 const product=productService.createProduct({sku:`AGE-${Date.now()}`,name:'Aging product',category:'Aging',quantity:4,unit_price:5});
 const report=reports.getStockAging({category:'Aging'});
 const batch=report.batches.find(x=>x.product_id===product.id);
 assert.ok(batch);
 assert.equal(batch.quantity_available,4);
 assert.ok(['0-30 days','31-60 days','61-90 days','90+ days'].includes(batch.age_bucket));
 assert.equal(report.summary.reduce((n,x)=>n+x.units,0),4);
});

test('inventory reports reject invalid supplier filters',()=>{
 assert.throws(()=>reports.getInventoryValuation({supplier_id:'bad'}),ValidationError);
 assert.throws(()=>reports.getStockAging({supplier_id:999999}),/Supplier not found/);
});
