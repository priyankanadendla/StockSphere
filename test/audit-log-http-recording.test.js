const os=require('node:os'),path=require('node:path');process.env.DB_PATH=path.join(os.tmpdir(),`ss-audit-http-${process.pid}-${Date.now()}.db`);
const {test}=require('node:test');const assert=require('node:assert/strict');const db=require('../src/db');const audit=require('../src/services/auditLogService');
test('records mutation metadata while ignoring read-only requests',()=>{
 const id=audit.recordHttpAction({method:'GET',originalUrl:'/api/products'},200);assert.equal(id,null);
 const created=audit.recordHttpAction({method:'POST',originalUrl:'/api/products?x=1',baseUrl:'/api/products',route:{path:'/'},path:'/',body:{name:'Widget',password:'secret'},user:{id:1,email:'actor@example.test'}},201);
 const row=db.prepare('SELECT * FROM audit_logs WHERE id=?').get(created);
 assert.equal(row.http_method,'POST');assert.equal(row.status_code,201);assert.equal(row.actor_email,'actor@example.test');
 assert.equal(row.entity_type,'products');assert.equal(row.request_data.includes('secret'),false);assert.equal(JSON.parse(row.request_data).password,'[redacted]');
});
test('records update and delete actions with bounded route data',()=>{
 for(const method of ['PUT','PATCH','DELETE']){const id=audit.recordHttpAction({method,originalUrl:'/api/products/42',params:{id:42},body:{note:'change'}},204);const row=db.prepare('SELECT * FROM audit_logs WHERE id=?').get(id);assert.equal(row.http_method,method);assert.equal(row.entity_id,'42');}
});