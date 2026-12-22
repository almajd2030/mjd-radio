// طبقة الاتصال بـ Radio Browser API
import { API_MIRRORS, PAGE_SIZE, SEARCH_LIMIT } from './config.js';

let activeMirror = 0;

const memCache = new Map();

function timeoutSignal(ms) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  return { signal: ctrl.signal, done: () => clearTimeout(t) };
}

async function rawGet(path, ms = 12000) {
  let lastErr;
  for (let i = 0; i < API_MIRRORS.length; i++) {
    const idx = (activeMirror + i) % API_MIRRORS.length;
    const url = API_MIRRORS[idx] + path;
    const { signal, done } = timeoutSignal(ms);
    try {
      const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      activeMirror = idx;
      return data;
    } catch (e) {
      lastErr = e;
    } finally {
      done();
    }
  }
  throw lastErr || new Error('network');
}

/* ---------- كاش محلي ---------- */
function lsGet(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (!obj || !obj.exp || obj.exp < Date.now()) return null;
    return obj.value;
  } catch (_) { return null; }
}
function lsSet(key, value, ttlMs) {
  try {
    localStorage.setItem(key, JSON.stringify({ value, exp: Date.now() + ttlMs }));
  } catch (_) {
    // المساحة اتملّت: ننضّف كاش المحطات القديم ونحاول تاني
    try {
      Object.keys(localStorage).filter((k) => k.startsWith('mjd-radio:cache:')).forEach((k) => localStorage.removeItem(k));
      localStorage.setItem(key, JSON.stringify({ value, exp: Date.now() + ttlMs }));
    } catch (_) { /* ignore */ }
  }
}

async function cached(key, ttlMs, loader) {
  if (memCache.has(key)) return memCache.get(key);
  const hit = lsGet('mjd-radio:cache:' + key);
  if (hit) { memCache.set(key, hit); return hit; }
  const value = await loader();
  memCache.set(key, value);
  lsSet('mjd-radio:cache:' + key, value, ttlMs);
  return value;
}

/* ---------- تطبيع بيانات المحطة ---------- */
export function normalizeStation(s) {
  const lat = Number(s.geo_lat);
  const lng = Number(s.geo_long);
  const hasGeo = Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0) &&
    Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const url = (s.url_resolved || s.url || '').trim();
  return {
    id: s.stationuuid,
    name: (s.name || '').trim() || 'محطة بدون اسم',
    url,
    insecure: url.startsWith('http://'),
    favicon: (s.favicon || '').trim(),
    tags: (s.tags || '').split(',').map((t) => t.trim()).filter(Boolean).slice(0, 6),
    codec: s.codec || '',
    bitrate: Number(s.bitrate) || 0,
    country: s.country || '',
    countrycode: s.countrycode || '',
    state: s.state || '',
    homepage: s.homepage || '',
    geo: hasGeo ? [lat, lng] : null,
    hls: !!s.hls || /\.m3u8(\?|$)/i.test(url),
    votes: Number(s.votes) || 0,
    clicks: Number(s.clickcount) || 0,
  };
}

function dedupe(list) {
  const seen = new Set();
  const out = [];
  for (const st of list) {
    const key = st.name.toLowerCase().replace(/\s+/g, ' ') + '|' + st.url.replace(/\?.*$/, '');
    if (seen.has(key) || !st.url) continue;
    seen.add(key);
    out.push(st);
  }
  return out;
}

/* ---------- الواجهات ---------- */
export async function getCountries() {
  return cached('countries', 7 * 24 * 3600e3, async () => {
    const data = await rawGet('/json/countries');
    return data
      .filter((c) => c && c.iso_3166_1 && c.stationcount > 0)
      .map((c) => ({ code: c.iso_3166_1.toUpperCase(), name: c.name, count: Number(c.stationcount) || 0 }));
  });
}

export async function getStationsByCountry(code, { refresh = false } = {}) {
  const key = 'country:' + code;
  if (refresh) { memCache.delete(key); }
  return cached(key, 12 * 3600e3, async () => {
    const data = await rawGet(`/json/stations/bycountrycodeexact/${encodeURIComponent(code)}` +
      `?order=clickcount&reverse=true&hidebroken=true&limit=${PAGE_SIZE}`);
    return dedupe(data.map(normalizeStation));
  });
}

export async function searchStations(query) {
  const q = query.trim();
  if (!q) return [];
  const data = await rawGet(`/json/stations/search?name=${encodeURIComponent(q)}` +
    `&limit=${SEARCH_LIMIT}&hidebroken=true&order=clickcount&reverse=true`);
  return dedupe(data.map(normalizeStation));
}

export async function getTopStations(limit = 20) {
  return cached('top:' + limit, 6 * 3600e3, async () => {
    const data = await rawGet(`/json/stations/topclick/${limit}?hidebroken=true`);
    return dedupe(data.map(normalizeStation));
  });
}

// إحصائية استماع للمجتمع — مش مؤثرة على التشغيل
export function reportClick(stationId) {
  if (!stationId) return;
  try {
    fetch(`${API_MIRRORS[activeMirror]}/json/url/${stationId}`, { method: 'POST', keepalive: true })
      .catch(() => {});
  } catch (_) { /* ignore */ }
}
