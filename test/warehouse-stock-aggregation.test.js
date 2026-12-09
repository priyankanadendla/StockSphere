const os=require('node:os'),path=require('node:path');process.env.DB_PATH=path.join(os.tmpdir(),`ss-wh-agg-${process.pid}-${Date.now()}.db`);
const {test}=require('node:test');const assert=require('node:assert/strict');const db=require('../src/db');const wh=require('../src/services/warehouseService');const products=require('../src/services/productService');
test('warehouse list reports total units, distinct stocked products and batch counts',()=>{
 const suffix=Date.now();const warehouse=wh.createWarehouse({name:'Aggregate '+suffix,code:'AG'+String(suffix).slice(-8)});
 const p1=products.createProduct({sku:'WA1-'+suffix,name:'Warehouse A',quantity:0,unit_price:3}),p2=products.createProduct({sku:'WB1-'+suffix,name:'Warehouse B',quantity:0,unit_price:4});
 db.prepare('INSERT INTO warehouse_stock(warehouse_id,product_id,quantity) VALUES(?,?,?)').run(warehouse.id,p1.id,7);
 db.prepare('INSERT INTO warehouse_stock(warehouse_id,product_id,quantity) VALUES(?,?,?)').run(warehouse.id,p2.id,2);
 const item=wh.listWarehouses().warehouses.find(x=>x.id===warehouse.id);assert.equal(item.total_units,9);assert.equal(item.product_count,2);assert.equal(item.batch_count,0);
 db.prepare('DELETE FROM warehouse_stock WHERE warehouse_id=?').run(warehouse.id);db.prepare('DELETE FROM products WHERE id IN (?,?)').run(p1.id,p2.id);
});