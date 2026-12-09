const { ValidationError } = require('../utils/errors');
const productCsvImportService = require('../services/productCsvImportService');

function importProducts(req, res) {
  const csvText = req.body?.csvText;
  if (typeof csvText !== 'string') {
    throw new ValidationError('csvText must be provided as a string');
  }
  const result = productCsvImportService.importProductsCsv(csvText);
  res.status(200).json({ message: 'CSV import processed', ...result });
}

module.exports = { importProducts };
