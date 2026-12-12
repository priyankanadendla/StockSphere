const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sanitize } = require('../src/services/auditLogService');

test('redacts sensitive keys recursively without changing safe values', () => {
  const input = {
    email: 'person@example.com',
    password: 'secret',
    nested: { access_token: 'token-value', label: 'safe' },
    items: [{ api_key: 'key-value', quantity: 4 }]
  };
  assert.deepEqual(sanitize(input), {
    email: 'person@example.com',
    password: '[redacted]',
    nested: { access_token: '[redacted]', label: 'safe' },
    items: [{ api_key: '[redacted]', quantity: 4 }]
  });
});

test('bounds deeply nested, oversized arrays, objects, and strings', () => {
  const deep = { a: { b: { c: { d: { e: { f: 'hidden' } } } } } };
  assert.equal(sanitize(deep).a.b.c.d.e.f, '[truncated]');
  assert.equal(sanitize(Array.from({ length: 60 }, (_, i) => i)).length, 50);
  assert.equal(Object.keys(sanitize(Object.fromEntries(Array.from({ length: 90 }, (_, i) => ['k' + i, i])))).length, 80);
  assert.equal(sanitize('x'.repeat(1001)).length, 1001); // 1000 characters plus truncation marker.
});