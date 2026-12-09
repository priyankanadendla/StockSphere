const os=require('node:os');
const path=require('node:path');
process.env.DB_PATH=path.join(os.tmpdir(),`stocksphere-audit-logs-${process.pid}-${Date.now()}.db`);
const {test}=require('node:test');
const assert=require('node:assert/strict');
const audit=require('../src/services/auditLogService');
const db=require('../src/db');
const userId=Number(db.prepare('INSERT INTO users(name,email,password_hash) VALUES(?,?,?)').run('Audit Tester',`audit-${process.pid}@example.test`,'hash').lastInsertRowid);
const {ValidationError}=require('../src/utils/errors');

function record(overrides={}){const req={method:'POST',originalUrl:'/api/products/42/adjust?x=1',path:'/products/42/adjust',baseUrl:'/products',route:{path:'/:id/adjust'},params:{id:'42'},user:{id:userId,email:'audit@example.test'},body:{quantity:3,password:'secret',nested:{api_key:'hidden'}},...overrides};return audit.recordHttpAction(req,201)}
test('audit log records successful mutations and redacts credential-like fields',()=>{
 const id=record();
 const row=db.prepare('SELECT * FROM audit_logs WHERE id=?').get(id);
 assert.equal(row.http_method,'POST');
 assert.equal(row.entity_type,'products');
 assert.equal(row.entity_id,'42');
 const data=JSON.parse(row.request_data);
 assert.equal(data.quantity,3);
 assert.equal(data.password,'[redacted]');
 assert.equal(data.nested.api_key,'[redacted]');
});
test('audit log listing supports filters and pagination',()=>{
 record({method:'DELETE',originalUrl:'/api/suppliers/7',path:'/suppliers/7',baseUrl:'/suppliers',route:{path:'/:id'},params:{id:'7'},body:{}});
 const page=audit.listAuditLogs({entity_type:'suppliers',page:1,pageSize:10});
 assert.equal(page.items.length,1);
 assert.equal(page.items[0].entity_id,'7');
 assert.equal(page.pagination.totalItems,1);
 assert.throws(()=>audit.listAuditLogs({page:0}),ValidationError);
 assert.throws(()=>audit.listAuditLogs({pageSize:101}),ValidationError);
});
test('read operations are not written to the audit log',()=>{
 const before=db.prepare('SELECT COUNT(*) n FROM audit_logs').get().n;
 assert.equal(audit.recordHttpAction({method:'GET',path:'/products'},200),null);
 assert.equal(db.prepare('SELECT COUNT(*) n FROM audit_logs').get().n,before);
});
