// Run: node --test test/ask.test.js   (no dependencies, no secrets, no network)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

delete process.env.ANTHROPIC_API_KEY;
delete process.env.ANTHROPIC_MODEL;
// API_DIR points the same test at another copy of api/ (used to prove it fails on old code).
const API = process.env.API_DIR || '../api';
const ask = require(`${API}/ask`);
const EMAIL = 'brandonjeppson7@gmail.com';

function call(body, ip) {
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200, headersSent: false,
      setHeader() {}, status(c) { res.statusCode = c; return res; },
      json(o) { res.end(JSON.stringify(o)); return res; },
      write() { res.headersSent = true; },
      end(b) { resolve({ status: res.statusCode, body: b }); },
    };
    const req = { method: 'POST', headers: { 'x-forwarded-for': ip }, body };
    Promise.resolve(ask(req, res)).catch(reject);
  });
}

test('no API key: friendly fallback message with the email, not a bare error code', async () => {
  const out = await call({ question: 'What does Brandon do?' }, '10.0.0.1');
  assert.strictEqual(out.status, 500);
  const j = JSON.parse(out.body);
  assert.strictEqual(j.error, 'not_configured');
  assert.ok(j.message.includes(EMAIL), j.message);
});

test('Anthropic API error: friendly fallback, upstream detail is not leaked to the visitor', async () => {
  process.env.ANTHROPIC_API_KEY = 'test-key';
  const realFetch = global.fetch, realErr = console.error;
  console.error = () => {};
  global.fetch = async () => ({ ok: false, status: 529, text: async () => 'overloaded SECRET-DETAIL' });
  try {
    const out = await call({ question: 'What does Brandon do?' }, '10.0.0.2');
    assert.strictEqual(out.status, 502);
    assert.ok(JSON.parse(out.body).message.includes(EMAIL));
    assert.ok(!out.body.includes('SECRET-DETAIL'));
  } finally { global.fetch = realFetch; console.error = realErr; delete process.env.ANTHROPIC_API_KEY; }
});

test('network failure: friendly fallback', async () => {
  process.env.ANTHROPIC_API_KEY = 'test-key';
  const realFetch = global.fetch, realErr = console.error;
  console.error = () => {};
  global.fetch = async () => { throw new Error('ECONNRESET'); };
  try {
    const out = await call({ question: 'What does Brandon do?' }, '10.0.0.3');
    assert.strictEqual(out.status, 502);
    assert.ok(JSON.parse(out.body).message.includes(EMAIL));
  } finally { global.fetch = realFetch; console.error = realErr; delete process.env.ANTHROPIC_API_KEY; }
});

test('request uses a Haiku model and a low max_tokens cap', async () => {
  process.env.ANTHROPIC_API_KEY = 'test-key';
  const realFetch = global.fetch;
  let sent;
  global.fetch = async (_url, init) => { sent = JSON.parse(init.body); return { ok: false, status: 500, text: async () => '' }; };
  const realErr = console.error; console.error = () => {};
  try { await call({ question: 'What does Brandon do?' }, '10.0.0.4'); }
  finally { global.fetch = realFetch; console.error = realErr; delete process.env.ANTHROPIC_API_KEY; }
  assert.match(sent.model, /haiku/i);
  assert.ok(sent.max_tokens <= 400, String(sent.max_tokens));
});

test('ask.html shows the friendly fallback (with the email) for any failed reply', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'ask.html'), 'utf8');
  assert.match(html, /const FALLBACK=.*brandonjeppson7@gmail\.com/);
  assert.doesNotMatch(html, /Something broke on my end/);
  assert.doesNotMatch(html, /Could not reach the mothership/);
});
