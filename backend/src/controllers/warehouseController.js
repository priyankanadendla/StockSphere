const service=require('../services/warehouseService');
function list(req,res){res.json(service.listWarehouses(req.query));}
function create(req,res){res.status(201).json({warehouse:service.createWarehouse(req.body||{})});}
function update(req,res){res.json({warehouse:service.updateWarehouse(req.params.id,req.body||{})});}
function setActive(req,res){res.json({warehouse:service.setWarehouseActive(req.params.id,req.body?.active)});}
function stock(req,res){res.json(service.listWarehouseStock(req.params.id));}
module.exports={list,create,update,setActive,stock};
