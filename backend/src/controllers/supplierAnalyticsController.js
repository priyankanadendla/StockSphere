const service = require('../services/supplierAnalyticsService');
function list(req,res){res.json(service.listSupplierPerformance(req.query));}
module.exports={list};
