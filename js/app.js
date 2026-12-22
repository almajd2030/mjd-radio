// راديو محمود أبو المجد — منطق التطبيق
import { countryName, ARAB_COUNTRIES, ARAB_SET, PAGE_SIZE } from './config.js';
import { getCountries, getStationsByCountry, searchStations } from './api.js';
import * as store from './store.js';
import { player } from './player.js';
import { initWorldMap, updateWorldCounts, worldMapSize, initCountryMap, destroyCountryMap, countryMapSize } from './map.js';
import { esc, debounce, toast, stationRow, emptyState, skeletonRows, logoSrc, stationMeta, formatClock } from './ui.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const state = {
  tab: 'countries',
  countries: [],
  counts: new Map(),
  country: null,
  stations: [],
  mode: 'list',
  currentList: [],
  worldMapReady: false,
};

/* ================= التنقل ================= */
function showTab(tab) {
  state.tab = tab;
  $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + tab));
  $$('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  store.setLastTab(tab);
  if (tab === 'map') ensureWorldMap();
  if (tab === 'favorites') renderFavorites();
  if (tab === 'recents') renderRecents();
  if (tab === 'search') setTimeout(() => $('#search-input').focus(), 120);
  window.scrollTo({ top: 0 });
}

function flagEmoji(code) {
  if (!code || code.length !== 2) return '🌍';
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 127397 + c.charCodeAt(0)));
}

function flagImg(code, cls = 'flag') {
  const cc = (code || '').toLowerCase();
  const emoji = flagEmoji(code);
  if (!code || code.length !== 2) return `<span class="${cls}">${emoji}</span>`;
  return `<span class="${cls}"><span class="flag-emoji">${emoji}</span>` +
    `<img src="https://flagcdn.com/w80/${cc}.png" alt="" loading="lazy" onerror="this.remove()"></span>`;
}

/* ================= الدول ================= */
async function loadCountries() {
  const list = $('#countries-list');
  list.innerHTML = `<div class="sk-grid">${'<span class="sk-card"></span>'.repeat(12)}</div>`;
  try {
    const countries = await getCountries();
    state.countries = countries;
    state.counts = new Map(countries.map((c) => [c.code, c.count]));
    renderCountries();
  } catch (e) {
    list.innerHTML = emptyState('📡', 'مش قادر أوصل لقايمة الدول', 'اتأكد من الإنترنت وجرّب تحديث الصفحة.');
  }
}

function renderCountries() {
  const q = ($('#country-filter').value || '').trim().toLowerCase();
  const all = state.countries.map((c) => ({ ...c, ar: countryName(c.code, c.name) }));
  const filtered = q
    ? all.filter((c) => c.ar.toLowerCase().includes(q) || c.code.toLowerCase().includes(q) || (c.name || '').toLowerCase().includes(q))
    : all;

  const arab = filtered.filter((c) => ARAB_SET.has(c.code)).sort((a, b) => ARAB_COUNTRIES.indexOf(a.code) - ARAB_COUNTRIES.indexOf(b.code));
  const rest = filtered.filter((c) => !ARAB_SET.has(c.code)).sort((a, b) => a.ar.localeCompare(b.ar, 'ar'));

  const card = (c) => `
    <button class="country-card" data-code="${esc(c.code)}">
      ${flagImg(c.code)}
      <span class="country-name">${esc(c.ar)}</span>
      <span class="country-count">${c.count} محطة</span>
    </button>`;

  let html = '';
  if (arab.length) {
    html += `<h3 class="group-title">الدول العربية</h3><div class="country-grid">${arab.map(card).join('')}</div>`;
  }
  if (rest.length) {
    html += `<h3 class="group-title">باقي دول العالم</h3><div class="country-grid">${rest.map(card).join('')}</div>`;
  }
  if (!filtered.length) html = emptyState('🔍', 'مفيش دولة بالاسم ده', 'جرّب اسم تاني أو كود الدولة.');
  $('#countries-list').innerHTML = html;
}

/* ================= محطات الدولة ================= */
async function openCountry(code, name) {
  state.country = { code, name: name || countryName(code) };
  state.stations = [];
  state.mode = 'list';
  $('#stations-title').innerHTML = flagImg(code, 'flag small-flag') + ' <span>' + esc(state.country.name) + '</span>';
  $('#stations-count').textContent = '';
  $$('.segmented button').forEach((b) => b.classList.toggle('active', b.dataset.mode === 'list'));
  $('#country-map-wrap').classList.add('hidden');
  $('#stations-list-wrap').classList.remove('hidden');
  destroyCountryMap();
  $('#stations-list').innerHTML = skeletonRows(10);
  showTab('stations');
  window.history.replaceState({ country: code }, '', '#country=' + code);
  try {
    const stations = await getStationsByCountry(code);
    state.stations = stations;
    $('#stations-count').textContent = stations.length
      ? `${stations.length} محطة — دوس على أي محطة تشغّلها`
      : '';
    renderStations();
  } catch (e) {
    $('#stations-list').innerHTML = emptyState('📡', 'مش قادر أجيب محطات الدولة دي', 'جرّب تاني بعد شوية.');
  }
}

function renderStations() {
  const list = state.stations;
  const box = $('#stations-list');
  if (!list.length) {
    box.innerHTML = emptyState('🎙️', 'مفيش محطات في الدولة دي', 'جرّب دولة تانية من الخريطة أو القايمة.');
    return;
  }
  box.innerHTML = `<ul class="station-list">${list.map((s) => stationRow(s, {
    active: player.current && player.current.id === s.id,
    fav: store.isFavorite(s.id),
  })).join('')}</ul>`;
  bindList(box, list);
}

async function renderCountryMap() {
  const wrap = $('#country-map-wrap');
  wrap.classList.remove('hidden');
  const el = $('#country-map');
  destroyCountryMap();
  el.innerHTML = '';
  try {
    await initCountryMap(el, {
      stations: state.stations,
      code: state.country ? state.country.code : '',
      onPlay: (st) => playStation(st, state.stations),
    });
    countryMapSize();
  } catch (e) {
    el.innerHTML = `<p class="map-fail">الخريطة مش راضية تفتح. اتأكد من الإنترنت.</p>`;
  }
  const noGeo = state.stations.filter((s) => !s.geo).length;
  $('#map-note').textContent = noGeo
    ? `${state.stations.length - noGeo} محطة على الخريطة، و${noGeo} محطة من غير إحداثيات — موجودين في الليستة تحت.`
    : `${state.stations.length} محطة على الخريطة.`;
}

/* ================= خريطة العالم ================= */
async function ensureWorldMap() {
  if (state.worldMapReady) { worldMapSize(); return; }
  const el = $('#world-map');
  try {
    await initWorldMap(el, {
      counts: state.counts,
      onSelect: (code, name) => openCountry(code, name),
    });
    state.worldMapReady = true;
    worldMapSize();
    $('#map-hint').textContent = 'دوس على أي دولة في الخريطة تشوف محطاتها';
  } catch (e) {
    el.innerHTML = `<p class="map-fail">الخريطة مش راضية تفتح. جرّب تحدّث الصفحة.</p>`;
  }
}

/* ================= التشغيل ================= */
function playStation(station, list) {
  if (list) state.currentList = list;
  player.play(station);
  markActive(station.id);
}

function markActive(id) {
  $$('.station').forEach((el) => el.classList.toggle('active', el.dataset.id === id));
}

function step(dir) {
  const list = state.currentList.length ? state.currentList : state.stations;
  if (!list.length) return;
  const cur = player.current;
  let idx = cur ? list.findIndex((s) => s.id === cur.id) : -1;
  idx = idx < 0 ? 0 : (idx + dir + list.length) % list.length;
  playStation(list[idx], list);
}

/* ================= قوايم عامة ================= */
function bindList(box, list) {
  box._list = list;
  box.onclick = (ev) => {
    const li = ev.target.closest('.station');
    if (!li) return;
    const st = (box._list || []).find((s) => s.id === li.dataset.id);
    if (!st) return;
    const act = ev.target.closest('[data-act]');
    const action = act ? act.dataset.act : 'play';
    if (action === 'fav') {
      const on = store.toggleFavorite(st);
      li.querySelector('.fav-btn').classList.toggle('on', on);
      toast(on ? 'اتضافت للمفضلة ❤️' : 'اتشالت من المفضلة');
      if (state.tab === 'favorites') renderFavorites();
    } else {
      playStation(st, box._list);
    }
  };
}

function renderFavorites() {
  const list = store.getFavorites();
  const box = $('#favorites-list');
  if (!list.length) {
    box.innerHTML = emptyState('❤️', 'مفيش محطات في المفضلة', 'دوس على القلب جنب أي محطة تفضل تسمعها بعدين.');
    return;
  }
  box.innerHTML = `<ul class="station-list">${list.map((s) => stationRow(s, {
    showCountry: true, active: player.current && player.current.id === s.id, fav: true,
  })).join('')}</ul>`;
  bindList(box, list);
}

function renderRecents() {
  const list = store.getRecents();
  const box = $('#recents-list');
  if (!list.length) {
    box.innerHTML = emptyState('🕘', 'لسه مسمعتش حاجة', 'أول محطة تشغّلها هتظهر هنا.');
    return;
  }
  box.innerHTML = `<ul class="station-list">${list.map((s) => stationRow(s, {
    showCountry: true, active: player.current && player.current.id === s.id, fav: store.isFavorite(s.id),
  })).join('')}</ul>`;
  bindList(box, list);
}

/* ================= البحث ================= */
function wireSearch() {
  const input = $('#search-input');
  const box = $('#search-results');
  const run = debounce(async () => {
    const q = input.value.trim();
    $('#search-clear').classList.toggle('hidden', !q);
    if (q.length < 2) { box.innerHTML = emptyState('🔎', 'اكتب اسم محطة', 'مثلًا: القرآن، BBC، Nogoum، Jazz'); return; }
    box.innerHTML = skeletonRows(6);
    try {
      const results = await searchStations(q);
      if (input.value.trim() !== q) return;
      if (!results.length) {
        box.innerHTML = emptyState('🤷', 'مفيش نتايج', 'جرّب تكتب جزء من الاسم بالإنجليزي أو العربي.');
        return;
      }
      box.innerHTML = `<ul class="station-list">${results.map((s) => stationRow(s, {
        showCountry: true, active: player.current && player.current.id === s.id, fav: store.isFavorite(s.id),
      })).join('')}</ul>`;
      bindList(box, results);
    } catch (e) {
      box.innerHTML = emptyState('📡', 'البحث مش شغال دلوقتي', 'جرّب تاني بعد لحظة.');
    }
  }, 420);
  input.addEventListener('input', run);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
  $('#search-clear').addEventListener('click', () => { input.value = ''; run(); input.focus(); });
  box.innerHTML = emptyState('🔎', 'اكتب اسم محطة', 'مثلًا: القرآن، BBC، Nogoum، Jazz');
}

/* ================= المشغّل ================= */
function updatePlayerUI() {
  const cur = player.current;
  const bar = $('#player-bar');
  bar.classList.toggle('hidden', !cur);
  if (!cur) return;
  $('#pb-logo').src = logoSrc(cur);
  $('#pb-name').textContent = cur.name;
  $('#pb-sub').textContent = stationMeta(cur) || 'راديو محمود أبو المجد';
  const playing = !player.audio.paused;
  $$('.play-toggle').forEach((b) => {
    b.classList.toggle('playing', playing);
    b.setAttribute('aria-label', playing ? 'إيقاف مؤقت' : 'تشغيل');
  });
  $('#pb-eq').classList.toggle('on', playing);
  // جسر تطبيق أندرويد: تشغيل الخدمة الأمامية عشان الصوت يكمل والشاشة مقفولة
  try {
    if (window.MJDNative && cur) {
      if (playing) window.MJDNative.playing(cur.name);
      else window.MJDNative.paused();
    }
  } catch (_) { /* ignore */ }
  renderNowPlaying();
}

function renderNowPlaying() {
  const cur = player.current;
  if (!cur) return;
  $('#np-logo').src = logoSrc(cur);
  $('#np-name').textContent = cur.name;
  $('#np-sub').textContent = stationMeta(cur) || '';
  $('#np-tags').innerHTML = cur.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('');
  $('#np-fav').classList.toggle('on', store.isFavorite(cur.id));
  const home = $('#np-homepage');
  if (cur.homepage) { home.href = cur.homepage; home.classList.remove('hidden'); } else home.classList.add('hidden');
}

function wirePlayerUI() {
  $('#player-bar').addEventListener('click', (ev) => {
    if (ev.target.closest('.play-toggle')) { player.toggle(); return; }
    if (ev.target.closest('.pb-next')) { step(1); return; }
    if (ev.target.closest('.pb-prev')) { step(-1); return; }
    openNowPlaying();
  });
  $$('.play-toggle').forEach((b) => b.addEventListener('click', (ev) => { ev.stopPropagation(); player.toggle(); }));
  $('#np-close').addEventListener('click', closeNowPlaying);
  $('#now-playing').addEventListener('click', (ev) => { if (ev.target.id === 'now-playing') closeNowPlaying(); });
  $('#np-next').addEventListener('click', () => step(1));
  $('#np-prev').addEventListener('click', () => step(-1));
  $('#np-fav').addEventListener('click', () => {
    if (!player.current) return;
    const on = store.toggleFavorite(player.current);
    $('#np-fav').classList.toggle('on', on);
    toast(on ? 'اتضافت للمفضلة ❤️' : 'اتشالت من المفضلة');
  });
  const vol = $('#np-volume');
  vol.value = Math.round(store.getState().volume * 100);
  vol.addEventListener('input', () => player.setVolume(vol.value / 100));
  $('#pb-vol').value = vol.value;
  $('#pb-vol').addEventListener('input', (e) => { player.setVolume(e.target.value / 100); vol.value = e.target.value; });

  $$('#sleep-options button[data-min]').forEach((b) => {
    b.addEventListener('click', () => {
      const min = Number(b.dataset.min);
      player.setSleep(min);
      toast(min ? `مؤقت النوم: هتقف بعد ${min} دقيقة` : 'اتلغى مؤقت النوم');
    });
  });

  window.addEventListener('player:state', updatePlayerUI);
  window.addEventListener('player:station', () => { updatePlayerUI(); if (player.current) markActive(player.current.id); });
  window.addEventListener('player:error', (ev) => toast(ev.detail.message, 'error'));
  window.addEventListener('player:sleep', renderSleepStatus);
  window.addEventListener('player:sleep-done', () => toast('مؤقت النوم خلّص — التشغيل وقف'));
  window.addEventListener('player:next', () => step(1));
  window.addEventListener('player:prev', () => step(-1));
  setInterval(renderSleepStatus, 1000);
}

function renderSleepStatus() {
  const s = player.sleep;
  const el = $('#sleep-status');
  if (!s) { el.textContent = 'مفيش مؤقت شغال'; el.classList.remove('on'); return; }
  el.textContent = 'باقي ' + formatClock(s.endsAt - Date.now());
  el.classList.add('on');
}

function openNowPlaying() {
  if (!player.current) return;
  renderNowPlaying();
  const sheet = $('#now-playing');
  const inner = sheet.querySelector('.sheet-inner');
  if (inner) inner.scrollTop = 0;
  sheet.classList.add('open');
  document.body.classList.add('no-scroll');
}

function closeNowPlaying() {
  $('#now-playing').classList.remove('open');
  document.body.classList.remove('no-scroll');
}

/* ================= التثبيت + الخدمة ================= */
let installEvent = null;
function wireInstall() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvent = e;
    $('#btn-install').classList.remove('hidden');
  });
  $('#btn-install').addEventListener('click', async () => {
    if (!installEvent) return;
    installEvent.prompt();
    await installEvent.userChoice;
    installEvent = null;
    $('#btn-install').classList.add('hidden');
  });
  window.addEventListener('appinstalled', () => $('#btn-install').classList.add('hidden'));
}

/* ================= بدء التشغيل ================= */
function wireNav() {
  $$('.tabbar button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  $('#btn-back').addEventListener('click', () => { showTab('countries'); window.history.replaceState({}, '', location.pathname); });
  $('#country-filter').addEventListener('input', debounce(renderCountries, 150));
  $('#countries-list').addEventListener('click', (ev) => {
    const card = ev.target.closest('.country-card');
    if (card) openCountry(card.dataset.code);
  });
  $$('.segmented button').forEach((b) => {
    b.addEventListener('click', () => {
      state.mode = b.dataset.mode;
      $$('.segmented button').forEach((x) => x.classList.toggle('active', x === b));
      const mapOn = state.mode === 'map';
      $('#country-map-wrap').classList.toggle('hidden', !mapOn);
      if (mapOn) renderCountryMap(); else countryMapSize();
    });
  });
  $('#clear-recents').addEventListener('click', () => { store.clearRecents(); renderRecents(); });
  window.addEventListener('hashchange', () => {
    const m = /^#country=([A-Z]{2})$/.exec(location.hash);
    if (m) openCountry(m[1]);
  });
}

async function boot() {
  wireNav();
  wireSearch();
  wirePlayerUI();
  wireInstall();
  if ('serviceWorker' in navigator && !location.search.includes('nosw')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
  }
  const last = store.getLastTab();
  showTab(['countries', 'map', 'search', 'favorites', 'recents'].includes(last) ? last : 'countries');
  await loadCountries();
  if (state.worldMapReady) updateWorldCounts(state.counts);
  const m = /^#country=([A-Z]{2})$/.exec(location.hash);
  if (m) openCountry(m[1]);
}

window.MJDPlayer = player;
window.MJDApp = { openCountry, showTab };
boot();
