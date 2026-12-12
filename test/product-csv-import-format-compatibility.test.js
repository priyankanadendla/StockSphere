const os=require('node:os'),path=require('node:path');process.env.DB_PATH=path.join(os.tmpdir(),`ss-csv-format-${process.pid}-${Date.now()}.db`);
const {test}=require('node:test');const assert=require('node:assert/strict');const db=require('../src/db');const {importProductsCsv}=require('../src/services/productCsvImportService');
test('imports UTF-8 BOM headers and Windows CRLF rows',()=>{
 const suffix=Date.now();const csv='\uFEFFsku,name,category,quantity,reorder_level,unit_price\r\n'+`FMT-${suffix},Format Widget,Tools,4,2,12.5\r\n`;
 const result=importProductsCsv(csv);assert.equal(result.importedCount,1);assert.equal(result.skippedCount,0);
 const row=db.prepare('SELECT * FROM products WHERE sku=?').get(`FMT-${suffix}`);assert.equal(row.name,'Format Widget');assert.equal(row.quantity,4);
});
test('preserves escaped quotes inside quoted CSV fields',()=>{
 const suffix=Date.now();const result=importProductsCsv('sku,name,description\n'+`Q-${suffix},"Widget ""XL""","Says ""hello"""\n`);
 assert.equal(result.importedCount,1);const row=db.prepare('SELECT * FROM products WHERE sku=?').get(`Q-${suffix}`);
 assert.equal(row.name,'Widget "XL"');assert.equal(row.description,'Says "hello"');
});