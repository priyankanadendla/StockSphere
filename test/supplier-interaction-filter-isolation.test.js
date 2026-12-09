const os=require('node:os'),path=require('node:path');process.env.DB_PATH=path.join(os.tmpdir(),`ss-interaction-filter-${process.pid}-${Date.now()}.db`);
const {test}=require('node:test');const assert=require('node:assert/strict');const suppliers=require('../src/services/supplierService');const interactions=require('../src/services/supplierInteractionsService');
test('supplier-specific interaction listing excludes other suppliers',()=>{
 const suffix=Date.now(),a=suppliers.createSupplier({name:'Interaction A '+suffix}),b=suppliers.createSupplier({name:'Interaction B '+suffix});
 const first=interactions.create({supplier_id:a.id,interaction_type:'CALL',subject:'A call'}),second=interactions.create({supplier_id:b.id,interaction_type:'EMAIL',subject:'B email'});
 const result=interactions.list(a.id).interactions;assert.equal(result.length,1);assert.equal(result[0].id,first.id);assert.notEqual(result[0].id,second.id);assert.equal(result[0].supplier_name,a.name);
});