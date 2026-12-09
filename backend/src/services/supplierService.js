const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

function listSuppliers() {
  return db.prepare('SELECT * FROM suppliers ORDER BY name').all();
}

function getSupplierAnalytics(options = {}) {
  const search = String(options.search || '').trim().slice(0, 100);
  const sortColumns = {
    name: 's.name',
    products: 'product_count',
    stock: 'total_stock',
    inventory_value: 'inventory_value',
    movements: 'movement_count'
  };

  const sortBy = options.sortBy || 'inventory_value';
  if (!sortColumns[sortBy]) {
    throw new ValidationError('Invalid supplier analytics sort field');
  }

  const order = String(options.order || 'desc').toLowerCase();
  if (!['asc', 'desc'].includes(order)) {
    throw new ValidationError('Sort order must be asc or desc');
  }

  const params = {};
  const where = search
    ? 'WHERE s.name LIKE @search OR COALESCE(s.company, '') LIKE @search'
    : '';

  if (search) params.search = `%${search}%`;

  const suppliers = db.prepare(`
    SELECT
      s.id,
      s.name,
      s.company,
      s.email,
      s.phone,
      s.created_at,
      (SELECT COUNT(*) FROM products p WHERE p.supplier_id = s.id) AS product_count,
      (SELECT COALESCE(SUM(p.quantity), 0) FROM products p WHERE p.supplier_id = s.id) AS total_stock,
      (SELECT COALESCE(SUM(p.quantity * p.unit_price), 0) FROM products p WHERE p.supplier_id = s.id) AS inventory_value,
      (SELECT COUNT(*) FROM stock_movements sm
       JOIN products p ON p.id = sm.product_id WHERE p.supplier_id = s.id) AS movement_count,
      (SELECT COALESCE(SUM(CASE WHEN sm.change_amount > 0 THEN sm.change_amount ELSE 0 END), 0)
       FROM stock_movements sm JOIN products p ON p.id = sm.product_id
       WHERE p.supplier_id = s.id) AS stock_in,
      (SELECT COALESCE(SUM(CASE WHEN sm.change_amount < 0 THEN ABS(sm.change_amount) ELSE 0 END), 0)
       FROM stock_movements sm JOIN products p ON p.id = sm.product_id
       WHERE p.supplier_id = s.id) AS stock_out
    FROM suppliers s
    ${where}
    ORDER BY ${sortColumns[sortBy]} ${order.toUpperCase()}, s.id ASC
  `).all(params);

  const summary = db.prepare(`
    SELECT
      COUNT(*) AS total_suppliers,
      (SELECT COUNT(*) FROM products) AS total_products,
      (SELECT COALESCE(SUM(quantity), 0) FROM products) AS total_stock,
      (SELECT COALESCE(SUM(quantity * unit_price), 0) FROM products) AS inventory_value
    FROM suppliers
  `).get();

  return { suppliers, summary };
}

function createSupplier(payload = {}) {
  const { name, email = '', phone = '', company = '' } = payload;

  if (typeof name !== 'string' || !name.trim()) {
    throw new ValidationError('Supplier name is required');
  }

  const result = db.prepare(`
    INSERT INTO suppliers(name,email,phone,company)
    VALUES(?,?,?,?)
  `).run(name.trim(), email, phone, company);

  return db.prepare('SELECT * FROM suppliers WHERE id=?').get(result.lastInsertRowid);
}

function updateSupplier(rawId, payload = {}) {
  const old = db.prepare('SELECT * FROM suppliers WHERE id=?').get(Number(rawId));

  if (!old) throw new NotFoundError('Supplier not found');

  db.prepare(`
    UPDATE suppliers SET name=?,email=?,phone=?,company=? WHERE id=?
  `).run(
    payload.name ?? old.name,
    payload.email ?? old.email,
    payload.phone ?? old.phone,
    payload.company ?? old.company,
    old.id
  );

  return db.prepare('SELECT * FROM suppliers WHERE id=?').get(old.id);
}

function deleteSupplier(rawId) {
  const result = db.prepare('DELETE FROM suppliers WHERE id=?').run(Number(rawId));
  if (!result.changes) throw new NotFoundError('Supplier not found');
}

module.exports = {
  listSuppliers,
  getSupplierAnalytics,
  createSupplier,
  updateSupplier,
  deleteSupplier
};
