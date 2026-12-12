const os = require('node:os');
const path = require('node:path');
process.env.DB_PATH = path.join(os.tmpdir(), `stocksphere-audit-filter-tests-${process.pid}-${Date.now()}.db`);

const { test } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const audit = require('../src/services/auditLogService');
const { ValidationError } = require('../src/utils/errors');

const userA = Number(db.prepare(
  'INSERT INTO users(name,email,password_hash) VALUES(?,?,?)'
).run('Audit Filter A', `audit-filter-a-${process.pid}@example.test`, 'hash').lastInsertRowid);
const userB = Number(db.prepare(
  'INSERT INTO users(name,email,password_hash) VALUES(?,?,?)'
).run('Audit Filter B', `audit-filter-b-${process.pid}@example.test`, 'hash').lastInsertRowid);

function insertLog({ userId = userA, actor = 'a@example.test', action = 'POST /products', entity = 'products', entityId = '1', date = '2026-12-01 10:00:00', status = 201 } = {}) {
  const result = db.prepare(`
    INSERT INTO audit_logs(user_id,actor_email,action,entity_type,entity_id,http_method,route,status_code,request_data,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?)
  `).run(userId, actor, action, entity, entityId, action.split(' ')[0], '/api/test', status, '{}', date);
  return Number(result.lastInsertRowid);
}

test('filters audit logs by actor, entity type and action text together', () => {
  const first = insertLog({ userId: userA, action: 'POST /products', entity: 'products', entityId: '10' });
  insertLog({ userId: userB, actor: 'b@example.test', action: 'DELETE /suppliers', entity: 'suppliers' });
  insertLog({ userId: userA, action: 'PATCH /products/10', entity: 'products', entityId: '10' });

  const result = audit.listAuditLogs({ user_id: userA, entity_type: 'products', action: 'PATCH' });
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].id, first + 2);
  assert.equal(result.items[0].entity_id, '10');
  assert.equal(result.pagination.totalItems, 1);
});

test('applies inclusive from and to date filters at day boundaries', () => {
  const before = insertLog({ entity: 'date-range', date: '2026-11-30 23:59:59' });
  const start = insertLog({ entity: 'date-range', date: '2026-12-01 00:00:00' });
  const end = insertLog({ entity: 'date-range', date: '2026-12-03 23:59:59' });
  insertLog({ entity: 'date-range', date: '2026-12-04 00:00:00' });

  const result = audit.listAuditLogs({ entity_type: 'date-range', from: '2026-12-01', to: '2026-12-03', pageSize: 10 });
  const ids = result.items.map(item => item.id);
  assert.deepEqual(ids, [end, start]);
  assert.equal(ids.includes(before), false);
  assert.equal(result.pagination.totalItems, 2);
});

test('returns stable newest-first pages and accurate pagination metadata', () => {
  const ids = [
    insertLog({ entity: 'pagination', entityId: 'page-1' }),
    insertLog({ entity: 'pagination', entityId: 'page-2' }),
    insertLog({ entity: 'pagination', entityId: 'page-3' }),
    insertLog({ entity: 'pagination', entityId: 'page-4' }),
    insertLog({ entity: 'pagination', entityId: 'page-5' })
  ];

  const first = audit.listAuditLogs({ entity_type: 'pagination', page: 1, pageSize: 2 });
  const second = audit.listAuditLogs({ entity_type: 'pagination', page: 2, pageSize: 2 });
  const last = audit.listAuditLogs({ entity_type: 'pagination', page: 3, pageSize: 2 });

  assert.deepEqual(first.items.map(item => item.id), ids.slice(-2).reverse());
  assert.deepEqual(second.items.map(item => item.id), ids.slice(1, 3).reverse());
  assert.deepEqual(last.items.map(item => item.id), ids.slice(0, 1));
  assert.deepEqual(first.pagination, { page: 1, pageSize: 2, totalItems: 5, totalPages: 3 });
  assert.equal(last.items.length, 1);
});

test('rejects malformed date filters and invalid user identifiers', () => {
  assert.throws(() => audit.listAuditLogs({ from: '12/01/2026' }), ValidationError);
  assert.throws(() => audit.listAuditLogs({ to: '2026-12' }), ValidationError);
  assert.throws(() => audit.listAuditLogs({ user_id: 'not-a-user' }), ValidationError);
  assert.throws(() => audit.listAuditLogs({ user_id: 0 }), ValidationError);
});