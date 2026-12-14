// Shared CORS allow-list for every /api route. One place, so a new site origin
// is a one-line change and the three routes can never drift apart.

const ALLOWED_ORIGINS = [
  'https://brandonjeppson.com',
  'https://www.brandonjeppson.com',
  'https://bjepp77.github.io',
  'https://bjepp77.vercel.app',
];

// Any port on localhost / 127.0.0.1, http only, for local testing.
const LOCAL_RE = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function allowedOrigin(origin) {
  if (!origin) return null;
  return ALLOWED_ORIGINS.includes(origin) || LOCAL_RE.test(origin) ? origin : null;
}

// Sets CORS headers for the request's Origin. Unknown origins get no
// Access-Control-Allow-Origin, so browsers block them; Vary is always set so
// caches never serve one origin's answer to another.
function applyCors(req, res, { methods, headers }) {
  res.setHeader('Vary', 'Origin');
  const origin = allowedOrigin(req.headers && req.headers.origin);
  if (!origin) return;
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', methods);
  if (headers) res.setHeader('Access-Control-Allow-Headers', headers);
}

module.exports = { ALLOWED_ORIGINS, allowedOrigin, applyCors };
