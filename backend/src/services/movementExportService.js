const movementService = require('./movementService');
const { ValidationError } = require('../utils/errors');

const MAX_EXPORT_ROWS = 10000;
const COLUMNS = [
  ['id', 'Movement ID'],
  ['product_id', 'Product ID'],
  ['product_name', 'Product'],
  ['sku', 'SKU'],
  ['movement_type', 'Type'],
  ['change_amount', 'Quantity Change'],
  ['reason', 'Reason'],
  ['note', 'Note'],
  ['created_at', 'Created At']
];

function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  // Prevent spreadsheet formula execution for untrusted text fields.
  if (/^[\s]*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

function exportMovements(options = {}) {
  const firstPage = movementService.listMovements({ ...options, page: 1, limit: 100 });
  if (firstPage.pagination.total > MAX_EXPORT_ROWS) {
    throw new ValidationError('Export is limited to ' + MAX_EXPORT_ROWS + ' rows; narrow the date range or filters');
  }

  const rows = [...firstPage.movements];
  for (let page = 2; page <= firstPage.pagination.totalPages; page += 1) {
    const result = movementService.listMovements({ ...options, page, limit: 100 });
    rows.push(...result.movements);
  }

  const lines = [
    COLUMNS.map(([, heading]) => csvCell(heading)).join(','),
    ...rows.map((row) => COLUMNS.map(([key]) => csvCell(row[key])).join(','))
  ];
  return { csv: '\uFEFF' + lines.join('\r\n'), count: rows.length };
}

module.exports = { exportMovements, MAX_EXPORT_ROWS };
