/**
 * whoop_server.js — serves YOUR real WHOOP data to the frontend.
 *
 *   node whoop_server.js        (or: npm run whoop)
 *
 * Endpoints (port 8080 by default):
 *   GET /login              → redirect to WHOOP login
 *   GET /callback           → OAuth callback, saves token, redirects to the frontend
 *   GET /api/whoop/status   → { connected: boolean }
 *   GET /api/whoop/days     → { "YYYY-MM-DD": {...} }  (the schema the UI reads)
 *
 * Talks ONLY to WHOOP's official API. Token is cached on disk so you stay logged in.
 * No OpenAI / Pinecone / third parties involved.
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { AUTH_URL, SCOPES, tokenRequest, createWhoop, transform } from './whoop_lib.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const CLIENT_ID = process.env.WHOOP_CLIENT_ID || '7eb63418-59fc-4db8-a7de-eab7f5cea8b8';
const CLIENT_SECRET = process.env.WHOOP_CLIENT_SECRET || 'd97789529c472ec338b4a2ea639050fed98e14b440186c4748136ae539de553b';
const PORT = parseInt(process.env.PORT || '8080', 10);
const REDIRECT_URI = process.env.WHOOP_REDIRECT_URI || `http://localhost:${PORT}/callback`;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const TOKEN_FILE = process.env.WHOOP_TOKEN_FILE || path.join(__dirname, 'whoop_tokens.json');
// When set (e.g. in the single Docker container) the server also serves the built
// frontend from this directory, so the whole app runs from one process/port.
const STATIC_DIR = process.env.STATIC_DIR || '';
const CACHE_TTL = 30 * 1000; // short cache so the app reflects fresh WHOOP data

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif',
  '.ico': 'image/x-icon', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.map': 'application/json', '.webp': 'image/webp', '.txt': 'text/plain',
};

function tryStatic(res, pathname) {
  if (!STATIC_DIR) return false;
  const rel = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.join(STATIC_DIR, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
  if (!filePath.startsWith(STATIC_DIR)) return false;
  try {
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
      return true;
    }
  } catch (e) { /* fall through */ }
  return false;
}

function serveSpa(res) {
  if (!STATIC_DIR) return false;
  const idx = path.join(STATIC_DIR, 'index.html');
  if (fs.existsSync(idx)) {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    fs.createReadStream(idx).pipe(res);
    return true;
  }
  return false;
}

let oauthState = null;
let cache = { t: 0, data: null };

function getTokens() { try { return JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf8')); } catch (e) { return null; } }
function saveTokens(t) { fs.writeFileSync(TOKEN_FILE, JSON.stringify(t, null, 2)); }

const whoop = createWhoop({ clientId: CLIENT_ID, clientSecret: CLIENT_SECRET, getTokens, saveTokens });

async function getDays() {
  if (cache.data && Date.now() - cache.t < CACHE_TTL) return cache.data;
  const raw = await whoop.fetchAllData();
  const days = transform(raw);
  cache = { t: Date.now(), data: days };
  return days;
}

let profileCache = { t: 0, data: null };
async function getProfile() {
  if (profileCache.data && Date.now() - profileCache.t < 10 * 60 * 1000) return profileCache.data;
  const p = await whoop.apiGet('/v1/user/profile/basic');
  let body = {};
  try { body = await whoop.apiGet('/v1/user/measurement/body'); } catch (e) { body = {}; }
  const data = {
    first_name: p.first_name || null,
    last_name: p.last_name || null,
    email: p.email || null,
    height_meter: body.height_meter ?? null,
    weight_kilogram: body.weight_kilogram ?? null,
    max_heart_rate: body.max_heart_rate ?? null,
  };
  profileCache = { t: Date.now(), data };
  return data;
}

function send(res, code, obj, type) {
  const body = typeof obj === 'string' ? obj : JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': type || 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://localhost:${PORT}`);
  const p = u.pathname;

  if (p === '/login') {
    oauthState = crypto.randomBytes(16).toString('hex');
    const q = new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: REDIRECT_URI,
      response_type: 'code', scope: SCOPES, state: oauthState });
    res.writeHead(302, { Location: AUTH_URL + '?' + q.toString() });
    return res.end();
  }

  if (p === '/callback') {
    if (u.searchParams.get('error')) return send(res, 400, 'OAuth error: ' + u.searchParams.get('error'), 'text/plain');
    if (u.searchParams.get('state') !== oauthState) return send(res, 400, 'State mismatch — visit /login again.', 'text/plain');
    try {
      const t = await tokenRequest({ grant_type: 'authorization_code', code: u.searchParams.get('code'),
        client_id: CLIENT_ID, client_secret: CLIENT_SECRET, redirect_uri: REDIRECT_URI });
      saveTokens(t);
      cache = { t: 0, data: null };
    } catch (e) { return send(res, 500, 'Token exchange failed: ' + e.message, 'text/plain'); }
    res.writeHead(302, { Location: FRONTEND_URL });
    return res.end();
  }

  if (p === '/api/whoop/status') {
    return send(res, 200, { connected: getTokens() != null });
  }

  if (p === '/api/whoop/days') {
    try {
      return send(res, 200, await getDays());
    } catch (e) {
      if (e.code === 'NOAUTH') return send(res, 401, { error: 'not_connected', login: `http://localhost:${PORT}/login` });
      return send(res, e.status || 500, { error: e.message });
    }
  }

  if (p === '/api/whoop/profile') {
    try {
      return send(res, 200, await getProfile());
    } catch (e) {
      if (e.code === 'NOAUTH') return send(res, 401, { error: 'not_connected' });
      return send(res, e.status || 500, { error: e.message });
    }
  }

  // Serve the built frontend (single-container mode) — static file, else SPA fallback
  if (req.method === 'GET' && STATIC_DIR) {
    if (tryStatic(res, p)) return;
    if (serveSpa(res)) return;
  }

  // Dev mode (no bundled frontend): simple status page at '/'
  if (p === '/') {
    const connected = getTokens() != null;
    return send(res, 200,
      `<html><body style="font-family:sans-serif;background:#0a0a0c;color:#fff;text-align:center;padding-top:14vh">
       <h2>WHOOP data service</h2>
       <p>${connected ? '✅ Connected. Your data is being served to the app.' : 'Not connected yet.'}</p>
       <p><a style="color:#16ec8c" href="/login">${connected ? 'Reconnect' : 'Connect WHOOP'}</a></p>
       <p style="color:#8a8f98">Frontend: <a style="color:#38b6ff" href="${FRONTEND_URL}">${FRONTEND_URL}</a></p>
       </body></html>`, 'text/html');
  }

  send(res, 404, { error: 'not found' });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`WHOOP data service on http://localhost:${PORT}`);
  console.log(`Connect once at http://localhost:${PORT}/login  ·  redirect: ${REDIRECT_URI}`);
  console.log(getTokens() ? 'Token found — already connected.' : 'Not connected yet — open /login.');
});
