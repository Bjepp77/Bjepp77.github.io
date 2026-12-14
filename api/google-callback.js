// Finishes the one-time Google consent started by /api/google-connect (see the hand-off note there).

const crypto = require('node:crypto');
const fs = require('node:fs');

function page(res, status, text) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(`<!doctype html><meta charset="utf-8"><title>Google connect</title><p>${text}</p>`);
}

function cookie(req, name) {
  const m = String(req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(name + '='));
  return m ? m.slice(name.length + 1) : '';
}

function sameState(a, b) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') return page(res, 405, 'Method not allowed');
  const { BOOKING_GOOGLE_CLIENT_ID: id, BOOKING_GOOGLE_CLIENT_SECRET: secret } = process.env;
  if (!id || !secret) return page(res, 503, 'Google connect is not configured yet');

  const url = new URL(req.url || '/', 'http://x');
  const state = url.searchParams.get('state') || '';
  const code = url.searchParams.get('code') || '';
  res.setHeader('Set-Cookie', 'g_oauth_state=; Path=/api; Max-Age=0; HttpOnly; Secure; SameSite=Lax');
  if (!sameState(state, cookie(req, 'g_oauth_state'))) return page(res, 400, 'Invalid state. Start again at /api/google-connect.');
  if (!code) return page(res, 400, 'Google did not return a code. Start again at /api/google-connect.');

  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  let data;
  try {
    const r = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code, client_id: id, client_secret: secret,
        redirect_uri: `https://${host}/api/google-callback`, grant_type: 'authorization_code',
      }),
    });
    data = await r.json();
  } catch (e) {
    console.error('google-callback: token exchange failed:', e && e.name);
    return page(res, 502, 'Could not reach Google. Please retry at /api/google-connect.');
  }
  if (!data || !data.refresh_token) {
    console.error('google-callback: no refresh_token in response, error:', data && data.error);
    return page(res, 400, 'Google did not return a refresh token. Please retry at /api/google-connect.');
  }
  try {
    // 'wx': never overwrite an existing hand-off file.
    fs.writeFileSync(process.env.GOOGLE_TOKEN_FILE || '/tmp/google-refresh-token', data.refresh_token, { flag: 'wx', mode: 0o600 });
  } catch (e) {
    console.error('google-callback: could not write token file:', e && e.code);
    return page(res, e && e.code === 'EEXIST' ? 409 : 500, e && e.code === 'EEXIST' ? 'Already connected' : 'Could not save the token. Please retry.');
  }
  console.log('google-callback: refresh token saved to hand-off file');
  return page(res, 200, 'Connected. You can close this tab.');
};
