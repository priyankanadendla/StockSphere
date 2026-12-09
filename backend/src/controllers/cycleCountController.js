const cycleCountService = require('../services/cycleCountService');

function list(req, res) {
  res.json({ cycleCounts: cycleCountService.listCycleCounts() });
}
function get(req, res) {
  res.json({ cycleCount: cycleCountService.getCycleCount(req.params.id) });
}
function create(req, res) {
  const cycleCount = cycleCountService.createCycleCount(req.body || {}, req.user?.id);
  res.status(201).json({ cycleCount });
}
function record(req, res) {
  res.json({ cycleCount: cycleCountService.recordCounts(req.params.id, req.body || {}) });
}
function reconcile(req, res) {
  res.json({ cycleCount: cycleCountService.reconcileCycleCount(req.params.id) });
}
function cancel(req, res) {
  res.json({ cycleCount: cycleCountService.cancelCycleCount(req.params.id) });
}
module.exports = { list, get, create, record, reconcile, cancel };
