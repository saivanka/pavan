/**
 * whoop_sync.js — one-off: pull YOUR real WHOOP data and write it to the static file
 * frontend/src/data/day_wise_whoop_data.json (offline/bundled fallback).
 *
 * For a LIVE backend→frontend connection, use whoop_server.js instead. This script is
 * handy if you want the data baked in without running a server.
 *
 *   node whoop_sync.js
 *
 * Uses only Node built-ins. Talks ONLY to WHOOP's official API. WHOOP has no intraday
 * heart rate, so per-day `bpm_data` is empty; all summaries/workouts are real.
 */
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { exec } from 'child_process';
import { fileURLToPath } from 'url';
import { AUTH_URL, SCOPES, tokenRequest, createWhoop, transform } from './whoop_lib.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const CLIENT_ID = process.env.WHOOP_CLIENT_ID || '7eb63418-59fc-4db8-a7de-eab7f5cea8b8';
const CLIENT_SECRET = process.env.WHOOP_CLIENT_SECRET || 'd97789529c472ec338b4a2ea639050fed98e14b440186c4748136ae539de553b';
const PORT = parseInt(process.env.PORT || '8080', 10);
const REDIRECT_URI = process.env.WHOOP_REDIRECT_URI || `http://localhost:${PORT}/callback`;
const OUT_FILE = path.join(__dirname, '..', 'frontend', 'src', 'data', 'day_wise_whoop_data.json');

let oauthState = null;
let TOKENS = null;
const whoop = createWhoop({
  clientId: CLIENT_ID, clientSecret: CLIENT_SECRET,
  getTokens: () => TOKENS, saveTokens: (t) => { TOKENS = t; },
});

async function syncAndWrite() {
  console.log('Fetching your WHOOP data…');
  const raw = await whoop.fetchAllData();
  console.log(`  cycles=${raw.cycles.length} recoveries=${raw.recoveries.length} sleeps=${raw.sleeps.length} workouts=${raw.workouts.length}`);
  const data = transform(raw);
  const days = Object.keys(data).length;

  const sample = OUT_FILE.replace(/\.json$/, '.sample.json');
  if (fs.existsSync(OUT_FILE) && !fs.existsSync(sample)) {
    fs.copyFileSync(OUT_FILE, sample);
    console.log('  backed up original demo data →', path.basename(sample));
  }
  fs.writeFileSync(OUT_FILE, JSON.stringify(data, null, 2));
  console.log(`✅ Wrote ${days} days of YOUR data to ${OUT_FILE}`);
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://localhost:${PORT}`);
  if (u.pathname === '/callback') {
    if (u.searchParams.get('state') !== oauthState) { res.end('State mismatch — restart.'); return; }
    try {
      const t = await tokenRequest({ grant_type: 'authorization_code', code: u.searchParams.get('code'),
        client_id: CLIENT_ID, client_secret: CLIENT_SECRET, redirect_uri: REDIRECT_URI });
      TOKENS = t;
      res.end('✅ Connected. Syncing your WHOOP data… you can close this tab and check the terminal.');
      await syncAndWrite();
      console.log('\nDone. Start the app:  cd ../frontend && npm run dev');
      setTimeout(() => process.exit(0), 500);
    } catch (e) {
      res.end('Error: ' + e.message); console.error(e);
      setTimeout(() => process.exit(1), 500);
    }
    return;
  }
  res.end('ok');
});

server.listen(PORT, () => {
  oauthState = crypto.randomBytes(16).toString('hex');
  const q = new URLSearchParams({ client_id: CLIENT_ID, redirect_uri: REDIRECT_URI,
    response_type: 'code', scope: SCOPES, state: oauthState });
  const url = AUTH_URL + '?' + q.toString();
  console.log('\nOpen this URL to authorize (opening browser…):\n' + url + '\n');
  const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start ""' : 'xdg-open';
  exec(`${cmd} "${url}"`, () => {});
});
