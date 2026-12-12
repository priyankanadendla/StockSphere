const reportService = require('../services/reportService');
const { toCsv } = require('../utils/csv');

function getInventoryReport(req, res) {
  res.json(reportService.getInventoryReport());
}

function getInventoryCsv(req, res) {
  const report = reportService.getInventoryReport();
  const csv = toCsv(reportService.getInventoryExportRows(), [
    { key: 'sku', label: 'SKU' },
    { key: 'name', label: 'Product' },
    { key: 'category', label: 'Category' },
    { key: 'quantity', label: 'Quantity' },
    { key: 'unit_price', label: 'Unit Price' },
    { key: 'stock_value', label: 'Stock Value' },
    { key: 'reorder_level', label: 'Reorder Level' },
    { key: 'supplier_name', label: 'Supplier' },
    { key: 'created_at', label: 'Created At' },
    { key: 'updated_at', label: 'Updated At' }
  ]);

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="stocksphere-inventory.csv"');
  res.send(csv);
}

function getReorderReport(req, res) {
  res.json(reportService.getReorderReport(req.query));
}

function getStockForecast(req, res) {
  res.json(reportService.getStockForecast(req.query));
}

function getMovementTrend(req, res) {
  res.json(reportService.getMovementTrend(req.query));
}

module.exports = {
  getInventoryReport,
  getInventoryCsv,
  getReorderReport,
  getMovementTrend,
  getStockForecast
};
