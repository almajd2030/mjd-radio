// تخزين محلي: المفضلة، آخر ما سمعت، إعدادات
import { STORE_KEY, RECENTS_MAX } from './config.js';

const DEFAULTS = { favorites: [], recents: [], volume: 0.85, lastStation: null, lastTab: 'countries' };

function read() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return { ...DEFAULTS };
    const obj = JSON.parse(raw);
    return { ...DEFAULTS, ...obj };
  } catch (_) {
    return { ...DEFAULTS };
  }
}

let state = read();

function write() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (_) { /* ignore */ }
}

export function getState() { return state; }

export function isFavorite(id) {
  return state.favorites.some((s) => s.id === id);
}

export function toggleFavorite(station) {
  if (isFavorite(station.id)) {
    state.favorites = state.favorites.filter((s) => s.id !== station.id);
  } else {
    state.favorites = [station, ...state.favorites];
  }
  write();
  return isFavorite(station.id);
}

export function getFavorites() { return state.favorites; }

export function addRecent(station) {
  state.recents = [station, ...state.recents.filter((s) => s.id !== station.id)].slice(0, RECENTS_MAX);
  state.lastStation = station;
  write();
}

export function getRecents() { return state.recents; }

export function clearRecents() {
  state.recents = [];
  write();
}

export function setVolume(v) {
  state.volume = Math.min(1, Math.max(0, v));
  write();
}

export function setLastTab(tab) {
  state.lastTab = tab;
  write();
}

export function getLastTab() { return state.lastTab; }

export function setLastStation(station) {
  state.lastStation = station;
  write();
}

export function getLastStation() { return state.lastStation; }
