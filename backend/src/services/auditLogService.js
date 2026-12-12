const db=require('../db');
const {ValidationError}=require('../utils/errors');
const REDACTED_KEYS=new Set(['password','password_hash','token','access_token','refresh_token','secret','authorization','api_key']);

function sanitize(value,depth=0){
 if(depth>5)return '[truncated]';
 if(Array.isArray(value))return value.slice(0,50).map(v=>sanitize(v,depth+1));
 if(value&&typeof value==='object'){
  const output={};
  for(const [key,item] of Object.entries(value).slice(0,80)){
   output[key]=REDACTED_KEYS.has(key.toLowerCase())?'[redacted]':sanitize(item,depth+1);
  }
  return output;
 }
 if(typeof value==='string')return value.length>1000?value.slice(0,1000)+'…':value;
 if(typeof value==='number'||typeof value==='boolean'||value===null)return value;
 return String(value);
}

function recordHttpAction(req,statusCode){
 const method=String(req.method||'').toUpperCase();
 if(!['POST','PUT','PATCH','DELETE'].includes(method))return null;
 const segments=String(req.originalUrl||req.path||'').split('?')[0].split('/').filter(Boolean);
 const entityType=segments[1]||'api';
 const entityId=req.params?.id||req.params?.productId||req.params?.purchaseOrderId||null;
 const serialized=JSON.stringify(sanitize(req.body||{}));
 const requestData=serialized.length>10000?JSON.stringify({truncated:true,preview:serialized.slice(0,9000)}):serialized;
 const action=method+' '+(req.baseUrl||'')+(req.route?.path||req.path||'');
 const result=db.prepare(`
  INSERT INTO audit_logs(user_id,actor_email,action,entity_type,entity_id,http_method,route,status_code,request_data)
  VALUES(?,?,?,?,?,?,?,?,?)
 `).run(req.user?.id||null,req.user?.email||'',action,entityType,String(entityId||''),method,
  String(req.originalUrl||req.path||'').slice(0,500),Number(statusCode)||0,requestData);
 return Number(result.lastInsertRowid);
}

function listAuditLogs(options={}){
 const page=Number(options.page??1),pageSize=Number(options.pageSize??25);
 if(!Number.isSafeInteger(page)||page<1)throw new ValidationError('page must be a positive integer');
 if(!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>100)throw new ValidationError('pageSize must be between 1 and 100');
 const conditions=[],params={};
 if(options.entity_type){conditions.push('entity_type=@entityType');params.entityType=String(options.entity_type).slice(0,80)}
 if(options.user_id!==undefined){const id=Number(options.user_id);if(!Number.isSafeInteger(id)||id<=0)throw new ValidationError('Invalid user_id');conditions.push('user_id=@userId');params.userId=id}
 if(options.action){conditions.push('action LIKE @action');params.action='%'+String(options.action).slice(0,100)+'%'}
 if(options.from){if(!/^\d{4}-\d{2}-\d{2}$/.test(options.from))throw new ValidationError('from must use YYYY-MM-DD');conditions.push('date(created_at)>=date(@from)');params.from=options.from}
 if(options.to){if(!/^\d{4}-\d{2}-\d{2}$/.test(options.to))throw new ValidationError('to must use YYYY-MM-DD');conditions.push('date(created_at)<=date(@to)');params.to=options.to}
 const where=conditions.length?'WHERE '+conditions.join(' AND '):'';
 const totalItems=db.prepare('SELECT COUNT(*) AS total FROM audit_logs '+where).get(params).total;
 const items=db.prepare('SELECT * FROM audit_logs '+where+' ORDER BY id DESC LIMIT @limit OFFSET @offset')
  .all({...params,limit:pageSize,offset:(page-1)*pageSize})
  .map(row=>({...row,request_data:JSON.parse(row.request_data||'{}')}));
 return {items,pagination:{page,pageSize,totalItems,totalPages:Math.ceil(totalItems/pageSize)}};
}
module.exports={sanitize,recordHttpAction,listAuditLogs};
