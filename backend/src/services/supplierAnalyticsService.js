const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
}

function listSupplierPerformance(options = {}) {
  const from = options.from || null;
  const to = options.to || null;
  if (from && !validDate(from)) throw new ValidationError('from must be a valid YYYY-MM-DD date');
  if (to && !validDate(to)) throw new ValidationError('to must be a valid YYYY-MM-DD date');
  if (from && to && from > to) throw new ValidationError('from must be on or before to');
  const supplierId = options.supplier_id === undefined ? null : Number(options.supplier_id);
  if (supplierId !== null && (!Number.isSafeInteger(supplierId) || supplierId <= 0)) throw new ValidationError('Invalid supplier_id');
  if (supplierId !== null && !db.prepare('SELECT id FROM suppliers WHERE id=?').get(supplierId)) throw new NotFoundError('Supplier not found');

  const rows = db.prepare(`
    SELECT s.id AS supplier_id,s.name,s.company,s.email,
      (SELECT COUNT(*) FROM purchase_orders po WHERE po.supplier_id=s.id
        AND (@from IS NULL OR date(po.order_date)>=date(@from))
        AND (@to IS NULL OR date(po.order_date)<=date(@to))) AS total_orders,
      (SELECT COUNT(*) FROM purchase_orders po WHERE po.supplier_id=s.id AND po.status='RECEIVED'
        AND (@from IS NULL OR date(po.order_date)>=date(@from))
        AND (@to IS NULL OR date(po.order_date)<=date(@to))) AS completed_orders,
      (SELECT COUNT(*) FROM purchase_orders po WHERE po.supplier_id=s.id AND po.status='CANCELLED'
        AND (@from IS NULL OR date(po.order_date)>=date(@from))
        AND (@to IS NULL OR date(po.order_date)<=date(@to))) AS cancelled_orders,
      (SELECT COALESCE(SUM(po.subtotal),0) FROM purchase_orders po WHERE po.supplier_id=s.id
        AND (@from IS NULL OR date(po.order_date)>=date(@from))
        AND (@to IS NULL OR date(po.order_date)<=date(@to))) AS ordered_value,
      (SELECT COALESCE(SUM(poi.quantity_ordered),0) FROM purchase_orders po
        JOIN purchase_order_items poi ON poi.purchase_order_id=po.id WHERE po.supplier_id=s.id
        AND (@from IS NULL OR date(po.order_date)>=date(@from))
        AND (@to IS NULL OR date(po.order_date)<=date(@to))) AS units_ordered,
      (SELECT COALESCE(SUM(poi.quantity_received),0) FROM purchase_orders po
        JOIN purchase_order_items poi ON poi.purchase_order_id=po.id WHERE po.supplier_id=s.id
        AND (@from IS NULL OR date(po.order_date)>=date(@from))
        AND (@to IS NULL OR date(po.order_date)<=date(@to))) AS units_received,
      (SELECT COALESCE(SUM(gri.quantity_received*gri.unit_cost),0) FROM goods_receipts gr
        JOIN goods_receipt_items gri ON gri.goods_receipt_id=gr.id
        JOIN purchase_orders po ON po.id=gr.purchase_order_id
        WHERE po.supplier_id=s.id
        AND (@from IS NULL OR date(po.order_date)>=date(@from))
        AND (@to IS NULL OR date(po.order_date)<=date(@to))) AS received_value,
      (SELECT COUNT(*) FROM purchase_orders po WHERE po.supplier_id=s.id AND po.status='RECEIVED'
        AND po.expected_date IS NOT NULL
        AND date((SELECT MAX(gr.received_at) FROM goods_receipts gr WHERE gr.purchase_order_id=po.id))<=date(po.expected_date)
        AND (@from IS NULL OR date(po.order_date)>=date(@from))
        AND (@to IS NULL OR date(po.order_date)<=date(@to))) AS on_time_orders,
      (SELECT COUNT(*) FROM purchase_orders po WHERE po.supplier_id=s.id AND po.status='RECEIVED'
        AND po.expected_date IS NOT NULL
        AND date((SELECT MAX(gr.received_at) FROM goods_receipts gr WHERE gr.purchase_order_id=po.id))>date(po.expected_date)
        AND (@from IS NULL OR date(po.order_date)>=date(@from))
        AND (@to IS NULL OR date(po.order_date)<=date(@to))) AS late_completed_orders,
      (SELECT COUNT(*) FROM purchase_orders po WHERE po.supplier_id=s.id
        AND po.status IN ('SENT','PARTIALLY_RECEIVED') AND po.expected_date IS NOT NULL
        AND date(po.expected_date)<date('now')
        AND (@from IS NULL OR date(po.order_date)>=date(@from))
        AND (@to IS NULL OR date(po.order_date)<=date(@to))) AS overdue_orders
    FROM suppliers s
    WHERE (@supplierId IS NULL OR s.id=@supplierId)
    ORDER BY s.name COLLATE NOCASE
  `).all({ from, to, supplierId });

  const suppliers = rows.map(row => ({
    ...row,
    fulfillment_rate: row.units_ordered ? Number((row.units_received / row.units_ordered * 100).toFixed(1)) : 0,
    on_time_rate: (row.on_time_orders + row.late_completed_orders)
      ? Number((row.on_time_orders / (row.on_time_orders + row.late_completed_orders) * 100).toFixed(1)) : null
  }));
  return {
    suppliers,
    filters: { from, to, supplier_id: supplierId },
    totals: suppliers.reduce((sum,row)=>({
      suppliers: sum.suppliers+1,
      total_orders: sum.total_orders+row.total_orders,
      completed_orders: sum.completed_orders+row.completed_orders,
      units_ordered: sum.units_ordered+row.units_ordered,
      units_received: sum.units_received+row.units_received,
      ordered_value: sum.ordered_value+row.ordered_value,
      received_value: sum.received_value+row.received_value,
      overdue_orders: sum.overdue_orders+row.overdue_orders
    }),{suppliers:0,total_orders:0,completed_orders:0,units_ordered:0,units_received:0,ordered_value:0,received_value:0,overdue_orders:0})
  };
}

module.exports = { listSupplierPerformance };
