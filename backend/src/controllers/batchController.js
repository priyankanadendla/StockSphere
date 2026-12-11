const batchService = require('../services/batchService');

function list(req,res){res.json(batchService.listBatches(req.query));}
function receive(req,res){res.status(201).json({batch:batchService.receiveBatch(req.body||{})});}
function issue(req,res){res.json({batch:batchService.issueBatch(req.params.id,req.body||{})});}
function dispose(req,res){res.json({batch:batchService.disposeBatch(req.params.id,req.body||{})});}
function issueFefo(req,res){res.json(batchService.issueProductQuantityFefo(req.body||{}));}
module.exports={list,receive,issue,dispose,issueFefo};
