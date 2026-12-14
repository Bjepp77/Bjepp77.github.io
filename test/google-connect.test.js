// Run: node --test test/google-connect.test.js   (no dependencies, no secrets needed)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const API = process.env.API_DIR || '../api';
const connect = require(`${API}/google-connect`);
const callback = require(`${API}/google-callback`);

const SECRET_TOKEN = '1//refresh-token-sentinel-xyz';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gconnect-'));
let n = 0;
function fresh() {
  process.env.GOOGLE_TOKEN_FILE = path.join(dir, `tok-${n++}`);
  delete process.env.BOOKING_GOOGLE_REFRESH_TOKEN;
  process.env.BOOKING_GOOGLE_CLIENT_ID = 'cid.apps.googleusercontent.com';
  process.env.BOOKING_GOOGLE_CLIENT_SECRET = 'csecret';
}

function call(handler, url, headers = {}) {
  return new Promise((resolve, reject) => {
    const out = { headers: {}, body: '' };
    const res = {
      statusCode: 200,
      setHeader: (k, v) => { out.headers[k.toLowerCase()] = v; },
      end: (b) => { out.status = res.statusCode; out.body = b || ''; resolve(out); },
    };
    Promise.resolve(handler({ method: 'GET', url, headers: { host: 'x.example', ...headers } }, res)).catch(reject);
  });
}

test('connect: 503 when unconfigured', async () => {
  fresh(); delete process.env.BOOKING_GOOGLE_CLIENT_ID;
  assert.strictEqual((await call(connect, '/api/google-connect')).status, 503);
});

test('connect: 409 when a refresh token is already configured, or the file exists', async () => {
  fresh(); process.env.BOOKING_GOOGLE_REFRESH_TOKEN = 'x';
  assert.strictEqual((await call(connect, '/api/google-connect')).status, 409);
  fresh(); fs.writeFileSync(process.env.GOOGLE_TOKEN_FILE, 'x');
  assert.strictEqual((await call(connect, '/api/google-connect')).status, 409);
});

test('connect: redirect has offline access, consent prompt, scopes, state cookie', async () => {
  fresh();
  const r = await call(connect, '/api/google-connect', { 'x-forwarded-host': 'site.example' });
  assert.strictEqual(r.status, 302);
  const u = new URL(r.headers.location);
  assert.strictEqual(u.searchParams.get('access_type'), 'offline');
  assert.strictEqual(u.searchParams.get('prompt'), 'consent');
  assert.strictEqual(u.searchParams.get('include_granted_scopes'), 'false');
  assert.strictEqual(u.searchParams.get('redirect_uri'), 'https://site.example/api/google-callback');
  const scope = u.searchParams.get('scope');
  assert.ok(scope.includes('auth/calendar.events') && scope.includes('auth/calendar.freebusy'));
  assert.match(r.headers['set-cookie'], /HttpOnly; Secure; SameSite=Lax/);
  assert.ok(r.headers['set-cookie'].includes(u.searchParams.get('state')));
});

test('callback: rejects a bad state', async () => {
  fresh();
  const r = await call(callback, '/api/google-callback?code=c&state=bad', { cookie: 'g_oauth_state=other' });
  assert.strictEqual(r.status, 400);
  assert.strictEqual((await call(callback, '/api/google-callback?code=c&state=bad')).status, 400);
});

test('callback: writes the token file (0600) and the page omits the token', async () => {
  fresh();
  const real = global.fetch;
  global.fetch = async () => ({ json: async () => ({ access_token: 'a', refresh_token: SECRET_TOKEN }) });
  try {
    const h = { cookie: 'g_oauth_state=abc' };
    const r = await call(callback, '/api/google-callback?code=c&state=abc', h);
    assert.strictEqual(r.status, 200);
    assert.ok(r.body.includes('Connected. You can close this tab.'));
    assert.ok(!r.body.includes(SECRET_TOKEN));
    const f = process.env.GOOGLE_TOKEN_FILE;
    assert.strictEqual(fs.readFileSync(f, 'utf8'), SECRET_TOKEN);
    assert.strictEqual(fs.statSync(f).mode & 0o777, 0o600);
    // second callback cannot overwrite
    global.fetch = async () => ({ json: async () => ({ refresh_token: 'other' }) });
    const r2 = await call(callback, '/api/google-callback?code=c&state=abc', h);
    assert.strictEqual(r2.status, 409);
    assert.strictEqual(fs.readFileSync(f, 'utf8'), SECRET_TOKEN);
  } finally { global.fetch = real; }
});

test('callback: asks to retry when Google returns no refresh_token', async () => {
  fresh();
  const real = global.fetch;
  global.fetch = async () => ({ json: async () => ({ access_token: 'a' }) });
  try {
    const r = await call(callback, '/api/google-callback?code=c&state=abc', { cookie: 'g_oauth_state=abc' });
    assert.strictEqual(r.status, 400);
    assert.ok(/retry/i.test(r.body));
    assert.ok(!fs.existsSync(process.env.GOOGLE_TOKEN_FILE));
  } finally { global.fetch = real; }
});
