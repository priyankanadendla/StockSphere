const os=require('node:os'),path=require('node:path');process.env.DB_PATH=path.join(os.tmpdir(),`ss-valuation-filter-${process.pid}-${Date.now()}.db`);
const {test}=require('node:test');const assert=require('node:assert/strict');const products=require('../src/services/productService');const suppliers=require('../src/services/supplierService');const reports=require('../src/services/inventoryReportService');
test('combines category and supplier filters without leaking unrelated products',()=>{
 const suffix=Date.now();const a=suppliers.createSupplier({name:`Filter supplier A ${suffix}`}),b=suppliers.createSupplier({name:`Filter supplier B ${suffix}`});
 const p1=products.createProduct({sku:`VF-A-${suffix}`,name:'Filter Alpha',category:'Filter Hardware',quantity:3,unit_price:10,supplier_id:a.id});
 products.createProduct({sku:`VF-B-${suffix}`,name:'Filter Beta',category:'Filter Hardware',quantity:5,unit_price:20,supplier_id:b.id});
 products.createProduct({sku:`VF-C-${suffix}`,name:'Filter Gamma',category:'Filter Office',quantity:2,unit_price:5,supplier_id:a.id});
 const result=reports.getInventoryValuation({category:'Filter Hardware',supplier_id:a.id});
 assert.deepEqual(result.products.map(x=>x.id),[p1.id]);assert.equal(result.totals.units,3);
 assert.equal(result.filters.category,'Filter Hardware');assert.equal(result.filters.supplier_id,a.id);
});
test('returns empty valuation totals when filters match no products',()=>{
 const result=reports.getInventoryValuation({category:'No such category '+Date.now()});assert.deepEqual(result.totals,{products:0,units:0,known_cost_units:0,unknown_cost_units:0,cost_value:0,retail_value:0});
});