const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

const STATUSES = ['PENDING', 'DISPATCHED', 'RECEIVED', 'CANCELLED'];
const DEFAULT_LIMIT = 100;

function positiveId(value, field) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw new ValidationError(field + ' must be a positive whole number');
  return id;
}
function dateFilter(value, field) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new ValidationError(field + ' must be a valid YYYY-MM-DD date');
  }
  return value;
}
function getWarehouseTransferPerformance(options = {}) {
  const from = dateFilter(options.from, 'from');
  const to = dateFilter(options.to, 'to');
  if (from && to && from > to) throw new ValidationError('from must be on or before to');
  const status = String(options.status || '').toUpperCase();
  if (status && !STATUSES.includes(status)) throw new ValidationError('Invalid transfer status');
  const sourceId = options.source_warehouse_id === undefined ? null : positiveId(options.source_warehouse_id, 'source_warehouse_id');
  const destinationId = options.destination_warehouse_id === undefined ? null : positiveId(options.destination_warehouse_id, 'destination_warehouse_id');
  const productId = options.product_id === undefined ? null : positiveId(options.product_id, 'product_id');
  for (const [id, table, label] of [[sourceId, 'warehouses', 'Source warehouse'], [destinationId, 'warehouses', 'Destination warehouse'], [productId, 'products', 'Product']]) {
    if (id !== null && !db.prepare('SELECT id FROM ' + table + ' WHERE id=?').get(id)) throw new NotFoundError(label + ' not found');
  }
  const limit = options.limit === undefined ? DEFAULT_LIMIT : Number(options.limit);
  const offset = options.offset === undefined ? 0 : Number(options.offset);
  const agingDays = options.aging_days === undefined ? 3 : Number(options.aging_days);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 500) throw new ValidationError('limit must be between 1 and 500');
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) throw new ValidationError('offset must be between 0 and 1000000');
  if (!Number.isSafeInteger(agingDays) || agingDays < 1 || agingDays > 365) throw new ValidationError('aging_days must be between 1 and 365');

  const conditions = [];
  const params = { from, to, status, sourceId, destinationId, productId };
  if (status) conditions.push('t.status=@status');
  if (sourceId !== null) conditions.push('t.source_warehouse_id=@sourceId');
  if (destinationId !== null) conditions.push('t.destination_warehouse_id=@destinationId');
  if (productId !== null) conditions.push('t.product_id=@productId');
  if (from) conditions.push('date(t.created_at)>=date(@from)');
  if (to) conditions.push('date(t.created_at)<=date(@to)');
  const where = conditions.length ? 'WHERE ' + conditions.join(' AND ') : '';

  const rows = db.prepare(
    'SELECT t.*,src.name AS source_warehouse_name,src.code AS source_warehouse_code,' +
    'dst.name AS destination_warehouse_name,dst.code AS destination_warehouse_code,' +
    'p.sku,p.name AS product_name,p.category,' +
    'ROUND(julianday(t.updated_at)-julianday(t.created_at),2) AS recorded_duration_days,' +
    'ROUND(julianday(\'now\')-julianday(t.created_at),2) AS age_days ' +
    'FROM warehouse_transfers t ' +
    'JOIN warehouses src ON src.id=t.source_warehouse_id ' +
    'JOIN warehouses dst ON dst.id=t.destination_warehouse_id ' +
    'JOIN products p ON p.id=t.product_id ' + where +
    ' ORDER BY t.created_at DESC,t.id DESC'
  ).all(params);

  const transfers = rows.map((row) => ({
    ...row,
    duration_days: row.status === 'RECEIVED' ? row.recorded_duration_days : null,
    is_aging: ['PENDING', 'DISPATCHED'].includes(row.status) && row.age_days >= agingDays,
    performance_status: row.status === 'RECEIVED' ? 'COMPLETED'
      : ['PENDING', 'DISPATCHED'].includes(row.status) && row.age_days >= agingDays ? 'AGING'
        : row.status
  }));
  const completed = transfers.filter((row) => row.status === 'RECEIVED' && row.recorded_duration_days !== null);
  const averageDuration = completed.length
    ? Number((completed.reduce((sum, row) => sum + row.recorded_duration_days, 0) / completed.length).toFixed(2)) : null;

  const routeMap = new Map();
  for (const transfer of transfers) {
    const key = transfer.source_warehouse_id + ':' + transfer.destination_warehouse_id;
    if (!routeMap.has(key)) routeMap.set(key, {
      source_warehouse_id: transfer.source_warehouse_id,
      source_warehouse_name: transfer.source_warehouse_name,
      destination_warehouse_id: transfer.destination_warehouse_id,
      destination_warehouse_name: transfer.destination_warehouse_name,
      transfer_count: 0, total_units: 0, received_units: 0, aging_transfers: 0
    });
    const route = routeMap.get(key);
    route.transfer_count += 1;
    route.total_units += transfer.quantity;
    if (transfer.status === 'RECEIVED') route.received_units += transfer.quantity;
    if (transfer.is_aging) route.aging_transfers += 1;
  }
  const routes = [...routeMap.values()].sort((a, b) => b.total_units - a.total_units);

  const summary = transfers.reduce((result, transfer) => {
    result.total_transfers += 1;
    result.total_units += transfer.quantity;
    result[transfer.status.toLowerCase()] += 1;
    if (transfer.is_aging) result.aging_transfers += 1;
    if (transfer.status === 'RECEIVED') result.received_units += transfer.quantity;
    return result;
  }, {
    total_transfers: 0, total_units: 0, received_units: 0,
    pending: 0, dispatched: 0, received: 0, cancelled: 0,
    aging_transfers: 0
  });
  summary.average_recorded_completion_days = averageDuration;
  summary.completion_rate_percent = summary.total_transfers
    ? Number((summary.received / summary.total_transfers * 100).toFixed(1)) : 0;

  return {
    transfers: transfers.slice(offset, offset + limit),
    routes,
    summary,
    filters: { from, to, status: status || null, source_warehouse_id: sourceId, destination_warehouse_id: destinationId, product_id: productId, aging_days: agingDays },
    pagination: { limit, offset, returned: Math.min(limit, Math.max(0, transfers.length - offset)), total: transfers.length },
    methodology: 'Transfer age is measured from created_at. For RECEIVED records, duration is created_at to updated_at because the existing transfer schema stores no dedicated dispatch or receipt timestamps. Treat duration as a recorded workflow interval, not a precise transit-time measure.'
  };
}
module.exports = { getWarehouseTransferPerformance };
