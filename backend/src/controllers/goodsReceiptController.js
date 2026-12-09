const service = require('../services/goodsReceiptService');
function list(req,res){res.json(service.listGoodsReceipts(req.query));}
function get(req,res){res.json({goodsReceipt:service.getReceiptOrThrow(req.params.id)});}
function receive(req,res){res.status(201).json({goodsReceipt:service.receiveAgainstPurchaseOrder(req.params.purchaseOrderId,req.body||{},req.user?.id)});}
module.exports={list,get,receive};
