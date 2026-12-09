const db = require('../db');
const { ValidationError, NotFoundError } = require('../utils/errors');

function listSuppliers() {
  return db.prepare('SELECT * FROM suppliers ORDER BY name').all();
}

function createSupplier(payload = {}) {
  const {
    name,
    email = '',
    phone = '',
    company = ''
  } = payload;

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

  if (!old) {
    throw new NotFoundError('Supplier not found');
  }

  db.prepare(`
    UPDATE suppliers
    SET name=?,email=?,phone=?,company=?
    WHERE id=?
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

  if (!result.changes) {
    throw new NotFoundError('Supplier not found');
  }
}

module.exports = {
  listSuppliers,
  createSupplier,
  updateSupplier,
  deleteSupplier
};
