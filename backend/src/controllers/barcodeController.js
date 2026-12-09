const service=require('../services/barcodeService');
function list(req,res){res.json(service.listBarcodes(req.query));}
function lookup(req,res){res.json(service.lookupBarcode(req.params.code));}
function create(req,res){res.status(201).json({barcode:service.createBarcode(req.body||{})});}
function update(req,res){res.json({barcode:service.updateBarcode(req.params.id,req.body||{})});}
function remove(req,res){res.json(service.deleteBarcode(req.params.id));}
module.exports={list,lookup,create,update,remove};
