const os=require('node:os'),path=require('node:path');process.env.DB_PATH=path.join(os.tmpdir(),`ss-grn-lines-${process.pid}-${Date.now()}.db`);
const {test}=require('node:test');const assert=require('node:assert/strict');const db=require('../src/db');const products=require('../src/services/productService');const suppliers=require('../src/services/supplierService');const po=require('../src/services/purchaseOrderService');const gr=require('../src/services/goodsReceiptService');
test('one receipt posts multiple purchase order lines atomically',()=>{
 const suffix=Date.now(),supplier=suppliers.createSupplier({name:'Multi receipt supplier '+suffix});
 const a=products.createProduct({sku:'ML-A-'+suffix,name:'Multi A',quantity:0,unit_price:2}),b=products.createProduct({sku:'ML-B-'+suffix,name:'Multi B',quantity:0,unit_price:3});
 const order=po.createPurchaseOrder({supplier_id:supplier.id,items:[{product_id:a.id,quantity_ordered:2,unit_cost:1},{product_id:b.id,quantity_ordered:5,unit_cost:2}]});po.submitPurchaseOrder(order.id);
 const receipt=gr.receiveAgainstPurchaseOrder(order.id,{items:[{purchase_order_item_id:order.items[0].id,quantity_received:2,batch_number:'ML-LOT-A'},{purchase_order_item_id:order.items[1].id,quantity_received:5,batch_number:'ML-LOT-B'}]});
 assert.equal(receipt.items.length,2);assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(a.id).quantity,2);assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(b.id).quantity,5);assert.equal(po.getOrderOrThrow(order.id).status,'RECEIVED');
});