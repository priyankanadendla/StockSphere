const service=require('../services/inter-warehouse-transfersService');
function list(req,res){res.json(service.list(req.query));}
function create(req,res){res.status(201).json({item:service.create(req.body||{},req.user?.id||null)});}
function updateStatus(req,res){res.json({item:service.updateStatus(req.params.id,req.body?.status,req.body?.notes)});}
module.exports={list,create,updateStatus};
