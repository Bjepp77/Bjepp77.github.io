// One-time Google consent: sends the operator to Google, then /api/google-callback saves the refresh token.
// Stopgap: the token is handed off via a pod-local file (/tmp) because the pod has no secret write access;
// the operator moves it into BOOKING_GOOGLE_REFRESH_TOKEN and restarts (platform fix logged).

const crypto = require('node:crypto');
const fs = require('node:fs');

const TOKEN_FILE = () => process.env.GOOGLE_TOKEN_FILE || '/tmp/google-refresh-token';
// Minimal scopes for lib/calendar.js: freeBusy read + event create.
const SCOPES = [
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.freebusy',
];

function page(res, status, text) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(`<!doctype html><meta charset="utf-8"><title>Google connect</title><p>${text}</p>`);
}

function host(req) {
  return String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
}

module.exports = function handler(req, res) {
  if (req.method !== 'GET') return page(res, 405, 'Method not allowed');
  const { BOOKING_GOOGLE_CLIENT_ID: id, BOOKING_GOOGLE_CLIENT_SECRET: secret, BOOKING_GOOGLE_REFRESH_TOKEN: refresh } = process.env;
  if (!id || !secret) return page(res, 503, 'Google connect is not configured yet');
  if (refresh || fs.existsSync(TOKEN_FILE())) return page(res, 409, 'Already connected');

  const state = crypto.randomBytes(24).toString('hex');
  const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: id,
    redirect_uri: `https://${host(req)}/api/google-callback`,
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'false',
    state,
  });
  res.setHeader('Set-Cookie', `g_oauth_state=${state}; Path=/api; Max-Age=600; HttpOnly; Secure; SameSite=Lax`);
  res.setHeader('Cache-Control', 'no-store');
  res.statusCode = 302;
  res.setHeader('Location', url);
  res.end();
};
module.exports.SCOPES = SCOPES;
