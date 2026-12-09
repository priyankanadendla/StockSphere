const service = require('../services/lowStockAlertService');
function list(req,res){res.json(service.listAlertData());}
function evaluate(req,res){res.json(service.evaluateLowStockAlerts());}
function create(req,res){res.status(201).json({rule:service.createRule(req.body||{})});}
function update(req,res){res.json({rule:service.updateRule(req.params.id,req.body||{})});}
function remove(req,res){res.json(service.deleteRule(req.params.id));}
function acknowledge(req,res){res.json({event:service.acknowledgeEvent(req.params.id)});}
module.exports={list,evaluate,create,update,remove,acknowledge};
