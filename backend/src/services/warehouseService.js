const db=require('../db');
const {ValidationError,NotFoundError,ConflictError,mapDatabaseError}=require('../utils/errors');

function getWarehouseOrThrow(rawId){
 const id=Number(rawId);
 if(!Number.isSafeInteger(id)||id<=0)throw new ValidationError('Invalid warehouse ID');
 const row=db.prepare('SELECT * FROM warehouses WHERE id=?').get(id);
 if(!row)throw new NotFoundError('Warehouse not found');
 return row;
}
function listWarehouses(options={}){
 const includeInactive=options.include_inactive==='true';
 const warehouses=db.prepare(`
  SELECT w.*,COALESCE(SUM(ws.quantity),0) AS total_units,
    COUNT(DISTINCT CASE WHEN ws.quantity>0 THEN ws.product_id END) AS product_count,
    (SELECT COUNT(*) FROM product_batches b WHERE b.warehouse_id=w.id) AS batch_count
  FROM warehouses w LEFT JOIN warehouse_stock ws ON ws.warehouse_id=w.id
  WHERE (@includeInactive=1 OR w.is_active=1)
  GROUP BY w.id ORDER BY w.id
 `).all({includeInactive:includeInactive?1:0});
 return {warehouses};
}
function createWarehouse(payload={}){
 const name=String(payload.name||'').trim(),code=String(payload.code||'').trim().toUpperCase(),address=String(payload.address||'').trim();
 if(!name||name.length>120)throw new ValidationError('Warehouse name is required and must be 120 characters or fewer');
 if(!/^[A-Z0-9][A-Z0-9_-]{1,19}$/.test(code))throw new ValidationError('Warehouse code must be 2–20 letters, numbers, hyphens or underscores');
 if(address.length>500)throw new ValidationError('Warehouse address must be 500 characters or fewer');
 try{
  const result=db.prepare('INSERT INTO warehouses(name,code,address) VALUES(?,?,?)').run(name,code,address);
  return getWarehouseOrThrow(Number(result.lastInsertRowid));
 }catch(error){const mapped=mapDatabaseError(error,{unique:'Warehouse name or code already exists'});if(mapped)throw mapped;throw error}
}
function updateWarehouse(rawId,payload={}){
 const current=getWarehouseOrThrow(rawId);
 const name=payload.name===undefined?current.name:String(payload.name).trim();
 const address=payload.address===undefined?current.address:String(payload.address).trim();
 if(!name||name.length>120)throw new ValidationError('Warehouse name is required and must be 120 characters or fewer');
 if(address.length>500)throw new ValidationError('Warehouse address must be 500 characters or fewer');
 db.prepare('UPDATE warehouses SET name=?,address=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(name,address,current.id);
 return getWarehouseOrThrow(current.id);
}
function setWarehouseActive(rawId,active){
 const warehouse=getWarehouseOrThrow(rawId);
 if(typeof active!=='boolean')throw new ValidationError('active must be a boolean');
 if(!active){
  if(warehouse.id===1)throw new ConflictError('The Main Warehouse cannot be deactivated');
  const stock=db.prepare('SELECT COALESCE(SUM(quantity),0) AS units FROM warehouse_stock WHERE warehouse_id=?').get(warehouse.id).units;
  if(stock>0)throw new ConflictError('Move all stock out of this warehouse before deactivating it');
 }
 db.prepare('UPDATE warehouses SET is_active=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(active?1:0,warehouse.id);
 return getWarehouseOrThrow(warehouse.id);
}
function listWarehouseStock(rawId){
 const warehouse=getWarehouseOrThrow(rawId);
 const products=db.prepare(`
  SELECT ws.product_id,ws.quantity,p.sku,p.name,p.category,p.unit_price,
    (SELECT COUNT(*) FROM product_batches b WHERE b.product_id=ws.product_id AND b.warehouse_id=ws.warehouse_id AND b.quantity_available>0) AS active_batches
  FROM warehouse_stock ws JOIN products p ON p.id=ws.product_id
  WHERE ws.warehouse_id=? AND ws.quantity>0 ORDER BY p.name COLLATE NOCASE
 `).all(warehouse.id);
 return {warehouse,products,totalUnits:products.reduce((n,p)=>n+p.quantity,0)};
}
module.exports={getWarehouseOrThrow,listWarehouses,createWarehouse,updateWarehouse,setWarehouseActive,listWarehouseStock};
