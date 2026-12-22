// عناصر واجهة مشتركة
import { FALLBACK_LOGO, countryName } from './config.js';

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

export function debounce(fn, ms = 350) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

export function toast(message, kind = 'info') {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.className = 'toast show ' + kind;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { el.className = 'toast'; }, 3800);
}

export function logoSrc(station) {
  const f = station && station.favicon;
  return f && /^https?:\/\//i.test(f) ? f : FALLBACK_LOGO;
}

export function stationMeta(station) {
  const bits = [];
  if (station.countrycode) bits.push(countryName(station.countrycode, station.country));
  if (station.bitrate) bits.push(station.bitrate + 'kbps');
  if (station.codec) bits.push(station.codec);
  return bits.join(' · ');
}

const LOGO_ONERROR = "this.onerror=null;this.src='" + FALLBACK_LOGO + "'";

export function stationRow(station, { showCountry = false, active = false, fav = false } = {}) {
  const tags = station.tags.slice(0, 2).map((t) => `<span class="tag">${esc(t)}</span>`).join('');
  const country = showCountry ? `<span class="tag country">${esc(countryName(station.countrycode, station.country))}</span>` : '';
  return `
    <li class="station${active ? ' active' : ''}" data-id="${esc(station.id)}">
      <button class="station-play" data-act="play" aria-label="تشغيل ${esc(station.name)}">
        <img class="station-logo" loading="lazy" decoding="async" src="${esc(logoSrc(station))}"
             onerror="${LOGO_ONERROR}" alt="">
        <span class="play-badge" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>
        </span>
      </button>
      <div class="station-info" data-act="play">
        <p class="station-name">${esc(station.name)}</p>
        <p class="station-sub">${tags}${country}</p>
      </div>
      <button class="icon-btn fav-btn${fav ? ' on' : ''}" data-act="fav" aria-label="المفضلة" aria-pressed="${fav}">
        <svg viewBox="0 0 24 24" width="20" height="20"><path d="M12 21s-7.5-4.6-9.3-9A5.4 5.4 0 0 1 12 6.3 5.4 5.4 0 0 1 21.3 12c-1.8 4.4-9.3 9-9.3 9z" fill="currentColor"/></svg>
      </button>
    </li>`;
}

export function emptyState(icon, title, text) {
  return `<div class="empty"><div class="empty-icon">${icon}</div><h3>${esc(title)}</h3><p>${esc(text)}</p></div>`;
}

export function skeletonRows(n = 8) {
  let out = '';
  for (let i = 0; i < n; i++) {
    out += `<li class="station skeleton"><span class="sk-logo"></span><span class="sk-lines"><span></span><span></span></span></li>`;
  }
  return out;
}

export function formatClock(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
}
