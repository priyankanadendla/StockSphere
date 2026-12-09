const supplierService = require('../services/supplierService');

function listSuppliers(req, res) {
  res.json({ suppliers: supplierService.listSuppliers() });
}

function getSupplierAnalytics(req, res) {
  res.json(supplierService.getSupplierAnalytics(req.query));
}

function createSupplier(req, res) {
  const supplier = supplierService.createSupplier(req.body || {});
  res.status(201).json({ supplier });
}

function updateSupplier(req, res) {
  const supplier = supplierService.updateSupplier(req.params.id, req.body || {});
  res.json({ supplier });
}

function deleteSupplier(req, res) {
  supplierService.deleteSupplier(req.params.id);
  res.json({ message: 'Supplier deleted; linked products remain' });
}

module.exports = {
  listSuppliers,
  getSupplierAnalytics,
  createSupplier,
  updateSupplier,
  deleteSupplier
};
