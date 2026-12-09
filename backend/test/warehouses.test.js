const os=require('node:os');
const path=require('node:path');
process.env.DB_PATH=path.join(os.tmpdir(),`stocksphere-warehouses-${process.pid}-${Date.now()}.db`);
const {test}=require('node:test');
const assert=require('node:assert/strict');
const db=require('../src/db');
const productService=require('../src/services/productService');
const batchService=require('../src/services/batchService');
const warehouseService=require('../src/services/warehouseService');
const {ValidationError,ConflictError}=require('../src/utils/errors');

test('legacy stock is assigned to Main Warehouse and new warehouses start empty',()=>{
 const product=productService.createProduct({sku:`WH-${Date.now()}`,name:'Warehouse product',quantity:7,unit_price:10});
 const main=warehouseService.listWarehouses().warehouses[0];
 assert.equal(main.code,'MAIN');
 assert.equal(main.total_units,7);
 const created=warehouseService.createWarehouse({name:'East Distribution',code:'EAST',address:'East campus'});
 assert.equal(warehouseService.listWarehouseStock(created.id).totalUnits,0);
 assert.equal(warehouseService.listWarehouseStock(main.id).products[0].product_id,product.id);
});
test('batch receipt updates warehouse stock through database ledger triggers',()=>{
 const supplier=require('../src/services/supplierService').createSupplier({name:'WH Supplier'});
 const product=productService.createProduct({sku:`WH-B-${Date.now()}`,name:'Warehouse batch item',quantity:0,unit_price:8});
 const east=warehouseService.createWarehouse({name:'West Store',code:'WEST'});
 batchService.receiveBatch({product_id:product.id,batch_number:'WH-LOT',quantity:5,expiry_date:'2027-12-31',supplier_id:supplier.id,unit_cost:4,warehouse_id:east.id});
 assert.equal(warehouseService.listWarehouseStock(east.id).products[0].quantity,5);
 assert.equal(db.prepare('SELECT quantity FROM products WHERE id=?').get(product.id).quantity,5);
});
test('warehouses enforce unique codes, stock-safe deactivation and main protection',()=>{
 assert.throws(()=>warehouseService.createWarehouse({name:'Duplicate main',code:'MAIN'}),ConflictError);
 const east=warehouseService.createWarehouse({name:'South Store',code:'SOUTH'});
 assert.throws(()=>warehouseService.setWarehouseActive(1,false),ConflictError);
 assert.equal(warehouseService.setWarehouseActive(east.id,false).is_active,0);
 assert.throws(()=>warehouseService.setWarehouseActive(east.id,true),ValidationError);
});
