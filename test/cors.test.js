// Run: node --test test/cors.test.js   (no dependencies, no secrets needed)
const test = require('node:test');
const assert = require('node:assert');

// Secrets must be absent so the routes take their not-configured paths.
for (const k of ['BOOKING_GOOGLE_CLIENT_ID', 'BOOKING_GOOGLE_CLIENT_SECRET', 'BOOKING_GOOGLE_REFRESH_TOKEN', 'ANTHROPIC_API_KEY']) delete process.env[k];

// API_DIR lets the same test be pointed at another copy of api/ (used to prove it fails on old code).
const API = process.env.API_DIR || '../api';
const ROUTES = {
  availability: { handler: require(`${API}/availability`), method: 'GET', status: 503 },
  book: { handler: require(`${API}/book`), method: 'POST', status: 503 },
  ask: { handler: require(`${API}/ask`), method: 'POST', status: 500 },
};
const ALLOWED = [
  'https://brandonjeppson.com',
  'https://www.brandonjeppson.com',
  'https://bjepp77.github.io',
  'https://bjepp77.vercel.app',
  'http://localhost:3000',
  'http://127.0.0.1:8080',
];
const DENIED = ['https://evil.example', 'https://brandonjeppson.com.evil.example', 'http://brandonjeppson.com'];

function call(handler, method, origin, body) {
  return new Promise((resolve, reject) => {
    const headers = {};
    const res = {
      statusCode: 200,
      headersSent: false,
      setHeader: (k, v) => { headers[k.toLowerCase()] = v; },
      getHeader: (k) => headers[k.toLowerCase()],
      status(c) { res.statusCode = c; return res; },
      json(o) { res.end(JSON.stringify(o)); return res; },
      write() {},
      end(b) { resolve({ status: res.statusCode, headers, body: b }); },
    };
    const req = { method, headers: origin ? { origin } : {}, body, query: {} };
    Promise.resolve(handler(req, res)).catch(reject);
  });
}

for (const [name, r] of Object.entries(ROUTES)) {
  test(`${name}: OPTIONS preflight allows every listed origin`, async () => {
    for (const origin of ALLOWED) {
      const out = await call(r.handler, 'OPTIONS', origin);
      assert.strictEqual(out.status, 204, origin);
      assert.strictEqual(out.headers['access-control-allow-origin'], origin);
      assert.match(out.headers['access-control-allow-methods'], new RegExp(r.method));
      assert.strictEqual(out.headers['vary'], 'Origin');
    }
  });

  test(`${name}: OPTIONS preflight gives no allow-origin to other origins`, async () => {
    for (const origin of [...DENIED, undefined]) {
      const out = await call(r.handler, 'OPTIONS', origin);
      assert.strictEqual(out.headers['access-control-allow-origin'], undefined, String(origin));
    }
  });

  test(`${name}: without secrets answers not-configured, with CORS headers`, async () => {
    const out = await call(r.handler, r.method, 'https://brandonjeppson.com', { name: 'Test', email: 'a@b.co', start: new Date(Date.now() + 86400000).toISOString() });
    assert.strictEqual(out.status, r.status);
    assert.strictEqual(out.headers['access-control-allow-origin'], 'https://brandonjeppson.com');
    assert.match(out.body, /not.configured/i);
  });
}
