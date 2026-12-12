const auditLogService=require('../services/auditLogService');
function auditLogger(req,res,next){
 if(!['POST','PUT','PATCH','DELETE'].includes(String(req.method).toUpperCase()))return next();
 res.on('finish',()=>{
  if(res.statusCode<200||res.statusCode>=400)return;
  try{auditLogService.recordHttpAction(req,res.statusCode)}catch(error){
   // Audit failures must not crash an already completed API response.
   process.stderr.write('Audit log write failed: '+error.message+'\n');
  }
 });
 return next();
}
module.exports=auditLogger;
