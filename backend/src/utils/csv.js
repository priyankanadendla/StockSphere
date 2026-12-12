function escapeCsvCell(value) {
  if (value === null || value === undefined) return '';
  let text = String(value);

  // Spreadsheet applications may interpret cells beginning with these
  // characters as formulas. Prefix an apostrophe before quoting the value.
  if (/^[\s]*[=+\-@]/.test(text)) {
    text = \`'\${text}\`;
  }

  return \`"\${text.replace(/"/g, '""')}"\`;
}

function toCsv(rows, columns) {
  if (!Array.isArray(rows) || !Array.isArray(columns)) {
    throw new TypeError('rows and columns must be arrays');
  }

  const header = columns.map((column) => escapeCsvCell(column.label));
  const records = rows.map((row) => columns.map((column) => {
    const value = typeof column.value === 'function'
      ? column.value(row)
      : row[column.key];
    return escapeCsvCell(value);
  }));

  return [header, ...records].map((record) => record.join(',')).join('\r\n');
}

module.exports = { escapeCsvCell, toCsv };
