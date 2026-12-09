const service = require('../services/purchaseOrderService');
function list(req,res){res.json(service.listPurchaseOrders(req.query));}
function get(req,res){res.json({purchaseOrder:service.getOrderOrThrow(req.params.id)});}
function create(req,res){res.status(201).json({purchaseOrder:service.createPurchaseOrder(req.body||{})});}
function update(req,res){res.json({purchaseOrder:service.updateDraftPurchaseOrder(req.params.id,req.body||{})});}
function submit(req,res){res.json({purchaseOrder:service.submitPurchaseOrder(req.params.id)});}
function cancel(req,res){res.json({purchaseOrder:service.cancelPurchaseOrder(req.params.id)});}
module.exports={list,get,create,update,submit,cancel};
