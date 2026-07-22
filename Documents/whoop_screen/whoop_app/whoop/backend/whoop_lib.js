/**
 * whoop_lib.js — shared WHOOP client + transform used by both whoop_server.js
 * (serves data to the frontend) and whoop_sync.js (writes a static JSON).
 *
 * Only Node built-ins. Talks ONLY to WHOOP's official API.
 */
import https from 'https';

export const AUTH_URL = 'https://api.prod.whoop.com/oauth/oauth2/auth';
export const TOKEN_URL = 'https://api.prod.whoop.com/oauth/oauth2/token';
export const API_BASE = 'https://api.prod.whoop.com/developer';
export const SCOPES = 'read:recovery read:sleep read:workout read:cycles read:profile read:body_measurement offline';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

export function request(method, urlStr, headers, bodyStr) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const opts = { method, hostname: u.hostname, path: u.pathname + u.search,
      headers: Object.assign({ 'User-Agent': UA }, headers || {}) };
    const r = https.request(opts, (res) => {
      let d = ''; res.on('data', (c) => (d += c)); res.on('end', () => resolve({ status: res.statusCode, body: d }));
    });
    r.on('error', reject);
    if (bodyStr) r.write(bodyStr);
    r.end();
  });
}

export async function tokenRequest(payload) {
  const body = new URLSearchParams(payload).toString();
  const res = await request('POST', TOKEN_URL, { 'Content-Type': 'application/x-www-form-urlencoded' }, body);
  if (res.status < 200 || res.status >= 300) throw new Error('token ' + res.status + ': ' + res.body);
  return JSON.parse(res.body);
}

/**
 * Create a WHOOP API client.
 * @param {object} cfg  { clientId, clientSecret, getTokens, saveTokens }
 *   getTokens() -> { access_token, refresh_token } | null
 *   saveTokens(t) -> void
 */
export function createWhoop(cfg) {
  const PAGES = 12;

  async function apiGet(pathname, params, retry = true) {
    const t = cfg.getTokens();
    if (!t || !t.access_token) { const e = new Error('not_connected'); e.code = 'NOAUTH'; throw e; }
    let url = API_BASE + pathname;
    if (params) url += '?' + new URLSearchParams(params).toString();
    const res = await request('GET', url, { Authorization: 'Bearer ' + t.access_token });
    if (res.status === 401 && retry && t.refresh_token) {
      const n = await tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh_token,
        client_id: cfg.clientId, client_secret: cfg.clientSecret, scope: 'offline' });
      cfg.saveTokens(n);
      return apiGet(pathname, params, false);
    }
    if (res.status < 200 || res.status >= 300) {
      const e = new Error('WHOOP API ' + res.status + ': ' + res.body.slice(0, 200)); e.status = res.status; throw e;
    }
    return JSON.parse(res.body);
  }

  async function getRecords(pathname) {
    let out = [], token = null;
    for (let i = 0; i < PAGES; i++) {
      const params = { limit: 25 };
      if (token) params.nextToken = token;
      const data = await apiGet(pathname, params);
      out = out.concat(data.records || []);
      token = data.next_token;
      if (!token) break;
    }
    return out;
  }

  async function fetchAllData() {
    const [cycles, recoveries, sleeps, workouts] = await Promise.all([
      getRecords('/v2/cycle'), getRecords('/v2/recovery'),
      getRecords('/v2/activity/sleep'), getRecords('/v2/activity/workout'),
    ]);
    return { cycles, recoveries, sleeps, workouts };
  }

  return { apiGet, getRecords, fetchAllData };
}

// ---------------- date helpers ----------------
function shiftToOffset(iso, offset) {
  const dt = new Date(iso);
  if (!offset) return dt;
  const sign = offset.startsWith('-') ? -1 : 1;
  const [hh, mm] = offset.replace(/[+-]/, '').split(':');
  return new Date(dt.getTime() + sign * (parseInt(hh) * 3600 + parseInt(mm) * 60) * 1000);
}
const pad = (n) => String(n).padStart(2, '0');
function fmtLocal(iso, offset) {
  if (!iso) return null;
  const d = shiftToOffset(iso, offset);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ` +
         `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}
function localDate(iso, offset) {
  if (!iso) return null;
  const d = shiftToOffset(iso, offset);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
const tzStr = (o) => (o ? 'UTC' + o : null);
const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
const rmin = (ms) => (ms == null ? null : Math.round(ms / 60000));
function hrv(v) { if (v == null) return null; return Math.round((v < 1 ? v * 1000 : v) * 10) / 10; }

// ---------------- transform to day_wise schema ----------------
export function transform({ cycles, recoveries, sleeps, workouts }) {
  const recByCycle = {}; recoveries.forEach((r) => { recByCycle[r.cycle_id] = r; });
  const sleepById = {}; sleeps.forEach((s) => { sleepById[s.id] = s; });
  const out = {};

  cycles.forEach((cycle) => {
    const off = cycle.timezone_offset;
    const key = localDate(cycle.start, off);
    if (!key) return;
    const cs = cycle.score || {};
    const rec = recByCycle[cycle.id];
    const rs = (rec && rec.score) || {};
    let sleep = rec && rec.sleep_id ? sleepById[rec.sleep_id] : null;
    if (!sleep) sleep = sleeps.find((s) => !s.nap && localDate(s.end, s.timezone_offset) === key);
    const ss = (sleep && sleep.score) || {};
    const st = ss.stage_summary || {};
    const need = ss.sleep_needed || {};
    const needMin = rmin(Object.values(need).reduce((a, v) => a + (typeof v === 'number' ? v : 0), 0));
    const light = rmin(st.total_light_sleep_time_milli);
    const deep = rmin(st.total_slow_wave_sleep_time_milli);
    const rem = rmin(st.total_rem_sleep_time_milli);
    const awake = rmin(st.total_awake_time_milli);
    const asleep = (light || 0) + (deep || 0) + (rem || 0);

    const sleepFields = {
      'Sleep onset': sleep ? fmtLocal(sleep.start, sleep.timezone_offset) : null,
      'Wake onset': sleep ? fmtLocal(sleep.end, sleep.timezone_offset) : null,
      'Sleep performance %': ss.sleep_performance_percentage ?? null,
      'Respiratory rate (rpm)': r1(ss.respiratory_rate),
      'Asleep duration (min)': asleep || null,
      'In bed duration (min)': rmin(st.total_in_bed_time_milli),
      'Light sleep duration (min)': light,
      'Deep (SWS) duration (min)': deep,
      'REM duration (min)': rem,
      'Awake duration (min)': awake,
      'Sleep need (min)': needMin,
      'Sleep debt (min)': rmin(need.need_from_sleep_debt_milli),
      'Sleep need baseline (min)': rmin(need.baseline_milli),
      'Sleep need from strain (min)': rmin(need.need_from_recent_strain_milli),
      'Sleep need from nap (min)': rmin(need.need_from_recent_nap_milli),
      'No data duration (min)': rmin(st.total_no_data_time_milli),
      'Sleep cycles': st.sleep_cycle_count ?? null,
      'Disturbances': st.disturbance_count ?? null,
      'Sleep efficiency %': ss.sleep_efficiency_percentage != null ? Math.round(ss.sleep_efficiency_percentage) : null,
      'Sleep consistency %': ss.sleep_consistency_percentage != null ? Math.round(ss.sleep_consistency_percentage) : null,
    };

    out[key] = {
      bpm_data: [],
      physiological_summary: Object.assign({
        'Cycle start time': fmtLocal(cycle.start, off),
        'Cycle end time': cycle.end ? fmtLocal(cycle.end, off) : 'NaT',
        'Cycle timezone': tzStr(off),
        'Recovery score %': rs.recovery_score ?? null,
        'Resting heart rate (bpm)': rs.resting_heart_rate ?? null,
        'Heart rate variability (ms)': hrv(rs.hrv_rmssd_milli),
        'Skin temp (celsius)': r1(rs.skin_temp_celsius),
        'Blood oxygen %': r1(rs.spo2_percentage),
        'Day Strain': r1(cs.strain),
        'Energy burned (cal)': cs.kilojoule != null ? Math.round(cs.kilojoule / 4.184) : null,
        'Max HR (bpm)': cs.max_heart_rate ?? null,
        'Average HR (bpm)': cs.average_heart_rate ?? null,
        'Calibrating': rec ? !!rs.user_calibrating : false,
      }, sleepFields),
      sleep_summary: sleep ? Object.assign({
        'Cycle start time': fmtLocal(cycle.start, off),
        'Cycle end time': cycle.end ? fmtLocal(cycle.end, off) : null,
        'Cycle timezone': tzStr(off),
      }, sleepFields, { Nap: !!sleep.nap }) : {},
      workouts: [],
    };
  });

  workouts.forEach((w) => {
    const off = w.timezone_offset;
    const key = localDate(w.start, off);
    if (!out[key]) return;
    const sc = w.score || {};
    const zd = sc.zone_durations || sc.zone_duration || {};
    const zTotal = ['zone_zero_milli','zone_one_milli','zone_two_milli','zone_three_milli','zone_four_milli','zone_five_milli']
      .reduce((a, k) => a + (zd[k] || 0), 0) || 1;
    const zpct = (k) => Math.round(((zd[k] || 0) / zTotal) * 1000) / 10;
    let dur = null;
    try { dur = Math.round((new Date(w.end) - new Date(w.start)) / 60000); } catch (e) {}
    out[key].workouts.push({
      'Cycle start time': fmtLocal(w.start, off),
      'Cycle end time': fmtLocal(w.end, off),
      'Cycle timezone': tzStr(off),
      'Workout start time': fmtLocal(w.start, off),
      'Workout end time': fmtLocal(w.end, off),
      'Duration (min)': dur,
      'Activity name': w.sport_name || 'Activity',
      'Activity Strain': r1(sc.strain),
      'Energy burned (cal)': sc.kilojoule != null ? Math.round(sc.kilojoule / 4.184) : null,
      'Max HR (bpm)': sc.max_heart_rate ?? null,
      'Average HR (bpm)': sc.average_heart_rate ?? null,
      'Percent recorded %': sc.percent_recorded ?? null,
      'HR Zone 1 %': zpct('zone_one_milli'),
      'HR Zone 2 %': zpct('zone_two_milli'),
      'HR Zone 3 %': zpct('zone_three_milli'),
      'HR Zone 4 %': zpct('zone_four_milli'),
      'HR Zone 5 %': zpct('zone_five_milli'),
      'GPS enabled': sc.distance_meter != null,
      'Distance (meters)': sc.distance_meter ?? null,
      'Altitude gain (meters)': sc.altitude_gain_meter ?? null,
      'Altitude change (meters)': sc.altitude_change_meter ?? null,
    });
  });

  return out;
}
