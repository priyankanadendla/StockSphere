const test = require('node:test');
const assert = require('node:assert/strict');
const { securityHeaders, rateLimit } = require('../src/middleware/security');
const { validateBody } = require('../src/middleware/validate');

function response() {
  return {
    headers: {},
    statusCode: 200,
    setHeader(key, value) { this.headers[key] = value; return this; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

test('security middleware sets protective response headers', () => {
  const res = response();
  securityHeaders({}, res, () => {});
  assert.equal(res.headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(res.headers['X-Frame-Options'], 'DENY');
  assert.equal(res.headers['Referrer-Policy'], 'no-referrer');
});

test('rate limiter blocks requests beyond configured limit', () => {
  const limiter = rateLimit({ windowMs: 60000, max: 2 });
  const req = { ip: 'test-client' };
  let passed = 0;
  limiter(req, response(), () => passed++);
  limiter(req, response(), () => passed++);
  const res = response();
  limiter(req, res, () => passed++);
  assert.equal(passed, 2);
  assert.equal(res.statusCode, 429);
});

test('request validator rejects invalid email', () => {
  const middleware = validateBody({ email: { type: 'string', email: true } });
  const req = { body: { email: 'not-an-email' } };
  let error;
  middleware(req, response(), (err) => { error = err; });
  assert.ok(error);
});

test('request validator rejects negative quantities', () => {
  const middleware = validateBody({ quantity: { type: 'number', min: 0 } });
  const req = { body: { quantity: -5 } };
  let error;
  middleware(req, response(), (err) => { error = err; });
  assert.ok(error);
});

test('request validator accepts valid input', () => {
  const middleware = validateBody({
    name: { type: 'string', nonEmpty: true, max: 50 },
    quantity: { type: 'number', min: 0 }
  });
  let passed = false;
  middleware({ body: { name: 'Test product', quantity: 5 } }, response(), (err) => {
    assert.equal(err, undefined);
    passed = true;
  });
  assert.equal(passed, true);
});
