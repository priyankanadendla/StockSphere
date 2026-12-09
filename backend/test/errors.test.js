const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { PassThrough } = require('node:stream');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret-key-with-at-least-32-characters';

const createApp = require('../src/app');
const db = require('../src/db');
const { seedDatabase } = require('../src/db/seed');
seedDatabase(db);
const asyncHandler = require('../src/utils/asyncHandler');
const {
  AppError,
  ValidationError,
  AuthenticationError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
  mapDatabaseError
} = require('../src/utils/errors');
const { errorHandler } = require('../src/middleware/errorHandler');

function invokeApp(app, method, url, headers = {}, rawBody = null) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = Object.fromEntries(
      Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])
    );

    const res = new http.ServerResponse(req);
    const chunks = [];

    res.write = (chunk) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      return true;
    };

    res.end = (chunk) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      let parsed = raw;
      try {
        parsed = raw ? JSON.parse(raw) : null;
      } catch {
        // leave raw string
      }
      resolve({ status: res.statusCode, body: parsed });
      return res;
    };

    const payload = rawBody !== null
      ? (typeof rawBody === 'string' ? rawBody : JSON.stringify(rawBody))
      : null;

    if (payload !== null) {
      if (!req.headers['content-type']) {
        req.headers['content-type'] = 'application/json';
      }
      req.headers['content-length'] = String(Buffer.byteLength(payload));
    }

    res.on('error', reject);
    app(req, res);

    setImmediate(() => {
      if (payload !== null) {
        req.push(payload);
      }
      req.push(null);
    });
  });
}

function makeAdminToken() {
  return jwt.sign(
    { id: 1, email: 'admin@stocksphere.local', role: 'ADMIN' },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' }
  );
}

test('AppError subclasses expose expected status codes and operational flag', () => {
  assert.equal(new ValidationError('bad input').statusCode, 400);
  assert.equal(new AuthenticationError().statusCode, 401);
  assert.equal(new ForbiddenError().statusCode, 403);
  assert.equal(new NotFoundError().statusCode, 404);
  assert.equal(new ConflictError().statusCode, 409);
  assert.equal(new AppError('oops', 503).isOperational, true);
});

test('mapDatabaseError translates SQLite constraint errors into AppErrors', () => {
  const unique = mapDatabaseError(
    { code: 'SQLITE_CONSTRAINT_UNIQUE', message: 'UNIQUE constraint failed: products.sku' },
    { unique: 'SKU already exists' }
  );
  assert.ok(unique instanceof ConflictError);
  assert.equal(unique.statusCode, 409);
  assert.equal(unique.message, 'SKU already exists');

  const fk = mapDatabaseError(
    { code: 'SQLITE_CONSTRAINT_FOREIGNKEY', message: 'FOREIGN KEY constraint failed' }
  );
  assert.ok(fk instanceof ValidationError);
  assert.equal(fk.statusCode, 400);

  const check = mapDatabaseError(
    { code: 'SQLITE_CONSTRAINT_CHECK', message: 'CHECK constraint failed' }
  );
  assert.ok(check instanceof ValidationError);
  assert.equal(check.statusCode, 400);

  assert.equal(mapDatabaseError(new Error('other')), null);
});

test('errorHandler formats AppError, malformed JSON, and unexpected errors safely', () => {
  const originalErrorLog = console.error;
  console.error = () => {};

  try {
    const makeRes = () => ({
      headersSent: false,
      statusCode: 200,
      payload: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(data) {
        this.payload = data;
        return this;
      }
    });

    const res1 = makeRes();
    errorHandler(new NotFoundError('Product not found'), {}, res1, () => {});
    assert.equal(res1.statusCode, 404);
    assert.deepEqual(res1.payload, { message: 'Product not found' });

    const res2 = makeRes();
    const parseErr = new SyntaxError('Unexpected token');
    parseErr.status = 400;
    parseErr.type = 'entity.parse.failed';
    errorHandler(parseErr, {}, res2, () => {});
    assert.equal(res2.statusCode, 400);
    assert.deepEqual(res2.payload, { message: 'Invalid JSON payload' });

    const res3 = makeRes();
    errorHandler(new Error('sensitive db path leaked'), {}, res3, () => {});
    assert.equal(res3.statusCode, 500);
    assert.deepEqual(res3.payload, { message: 'Internal server error' });
  } finally {
    console.error = originalErrorLog;
  }
});

test('asyncHandler forwards rejected promises to Express next()', async () => {
  let forwarded = null;
  const boom = new ValidationError('Invalid quantity');
  const wrapped = asyncHandler(async () => {
    throw boom;
  });

  await wrapped({}, {}, (err) => {
    forwarded = err;
  });

  assert.equal(forwarded, boom);
});

test('modular routes preserve contracts and route validation/not-found errors through centralized handler', async () => {
  const app = createApp();
  const token = makeAdminToken();
  const authHeader = { Authorization: `Bearer ${token}` };

  const badJson = await invokeApp(app, 'POST', '/api/auth/login', {}, '{invalid-json');
  assert.equal(badJson.status, 400);
  assert.equal(badJson.body.message, 'Invalid JSON payload');

  const missingLogin = await invokeApp(app, 'POST', '/api/auth/login', {}, { email: '' });
  assert.equal(missingLogin.status, 400);
  assert.equal(missingLogin.body.message, 'Email and password are required');

  const meRes = await invokeApp(app, 'GET', '/api/me', authHeader);
  assert.equal(meRes.status, 200);
  assert.equal(meRes.body.user.email, 'admin@stocksphere.local');

  const dashRes = await invokeApp(app, 'GET', '/api/dashboard', authHeader);
  assert.equal(dashRes.status, 200);
  assert.equal(typeof dashRes.body.stats.products, 'number');
  assert.ok(Array.isArray(dashRes.body.recent));

  const missingProduct = await invokeApp(app, 'PUT', '/api/products/999999', authHeader, { name: 'X' });
  assert.equal(missingProduct.status, 404);
  assert.equal(missingProduct.body.message, 'Product not found');

  const invalidProduct = await invokeApp(app, 'POST', '/api/products', authHeader, { sku: '' });
  assert.equal(invalidProduct.status, 400);
  assert.equal(invalidProduct.body.message, 'SKU and product name are required');

  const adjustmentProduct = db.prepare('SELECT id FROM products ORDER BY id LIMIT 1').get();
  assert.ok(adjustmentProduct, 'seeded product fixture should exist');
  const invalidAdjust = await invokeApp(app, 'POST', `/api/products/${adjustmentProduct.id}/adjust`, authHeader, { change_amount: 1.5 });
  assert.equal(invalidAdjust.status, 400);
  assert.equal(invalidAdjust.body.message, 'Enter a non-zero whole number; stock cannot become negative');

  const invalidSupplier = await invokeApp(app, 'POST', '/api/suppliers', authHeader, { name: '   ' });
  assert.equal(invalidSupplier.status, 400);
  assert.equal(invalidSupplier.body.message, 'Supplier name is required');

  const missingSupplier = await invokeApp(app, 'DELETE', '/api/suppliers/999999', authHeader);
  assert.equal(missingSupplier.status, 404);
  assert.equal(missingSupplier.body.message, 'Supplier not found');
});
