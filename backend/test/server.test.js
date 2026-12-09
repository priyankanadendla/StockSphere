const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { PassThrough } = require('node:stream');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret-key-with-at-least-32-characters';

const app = require('../src/server');

function invokeApp(method, url, headers = {}, body = null) {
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
        // leave as text if not JSON
      }
      resolve({
        status: res.statusCode,
        headers: res.getHeaders(),
        body: parsed
      });
      return res;
    };

    res.on('error', reject);
    app(req, res);

    if (body !== null) {
      const payload = typeof body === 'string' ? body : JSON.stringify(body);
      if (!req.headers['content-type']) {
        req.headers['content-type'] = 'application/json';
      }
      req.headers['content-length'] = String(Buffer.byteLength(payload));
      socket.end(payload);
    } else {
      socket.end();
    }
  });
}

test('GET /api/health returns service status without binding fixed port', async () => {
  const res = await invokeApp('GET', '/api/health');

  assert.equal(res.status, 200);
  assert.deepEqual(res.body, {
    status: 'ok',
    service: 'StockSphere API'
  });
});

test('protected route rejects unauthenticated requests with 401 JSON', async () => {
  const res = await invokeApp('GET', '/api/products');

  assert.equal(res.status, 401);
  assert.equal(res.body.message, 'Authentication required');
});

test('unknown authenticated /api route returns JSON 404', async () => {
  const token = jwt.sign(
    { id: 1, email: 'admin@stocksphere.local', role: 'ADMIN' },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', expiresIn: '1h' }
  );

  const res = await invokeApp('GET', '/api/non-existent-endpoint', {
    Authorization: `Bearer ${token}`
  });

  assert.equal(res.status, 404);
  assert.equal(res.body.message, 'API endpoint not found');
});
