const dashboardService = require('../services/dashboardService');

function getDashboard(req, res) {
  const summary = dashboardService.getDashboardSummary();
  res.json(summary);
}

module.exports = {
  getDashboard
};
