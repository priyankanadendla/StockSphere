const service=require('../services/auditLogService');
function list(req,res){res.json(service.listAuditLogs(req.query));}
module.exports={list};
