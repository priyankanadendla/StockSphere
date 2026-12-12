const db=require('../db');
const {ValidationError,NotFoundError,ConflictError,mapDatabaseError}=require('../utils/errors');
const SYMBOLOGIES=['CODE128','EAN13','UPC_A','QR'];

function normalizeCode(raw,symbology){
 const code=String(raw||'').trim();
 if(code.length<3||code.length>128) throw new ValidationError('Barcode must contain between 3 and 128 characters');
 if(!SYMBOLOGIES.includes(symbology)) throw new ValidationError('Unsupported barcode symbology');
 if(symbology==='EAN13'){
  if(!/^\d{13}$/.test(code)) throw new ValidationError('EAN-13 codes must contain exactly 13 digits');
  const sum=code.slice(0,12).split('').reduce((n,d,i)=>n+Number(d)*(i%2===0?1:3),0);
  if((10-sum%10)%10!==Number(code[12])) throw new ValidationError('Invalid EAN-13 check digit');
 }
 if(symbology==='UPC_A'){
  if(!/^\d{12}$/.test(code)) throw new ValidationError('UPC-A codes must contain exactly 12 digits');
  const sum=code.slice(0,11).split('').reduce((n,d,i)=>n+Number(d)*(i%2===0?3:1),0);
  if((10-sum%10)%10!==Number(code[11])) throw new ValidationError('Invalid UPC-A check digit');
 }
 return code;
}
function getBarcodeOrThrow(rawId){
 const id=Number(rawId);
 if(!Number.isSafeInteger(id)||id<=0) throw new ValidationError('Invalid barcode ID');
 const row=db.prepare(`SELECT b.*,p.sku,p.name AS product_name,p.quantity,p.category
  FROM product_barcodes b JOIN products p ON p.id=b.product_id WHERE b.id=?`).get(id);
 if(!row) throw new NotFoundError('Barcode not found');
 return row;
}
function listBarcodes(options={}){
 const q=String(options.q||'').trim();
 const productId=options.product_id===undefined?null:Number(options.product_id);
 if(productId!==null&&(!Number.isSafeInteger(productId)||productId<=0)) throw new ValidationError('Invalid product_id');
 const rows=db.prepare(`SELECT b.*,p.sku,p.name AS product_name,p.quantity
  FROM product_barcodes b JOIN products p ON p.id=b.product_id
  WHERE (@productId IS NULL OR b.product_id=@productId)
    AND (@q='' OR b.code LIKE @pattern OR p.sku LIKE @pattern OR p.name LIKE @pattern)
  ORDER BY p.name COLLATE NOCASE,b.is_primary DESC,b.code`).all({productId,q,pattern:'%'+q+'%'});
 return {barcodes:rows};
}
function createBarcode(payload={}){
 const productId=Number(payload.product_id),symbology=String(payload.symbology||'').toUpperCase();
 if(!Number.isSafeInteger(productId)||productId<=0) throw new ValidationError('A valid product_id is required');
 if(!db.prepare('SELECT id FROM products WHERE id=?').get(productId)) throw new NotFoundError('Product not found');
 const code=normalizeCode(payload.code,symbology);
 const primary=payload.is_primary===true||payload.is_primary===1?1:0;
 const run=db.transaction(()=>{
  if(primary) db.prepare('UPDATE product_barcodes SET is_primary=0 WHERE product_id=?').run(productId);
  const result=db.prepare('INSERT INTO product_barcodes(product_id,code,symbology,is_primary) VALUES(?,?,?,?)').run(productId,code,symbology,primary);
  return Number(result.lastInsertRowid);
 });
 try{return getBarcodeOrThrow(run())}catch(error){const mapped=mapDatabaseError(error,{unique:'This barcode is already assigned or another primary barcode exists'});if(mapped)throw mapped;throw error}
}
function updateBarcode(rawId,payload={}){
 const current=getBarcodeOrThrow(rawId);
 const code=payload.code===undefined?current.code:normalizeCode(payload.code,String(payload.symbology||current.symbology).toUpperCase());
 const symbology=String(payload.symbology||current.symbology).toUpperCase();
 if(payload.code===undefined) normalizeCode(code,symbology);
 const primary=payload.is_primary===undefined?current.is_primary:(payload.is_primary===true||payload.is_primary===1?1:payload.is_primary===false||payload.is_primary===0?0:null);
 if(primary===null) throw new ValidationError('is_primary must be a boolean');
 const run=db.transaction(()=>{
  if(primary) db.prepare('UPDATE product_barcodes SET is_primary=0 WHERE product_id=? AND id<>?').run(current.product_id,current.id);
  db.prepare('UPDATE product_barcodes SET code=?,symbology=?,is_primary=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').run(code,symbology,primary,current.id);
 });
 try{run();return getBarcodeOrThrow(current.id)}catch(error){const mapped=mapDatabaseError(error,{unique:'This barcode is already assigned'});if(mapped)throw mapped;throw error}
}
function deleteBarcode(rawId){const current=getBarcodeOrThrow(rawId);db.prepare('DELETE FROM product_barcodes WHERE id=?').run(current.id);return {deleted:true,id:current.id}}
function lookupBarcode(rawCode){
 const code=String(rawCode||'').trim();
 if(!code) throw new ValidationError('Barcode value is required');
 const product=db.prepare(`SELECT p.*,b.code AS barcode,b.symbology,b.is_primary
  FROM product_barcodes b JOIN products p ON p.id=b.product_id WHERE b.code=?`).get(code);
 if(!product) throw new NotFoundError('No product is assigned to this barcode');
 return {product};
}
module.exports={SYMBOLOGIES,listBarcodes,getBarcodeOrThrow,createBarcode,updateBarcode,deleteBarcode,lookupBarcode};
