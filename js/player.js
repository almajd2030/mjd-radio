// المشغّل: عنصر صوت واحد لكل التطبيق + مؤقت النوم + Media Session
import { reportClick } from './api.js';
import { addRecent, setVolume, getState } from './store.js';
import { FALLBACK_LOGO, countryName } from './config.js';

const audio = new Audio();
audio.preload = 'none';
audio.volume = getState().volume;

let current = null;         // المحطة الشغالة
let hls = null;             // نسخة hls.js لو محتاجة
let sleepTimer = null;      // { endsAt, timeoutId }
let loadToken = 0;

export const player = {
  get current() { return current; },
  get playing() { return !!current && !audio.paused; },
  get audio() { return audio; },
  get sleep() { return sleepTimer ? { endsAt: sleepTimer.endsAt } : null; },
  play,
  toggle,
  stop,
  setVolume: setVol,
  setSleep,
  clearSleep,
};

function emit(type, detail) {
  window.dispatchEvent(new CustomEvent('player:' + type, { detail }));
}

function loadHls() {
  if (window.Hls) return Promise.resolve(window.Hls);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/hls.js@1.5.20/dist/hls.min.js';
    s.onload = () => (window.Hls ? resolve(window.Hls) : reject(new Error('hls')));
    s.onerror = () => reject(new Error('hls-load'));
    document.head.appendChild(s);
  });
}

function artwork(station) {
  const list = [];
  if (station && station.favicon && /^https?:\/\//.test(station.favicon)) {
    list.push({ src: station.favicon, sizes: '512x512', type: 'image/png' });
  }
  list.push({ src: FALLBACK_LOGO, sizes: '512x512', type: 'image/svg+xml' });
  return list;
}

function updateMediaSession(station) {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: station.name,
      artist: [countryName(station.countrycode, station.country), station.tags.slice(0, 2).join(' · ')]
        .filter(Boolean).join(' — '),
      album: 'راديو محمود أبو المجد',
      artwork: artwork(station),
    });
    navigator.mediaSession.setActionHandler('play', () => toggle());
    navigator.mediaSession.setActionHandler('pause', () => toggle());
    navigator.mediaSession.setActionHandler('stop', () => stop());
    navigator.mediaSession.setActionHandler('nexttrack', () => emit('next'));
    navigator.mediaSession.setActionHandler('previoustrack', () => emit('prev'));
  } catch (_) { /* ignore */ }
}

function clearMediaSession() {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = 'none';
  } catch (_) { /* ignore */ }
}

function teardownHls() {
  if (hls) {
    try { hls.destroy(); } catch (_) { /* ignore */ }
    hls = null;
  }
}

async function attachSource(station) {
  const token = ++loadToken;
  teardownHls();
  audio.removeAttribute('src');
  audio.load();

  let url = station.url;
  // على صفحة https: نجرّب نسخة https من الرابط الأول لو الرابط http
  if (station.insecure && location.protocol === 'https:') {
    url = url.replace(/^http:\/\//i, 'https://');
  }
  if (token !== loadToken) return;

  const looksHls = station.hls || /\.m3u8(\?|$)/i.test(url);
  if (looksHls && !audio.canPlayType('application/vnd.apple.mpegurl')) {
    try {
      const Hls = await loadHls();
      if (token !== loadToken) return;
      if (Hls.isSupported()) {
        hls = new Hls({ enableWorker: true, lowLatencyMode: false });
        hls.loadSource(url);
        hls.attachMedia(audio);
        return;
      }
    } catch (_) { /* نكمل بالتشغيل المباشر */ }
  }
  audio.src = url;
}

async function play(station) {
  if (!station || !station.url) return;
  const sameStation = current && current.id === station.id;
  current = station;
  if (!sameStation) {
    addRecent(station);
    updateMediaSession(station);
    emit('station', station);
    await attachSource(station);
  }
  try {
    await audio.play();
    reportClick(station.id);
  } catch (e) {
    emit('error', { station, message: describeError(e) });
  }
  syncState();
}

function describeError(e) {
  const name = e && e.name ? e.name : '';
  if (name === 'NotAllowedError') return 'المتصفح محتاج تدوس زرار التشغيل تاني.';
  if (name === 'NotSupportedError') return 'صيغة البث دي مش مدعومة في المتصفح.';
  return 'المحطة مش راضية تشتغل دلوقتي. جرّب محطة تانية.';
}

function toggle() {
  if (!current) return;
  if (audio.paused) {
    audio.play().catch((e) => emit('error', { station: current, message: describeError(e) }));
  } else {
    audio.pause();
  }
}

function stop() {
  loadToken++;
  teardownHls();
  try { audio.pause(); } catch (_) { /* ignore */ }
  audio.removeAttribute('src');
  audio.load();
  current = null;
  clearMediaSession();
  emit('station', null);
  syncState();
}

function setVol(v) {
  audio.volume = Math.min(1, Math.max(0, v));
  setVolume(audio.volume);
  emit('volume', audio.volume);
}

function setSleep(minutes) {
  clearSleep();
  if (!minutes) return;
  const endsAt = Date.now() + minutes * 60000;
  const timeoutId = setTimeout(() => {
    sleepTimer = null;
    if (current) {
      audio.pause();
      emit('sleep-done');
    }
    emit('sleep', null);
    syncState();
  }, minutes * 60000);
  sleepTimer = { endsAt, timeoutId };
  emit('sleep', { endsAt });
}

function clearSleep() {
  if (sleepTimer) {
    clearTimeout(sleepTimer.timeoutId);
    sleepTimer = null;
    emit('sleep', null);
  }
}

function syncState() {
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.playbackState = current && !audio.paused ? 'playing' : 'paused';
    } catch (_) { /* ignore */ }
  }
  emit('state', { playing: !audio.paused, station: current });
}

audio.addEventListener('playing', syncState);
audio.addEventListener('pause', syncState);
audio.addEventListener('stalled', () => emit('buffering', true));
audio.addEventListener('waiting', () => emit('buffering', true));
audio.addEventListener('playing', () => emit('buffering', false));
audio.addEventListener('error', () => {
  if (!current) return;
  emit('error', { station: current, message: 'تعذّر الاتصال بالبث. جرّب محطة تانية أو حاول تاني.' });
  syncState();
});
