const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret-key-with-at-least-32-characters';

const auth = require('../src/middleware/auth');
const secret = process.env.JWT_SECRET;

function runAuth(token) {
  const req = {
    headers: token ? { authorization: `Bearer ${token}` } : {}
  };

  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(data) {
      this.body = data;
      return this;
    }
  };

  let nextCalled = false;

  auth(req, res, () => {
    nextCalled = true;
  });

  return { req, res, nextCalled };
}

test('valid token is accepted', () => {
  const token = jwt.sign(
    { id: 1, email: 'admin@example.com', role: 'ADMIN' },
    secret,
    { algorithm: 'HS256', expiresIn: '1h' }
  );

  const result = runAuth(token);

  assert.equal(result.nextCalled, true);
  assert.equal(result.req.user.id, 1);
  assert.equal(result.req.user.role, 'ADMIN');
});

test('missing token is rejected', () => {
  const result = runAuth(null);

  assert.equal(result.res.statusCode, 401);
  assert.equal(result.nextCalled, false);
});

test('invalid token is rejected', () => {
  const result = runAuth('invalid.token.value');

  assert.equal(result.res.statusCode, 401);
  assert.equal(result.nextCalled, false);
});

test('token with invalid user ID is rejected', () => {
  const token = jwt.sign(
    { id: -1, email: 'admin@example.com', role: 'ADMIN' },
    secret
  );

  const result = runAuth(token);

  assert.equal(result.res.statusCode, 401);
  assert.equal(result.nextCalled, false);
});

test('token signed with wrong algorithm is rejected', () => {
  const token = jwt.sign(
    { id: 1, email: 'admin@example.com', role: 'ADMIN' },
    secret,
    { algorithm: 'HS384' }
  );

  const result = runAuth(token);

  assert.equal(result.res.statusCode, 401);
  assert.equal(result.nextCalled, false);
});
