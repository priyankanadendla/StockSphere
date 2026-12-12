const { ValidationError, mapDatabaseError } = require('../utils/errors');
const batchStockLedger = require('./batchStockLedger');

const ALLOWED_COLUMNS = new Set([
  'sku', 'name', 'category', 'description', 'quantity',
  'reorder_level', 'unit_price', 'supplier_id'
]);
const MAX_ROWS = 1000;

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field.length === 0) {
      quoted = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field);
      if (row.some((value) => value.trim() !== '')) rows.push(row);
      row = [];
      field = '';
    } else {
      field += char;
    }
  }

  if (quoted) throw new ValidationError('CSV contains an unterminated quoted field');
  row.push(field);
  if (row.some((value) => value.trim() !== '')) rows.push(row);
  return rows;
}

function parseNumber(value, field, rowNumber, fallback, integer = false) {
  if (value === undefined || value.trim() === '') return fallback;
  const number = Number(value.trim());
  if (!Number.isFinite(number) || number < 0 || (integer && !Number.isInteger(number))) {
    throw new Error(`Row ${rowNumber}: ${field} must be a non-negative ${integer ? 'whole number' : 'number'}`);
  }
  return number;
}

function importProductsCsv(csvText) {
  if (typeof csvText !== 'string' || !csvText.trim()) {
    throw new ValidationError('Provide CSV content to import');
  }
  if (Buffer.byteLength(csvText, 'utf8') > 1024 * 1024) {
    throw new ValidationError('CSV file must be 1 MB or smaller');
  }

  const rows = parseCsv(csvText);
  if (rows.length < 2) throw new ValidationError('CSV must include a header and at least one product row');
  if (rows.length - 1 > MAX_ROWS) throw new ValidationError(`CSV cannot contain more than ${MAX_ROWS} product rows`);

  const headers = rows[0].map((header) => header.replace(/^\uFEFF/, '').trim().toLowerCase());
  if (new Set(headers).size !== headers.length) throw new ValidationError('CSV contains duplicate column headers');
  const unknown = headers.filter((header) => !ALLOWED_COLUMNS.has(header));
  if (unknown.length) throw new ValidationError(`Unsupported CSV column(s): ${unknown.join(', ')}`);
  if (!headers.includes('sku') || !headers.includes('name')) {
    throw new ValidationError('CSV must include sku and name columns');
  }

  const accepted = [];
  const rejected = [];
  const seenSkus = new Set();

  rows.slice(1).forEach((values, index) => {
    const rowNumber = index + 2;
    const record = Object.fromEntries(headers.map((header, column) => [header, String(values[column] ?? '').trim()]));
    try {
      if (values.length > headers.length && values.slice(headers.length).some((value) => value.trim())) {
        throw new Error(`Row ${rowNumber}: contains more values than the header`);
      }
      const sku = record.sku || '';
      const name = record.name || '';
      if (!sku || !name) throw new Error(`Row ${rowNumber}: sku and name are required`);
      if (sku.length > 80 || name.length > 160) throw new Error(`Row ${rowNumber}: sku or name exceeds its maximum length`);
      if (seenSkus.has(sku)) throw new Error(`Row ${rowNumber}: duplicate SKU in this file (${sku})`);
      const quantity = parseNumber(record.quantity, 'quantity', rowNumber, 0, true);
      const reorderLevel = parseNumber(record.reorder_level, 'reorder_level', rowNumber, 5, true);
      const unitPrice = parseNumber(record.unit_price, 'unit_price', rowNumber, 0);
      const supplierId = record.supplier_id ? parseNumber(record.supplier_id, 'supplier_id', rowNumber, null, true) : null;
      if (supplierId !== null && (!Number.isInteger(supplierId) || supplierId < 1)) {
        throw new Error(`Row ${rowNumber}: supplier_id must be a positive whole number`);
      }
      if ((record.category || 'General').length > 100) throw new Error(`Row ${rowNumber}: category exceeds 100 characters`);
      if ((record.description || '').length > 2000) throw new Error(`Row ${rowNumber}: description exceeds 2000 characters`);
      seenSkus.add(sku);
      accepted.push({
        rowNumber, sku, name,
        category: record.category || 'General',
        description: record.description || '',
        quantity, reorderLevel, unitPrice, supplierId
      });
    } catch (error) {
      rejected.push({ row: rowNumber, reason: error.message });
    }
  });

  const importTransaction = require('../db').transaction(() => {
    const insertProduct = require('../db').prepare(`
      INSERT INTO products(sku,name,category,description,quantity,reorder_level,unit_price,supplier_id)
      VALUES(?,?,?,?,?,?,?,?)
    `);
    const insertMovement = require('../db').prepare(`
      INSERT INTO stock_movements(product_id,change_amount,reason,note)
      VALUES(?,?,?,?)
    `);
    const checkSku = require('../db').prepare('SELECT 1 FROM products WHERE sku=?');
    const checkSupplier = require('../db').prepare('SELECT 1 FROM suppliers WHERE id=?');
    const imported = [];

    for (const item of accepted) {
      if (checkSku.get(item.sku)) {
        rejected.push({ row: item.rowNumber, reason: `SKU already exists (${item.sku})` });
        continue;
      }
      if (item.supplierId !== null && !checkSupplier.get(item.supplierId)) {
        rejected.push({ row: item.rowNumber, reason: `Supplier does not exist (${item.supplierId})` });
        continue;
      }
      const result = insertProduct.run(
        item.sku, item.name, item.category, item.description,
        item.quantity, item.reorderLevel, item.unitPrice, item.supplierId
      );
      if (item.quantity > 0) {
        batchStockLedger.recordStockIncrease(Number(result.lastInsertRowid), item.quantity, 'LEGACY-CSV');
        insertMovement.run(result.lastInsertRowid, item.quantity, 'Initial stock', 'Imported from CSV');
      }
      imported.push({ row: item.rowNumber, id: Number(result.lastInsertRowid), sku: item.sku });
    }
    return imported;
  });

  try {
    const imported = importTransaction();
    return {
      importedCount: imported.length,
      skippedCount: rejected.length,
      imported,
      skipped: rejected
    };
  } catch (error) {
    const mapped = mapDatabaseError(error, { unique: 'A product SKU already exists', foreignKey: 'A supplier does not exist' });
    if (mapped) throw mapped;
    throw error;
  }
}

module.exports = { importProductsCsv };
