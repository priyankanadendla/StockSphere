const os=require('node:os'),path=require('node:path');process.env.DB_PATH=path.join(os.tmpdir(),`ss-po-snapshot-${process.pid}-${Date.now()}.db`);
const {test}=require('node:test');const assert=require('node:assert/strict');const products=require('../src/services/productService');const suppliers=require('../src/services/supplierService');const po=require('../src/services/purchaseOrderService');
test('purchase order lines retain product identity and price snapshots after product edits',()=>{
 const suffix=Date.now(),supplier=suppliers.createSupplier({name:'Snapshot supplier '+suffix}),product=products.createProduct({sku:'SNAP-'+suffix,name:'Original snapshot name',quantity:0,unit_price:10});
 const order=po.createPurchaseOrder({supplier_id:supplier.id,items:[{product_id:product.id,quantity_ordered:3,unit_cost:7.25}]});
 products.updateProduct(product.id,{name:'Changed product name',unit_price:99});
 const saved=po.getOrderOrThrow(order.id);assert.equal(saved.items[0].product_name,'Original snapshot name');assert.equal(saved.items[0].unit_cost,7.25);assert.equal(saved.items[0].line_total,21.75);
});