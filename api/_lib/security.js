// Shared security helpers for LIOR TRAY serverless functions.
// Files under api/_lib are not exposed as routes by Vercel.
//
// Environment variables (all optional — when unset, the matching check is
// skipped so existing deployments keep working until they are configured):
//   APP_ACCESS_CODE          — code the app sends in the `x-lior-key` header
//   CRON_SECRET              — secret for scheduled calls (Authorization: Bearer … or ?key=…)
//   ALLOWED_ORIGINS          — comma separated extra origins allowed by CORS
//   LIOR_DB_SECRET           — sent as `x-lior-db`; the row policy on lior_tray_state lets nobody in without it
//   SUPABASE_SERVICE_ROLE_KEY — preferred over SUPABASE_ANON_KEY when present

const crypto = require('crypto');

function safeEqual(a, b) {
  const ba = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  if (ba.length === 0 || ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function isAllowedOrigin(origin) {
  if (!origin) return false;
  const extra = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (extra.includes(origin)) return true;
  try {
    const u = new URL(origin);
    if (u.hostname === 'localhost' || u.hostname === '127.0.0.1') return true;
    // Production domain and this project's preview deployments.
    return u.protocol === 'https:' && /^lior-tray[a-z0-9-]*\.vercel\.app$/i.test(u.hostname);
  } catch (e) {
    return false;
  }
}

// Sets CORS headers for allowed browser origins. Returns true when the
// request was a preflight that has been fully answered.
function applyCors(req, res, methods) {
  const origin = req.headers && req.headers.origin;
  if (isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', methods || 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-lior-key, x-goog-api-key');
  }
  if (req.method === 'OPTIONS') {
    res.status(isAllowedOrigin(origin) ? 204 : 403).end();
    return true;
  }
  return false;
}

// A request made by the app's own page: the browser marks it same-origin, and the origin/referer is ours.
// Browsers set Sec-Fetch-Site themselves, so another website cannot fake it (a hand-written script can).
function isOwnAppRequest(req) {
  const h = req.headers || {};
  if (String(h['sec-fetch-site'] || '').toLowerCase() !== 'same-origin') return false;
  let origin = h.origin || '';
  if (!origin && h.referer) {
    try { origin = new URL(h.referer).origin; } catch (e) { origin = ''; }
  }
  return isAllowedOrigin(origin);
}

function hasAppAccess(req) {
  const code = (process.env.APP_ACCESS_CODE || '').replace(/\s+/g, '').toLowerCase();
  if (!code) return true; // not configured yet
  if (isOwnAppRequest(req)) return true;
  const sent = (req.headers && (req.headers['x-lior-key'] || '')) || '';
  // Phones auto-capitalize the first letter, so the code is case-insensitive.
  return safeEqual(String(sent).replace(/\s+/g, '').toLowerCase(), code);
}

function hasCronAccess(req) {
  const secret = (process.env.CRON_SECRET || '').trim();
  if (!secret) return true; // not configured yet
  const auth = (req.headers && req.headers.authorization) || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const q = req.query && (req.query.key || req.query.secret);
  return safeEqual(bearer, secret) || safeEqual(q, secret);
}

function denied(res) {
  return res.status(401).json({ ok: false, error: 'unauthorized', needsAccessCode: true });
}

function parseJsonBody(req, maxBytes) {
  const limit = maxBytes || 1024 * 1024;
  let body = req.body;
  if (typeof body === 'string') {
    if (body.length > limit) {
      const e = new Error('Payload too large');
      e.status = 413;
      throw e;
    }
    body = JSON.parse(body || '{}');
  } else if (body && JSON.stringify(body).length > limit) {
    const e = new Error('Payload too large');
    e.status = 413;
    throw e;
  }
  return body || {};
}

function supabaseConfig() {
  const raw = (process.env.SUPABASE_URL || '').trim();
  let url = raw.replace(/\/+$/, '');
  try { url = new URL(raw).origin; } catch (e) {}
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || '').trim();
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  const dbSecret = (process.env.LIOR_DB_SECRET || '').trim();
  if (dbSecret) headers['x-lior-db'] = dbSecret;
  return { url, key, headers };
}

module.exports = {
  applyCors,
  hasAppAccess,
  isOwnAppRequest,
  hasCronAccess,
  denied,
  parseJsonBody,
  supabaseConfig,
  safeEqual
};
