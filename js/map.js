// الخريطة: خريطة عالم لاختيار الدولة + خريطة الدولة بدبابيس المحطات
import { TILE_URL, TILE_ATTRIB, countryName, ARAB_SET } from './config.js';

const LEAFLET_JS = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js';
const LEAFLET_CSS = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css';

let leafletPromise = null;
let geoPromise = null;
let worldInstance = null;
let countryInstance = null;

export function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = LEAFLET_CSS;
    document.head.appendChild(link);
    const s = document.createElement('script');
    s.src = LEAFLET_JS;
    s.async = true;
    s.onload = () => (window.L ? resolve(window.L) : reject(new Error('leaflet')));
    s.onerror = () => reject(new Error('leaflet-load'));
    document.head.appendChild(s);
  });
  return leafletPromise;
}

export function loadGeo() {
  if (geoPromise) return geoPromise;
  geoPromise = fetch('./data/countries.json')
    .then((r) => {
      if (!r.ok) throw new Error('geo ' + r.status);
      return r.json();
    })
    .catch((e) => {
      geoPromise = null;
      throw e;
    });
  return geoPromise;
}

function baseMap(el, opts = {}) {
  const L = window.L;
  const map = L.map(el, {
    center: opts.center || [24, 15],
    zoom: opts.zoom || 2,
    minZoom: opts.minZoom || 1,
    zoomSnap: 0.25,
    maxZoom: opts.maxZoom || 7,
    worldCopyJump: true,
    zoomControl: true,
    attributionControl: true,
    preferCanvas: true,
  });
  L.tileLayer(TILE_URL, {
    attribution: TILE_ATTRIB,
    maxZoom: 19,
    detectRetina: false,
  }).addTo(map);
  return map;
}

/* ---------- خريطة العالم ---------- */
function ringCentroid(feature) {
  const polys = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  let best = null; let bestArea = 0;
  for (const poly of polys) {
    const ring = poly[0] || [];
    let area = 0;
    for (let i = 0; i < ring.length - 1; i++) area += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
    area = Math.abs(area) / 2;
    if (area > bestArea) { bestArea = area; best = ring; }
  }
  if (!best || !best.length) return null;
  let sx = 0; let sy = 0;
  for (const pt of best) { sx += pt[0]; sy += pt[1]; }
  return [sy / best.length, sx / best.length];
}

export async function initWorldMap(el, { onSelect, counts }) {
  const L = await loadLeaflet();
  const geo = await loadGeo();
  const map = L.map(el, {
    center: [24, 16], zoom: 2, minZoom: 1, zoomSnap: 0.25, maxZoom: 6,
    zoomControl: true, attributionControl: false, worldCopyJump: true, preferCanvas: true,
  });
  const countMap = counts || new Map();

  const styleFor = (code) => {
    const has = countMap.has(code);
    return {
      fillColor: has ? '#7c5cff' : '#5ef2d6',
      fillOpacity: has ? 0.42 : 0.06,
      color: has ? '#a99bff' : '#3a4870',
      weight: has ? 0.9 : 0.5,
    };
  };
  const layer = L.geoJSON(geo, {
    style: (f) => styleFor(f.properties.c),
    onEachFeature: (f, lyr) => {
      const code = f.properties.c;
      const n = countMap.get(code) || 0;
      const label = countryName(code) + (n ? ` — ${n} محطة` : ' — مفيش محطات');
      lyr.bindTooltip(label, { sticky: true, direction: 'top', className: 'map-tip' });
      lyr.on('mouseover', () => lyr.setStyle({ weight: 1.8, color: '#8ff5e0', fillOpacity: 0.62 }));
      lyr.on('mouseout', () => layer.resetStyle(lyr));
      lyr.on('click', () => onSelect(code, countryName(code)));
    },
  }).addTo(map);

  // أسماء الدول: تظهر لما المستخدم يقرّب
  const labels = L.layerGroup();
  geo.features.forEach((f) => {
    const code = f.properties.c;
    const n = countMap.get(code) || 0;
    const isArab = ARAB_SET.has(code);
    if (!(n >= 40 || (isArab && n > 0))) return;
    const c = ringCentroid(f);
    if (!c) return;
    const marker = L.marker(c, {
      icon: L.divIcon({
        className: 'country-label',
        html: `<span>${countryName(code)}</span><b>${n}</b>`,
        iconSize: [0, 0],
      }),
      keyboard: false,
      zIndexOffset: 500,
    });
    marker.on('click', () => onSelect(code, countryName(code)));
    labels.addLayer(marker);
  });
  const syncLabels = () => {
    const show = map.getZoom() >= 2.25;
    if (show && !map.hasLayer(labels)) map.addLayer(labels);
    if (!show && map.hasLayer(labels)) map.removeLayer(labels);
  };
  map.on('zoomend', syncLabels);

  try { map.fitBounds([[-56, -166], [76, 176]], { padding: [6, 6] }); } catch (_) { /* ignore */ }
  syncLabels();
  worldInstance = { map, layer, countMap, styleFor, labels };
  return worldInstance;
}

export function updateWorldCounts(counts) {
  if (!worldInstance) return;
  worldInstance.countMap = counts;
  worldInstance.layer.setStyle((f) => worldInstance.styleFor(f.properties.c));
}

export function worldMapSize() {
  if (worldInstance) setTimeout(() => worldInstance.map.invalidateSize(), 60);
}

export function worldFlyTo(code) {
  if (!worldInstance) return;
  const lyr = worldInstance.layer.getLayers().find((l) => l.feature && l.feature.properties.c === code);
  if (!lyr) return;
  worldInstance.map.fitBounds(lyr.getBounds(), { padding: [20, 20], maxZoom: 5 });
  lyr.openTooltip();
}

/* ---------- خريطة الدولة ---------- */
export async function initCountryMap(el, { stations, onPlay, code }) {
  const L = await loadLeaflet();
  const map = baseMap(el, { center: [20, 20], zoom: 4, maxZoom: 9 });
  const withGeo = stations.filter((s) => s.geo);
  const markers = [];

  withGeo.forEach((st) => {
    const m = L.circleMarker(st.geo, {
      radius: 6,
      color: '#8ff5e0',
      weight: 1.4,
      fillColor: '#7c5cff',
      fillOpacity: 0.9,
    }).addTo(map);
    m.bindTooltip(st.name, { direction: 'top', className: 'map-tip' });
    m.on('click', () => onPlay(st));
    markers.push(m);
  });

  let bounds = null;
  try {
    const geo = await loadGeo();
    const f = geo.features.find((x) => x.properties.c === code);
    if (f) {
      const b = L.geoJSON(f).getBounds();
      if (b.isValid()) bounds = b;
    }
  } catch (_) { /* ignore */ }
  if (!bounds && markers.length) {
    const g = L.featureGroup(markers).getBounds();
    if (g.isValid()) bounds = g;
  }
  if (bounds) map.fitBounds(bounds, { padding: [18, 18], maxZoom: 7 });

  countryInstance = { map, markers };
  setTimeout(() => map.invalidateSize(), 80);
  return countryInstance;
}

export function destroyCountryMap() {
  if (countryInstance) {
    try { countryInstance.map.remove(); } catch (_) { /* ignore */ }
    countryInstance = null;
  }
}

export function countryMapSize() {
  if (countryInstance) setTimeout(() => countryInstance.map.invalidateSize(), 60);
}
