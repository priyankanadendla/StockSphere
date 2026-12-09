const service=require('../services/inventoryReportService');
function valuation(req,res){res.json(service.getInventoryValuation(req.query));}
function aging(req,res){res.json(service.getStockAging(req.query));}
module.exports={valuation,aging};
