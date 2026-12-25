import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './style.css';
import { cityOf, codeOf, getAirport } from './airports';
import { CONFIG, LIVE_SOURCE } from './config';
import { demoFlight } from './demo';
import { bearingDeg, distanceNm, greatCircle, type LatLon } from './geo';
import { startGlobe } from './globe';
import { PLANE_PATH } from './planeShape';
import { TrafficLayer } from './traffic';
import type { FlightsFile, LiveFlight } from './types';
import { LiveStore, fetchRelay } from './relay';
import { fetchPlanes } from './vatsim';
import { liveCardHtml, liveValues, offlineCardHtml, restingCardHtml } from './views';

const AMBER = '#ffb020';
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const isDesktop = () => matchMedia('(min-width: 720px)').matches;

// ---------- state ----------
type Mode = 'boot' | 'flying' | 'resting' | 'offline';
let mode: Mode = 'boot';
let cardKey = '';
let revealed = false;
let selectedPast: number | null = null;
let flightsData: FlightsFile | null = null;
let staticFlights: FlightsFile = { updated: null, flights: [] };
let flightsKey = '';
const relayMode = LIVE_SOURCE === 'relay';
const store = new LiveStore();
let demoMode: 'flying' | 'resting' = new URLSearchParams(location.search).get('demo') === 'resting' ? 'resting' : 'flying';

// ---------- map ----------
const card = $('card');
const map = L.map('map', { zoomControl: false, worldCopyJump: true, minZoom: 2, zoomSnap: 0.5 }).setView([25, 50], 3);
L.tileLayer(CONFIG.tiles, { maxZoom: 12, maxNativeZoom: 16, attribution: CONFIG.tilesAttribution }).addTo(map);
L.control.zoom({ position: 'topright' }).addTo(map);
const routeGroup = L.layerGroup().addTo(map);
const traffic = new TrafficLayer(map, CONFIG.maxTraffic);

interface LiveLayers {
  marker: L.Marker;
  trail: L.Polyline;
  ahead: L.Polyline;
  pts: LatLon[];
  lastProgress: number;
}
let live: LiveLayers | null = null;
let restPin: L.Marker | null = null;

function ll(icao: string): LatLon | null {
  const a = getAirport(icao);
  return a ? [a.lat, a.lon] : null;
}

function addAirport(icao: string): void {
  const p = ll(icao);
  if (!p) return;
  L.circleMarker(p, { radius: 5, color: '#0b1020', weight: 2, fillColor: AMBER, fillOpacity: 1, interactive: false })
    .bindTooltip(codeOf(icao), { permanent: true, direction: 'top', offset: [0, -6], className: 'apt-label' })
    .addTo(routeGroup);
}

function hardikIcon(hdg: number): L.DivIcon {
  return L.divIcon({
    className: 'hk-icon',
    html: `<span class="hk-pulse"></span><svg class="hk-plane" viewBox="0 0 24 24" style="transform:rotate(${hdg}deg)"><path d="${PLANE_PATH}"/></svg>`,
    iconSize: [44, 44],
    iconAnchor: [22, 22],
  });
}

function clearMapLayers(): void {
  routeGroup.clearLayers();
  live?.marker.remove();
  live = null;
  restPin?.remove();
  restPin = null;
}

function initLive(f: LiveFlight): void {
  addAirport(f.dep);
  addAirport(f.arr);
  const marker = L.marker([f.lat, f.lon], {
    icon: hardikIcon(f.hdg),
    title: `Hardik · ${f.callsign}`,
    alt: `Hardik's plane, ${f.callsign}`,
    zIndexOffset: 1000,
  }).addTo(map);
  marker.on('click', () => setExpanded(!!card.querySelector<HTMLElement>('.details')?.hidden));
  const trail = L.polyline([], { color: AMBER, weight: 3, opacity: 0.9 }).addTo(routeGroup);
  const ahead = L.polyline([], { color: AMBER, weight: 2, opacity: 0.5, dashArray: '6 8' }).addTo(routeGroup);
  live = { marker, trail, ahead, pts: [], lastProgress: f.progress };
}

function updateLive(f: LiveFlight): void {
  if (!live) return;
  const pos: LatLon = [f.lat, f.lon];
  if (f.progress < live.lastProgress) live.pts = []; // demo loop restarted
  live.lastProgress = f.progress;
  const last = live.pts[live.pts.length - 1];
  if (!last || distanceNm(last, pos) > 0.5) live.pts.push(pos);
  live.marker.setLatLng(pos);
  const svg = live.marker.getElement()?.querySelector<SVGElement>('.hk-plane');
  if (svg) svg.style.transform = `rotate(${f.hdg}deg)`;
  live.trail.setLatLngs(live.pts);
  const dest = ll(f.arr);
  live.ahead.setLatLngs(dest ? greatCircle(pos, dest, 48) : []);

  for (const [key, val] of Object.entries(liveValues(f))) {
    const el = card.querySelector<HTMLElement>(`[data-bind="${key}"]`);
    if (!el) continue;
    if (key === 'bar') el.style.width = val;
    else if (el.innerHTML !== val) el.innerHTML = val;
  }
}

function setExpanded(on: boolean): void {
  const details = card.querySelector<HTMLElement>('.details');
  const btn = card.querySelector<HTMLElement>('[data-action="toggle"]');
  if (!details || !btn) return;
  details.hidden = !on;
  btn.setAttribute('aria-expanded', String(on));
  btn.textContent = on ? 'Hide details' : 'Flight details';
  if (on) card.scrollTop = 0;
}

// ---------- resting ----------
function restPosition(): LatLon | null {
  const f = flightsData?.flights[0];
  return f ? ll(f.arr) : null;
}

function renderResting(focusIndex?: number): void {
  card.innerHTML = restingCardHtml(flightsData, selectedPast);
  if (focusIndex !== undefined) card.querySelector<HTMLElement>(`[data-i="${focusIndex}"]`)?.focus();
}

function drawRestPin(): void {
  restPin?.remove();
  restPin = null;
  const pos = restPosition();
  const f = flightsData?.flights[0];
  if (!pos || !f) return;
  restPin = L.marker(pos, {
    icon: L.divIcon({ className: 'rest-icon', html: '😴', iconSize: [36, 36], iconAnchor: [18, 18] }),
    interactive: false,
    keyboard: false,
  })
    .bindTooltip(`Resting in ${cityOf(f.arr)}`, { permanent: true, direction: 'top', offset: [0, -16], className: 'apt-label' })
    .addTo(map);
}

function showPast(i: number | null): void {
  routeGroup.clearLayers();
  restPin?.remove(); // its label would peek in at the screen edge while a route is shown
  restPin = null;
  const f = i === null ? undefined : flightsData?.flights[i];
  const a = f ? ll(f.dep) : null;
  const b = f ? ll(f.arr) : null;
  if (f && a && b) {
    L.polyline(greatCircle(a, b), { color: AMBER, weight: 3, opacity: 0.9 }).addTo(routeGroup);
    addAirport(f.dep);
    addAirport(f.arr);
    fit(L.latLngBounds([a, b]), 6);
  } else {
    drawRestPin();
    viewForCurrent(true);
  }
}

// ---------- view ----------
function fit(bounds: L.LatLngBounds, maxZoom: number, animate = true): void {
  const opts: L.FitBoundsOptions = isDesktop()
    ? { paddingTopLeft: [410, 70], paddingBottomRight: [60, 60], maxZoom }
    : { paddingTopLeft: [30, 90], paddingBottomRight: [30, Math.min(window.innerHeight * 0.55, 380)], maxZoom };
  if (animate) map.flyToBounds(bounds, { ...opts, duration: 1.4 });
  else map.fitBounds(bounds, { ...opts, animate: false });
}

function viewForCurrent(animate: boolean): void {
  if (mode === 'flying' && live) {
    // frame the plane, where it's headed, and where this visit's trail began
    const bounds = L.latLngBounds([live.marker.getLatLng()]);
    for (const p of live.ahead.getLatLngs().slice(-1) as L.LatLng[]) bounds.extend(p);
    for (const p of live.trail.getLatLngs().slice(0, 1) as L.LatLng[]) bounds.extend(p);
    fit(bounds.pad(0.1), 6, animate);
  } else if (mode === 'resting') {
    const pos = restPosition();
    if (pos) fit(L.latLngBounds([pos[0] - 5, pos[1] - 8], [pos[0] + 5, pos[1] + 8]), 5, animate);
  }
}

// ---------- mode switching ----------
function setMode(next: Mode, f: LiveFlight | null): boolean {
  const key = next === 'flying' && f ? `flying|${f.callsign}|${f.dep}|${f.arr}` : next;
  if (key === cardKey) return false;
  cardKey = key;
  mode = next;
  selectedPast = null;
  clearMapLayers();
  const sr = $('sr-status');
  if (next === 'flying' && f) {
    card.innerHTML = liveCardHtml(f);
    initLive(f);
    // the plane's true heading to the destination, so the icon is right before the first update
    const dest = ll(f.arr);
    if (dest) live?.marker.getElement()?.querySelector<SVGElement>('.hk-plane')?.style.setProperty('transform', `rotate(${bearingDeg([f.lat, f.lon], dest)}deg)`);
    sr.textContent = `Hardik is flying ${f.callsign} from ${cityOf(f.dep)} to ${cityOf(f.arr)}.`;
  } else if (next === 'resting') {
    renderResting();
    drawRestPin();
    sr.textContent = 'Hardik is resting.';
  } else {
    card.innerHTML = offlineCardHtml();
    sr.textContent = "Can't reach live data.";
  }
  return true;
}

function tick(): void {
  let f: LiveFlight | null = null;
  try {
    f = relayMode ? store.current() : demoMode === 'flying' ? demoFlight() : null;
  } catch {
    if (setMode('offline', null) && revealed) viewForCurrent(true);
    return;
  }
  const changed = f ? setMode('flying', f) : setMode('resting', null);
  if (f) updateLive(f);
  if (changed && revealed) viewForCurrent(true);
}

// ---------- traffic ----------
const trafficBtn = $('traffic-toggle');
let trafficOn = true;
let trafficOk = true;
function paintTrafficBtn(): void {
  trafficBtn.setAttribute('aria-pressed', String(trafficOn));
  trafficBtn.textContent = !trafficOk ? 'Other planes: unavailable' : `Other planes${trafficOn ? ` · ${traffic.count}` : ''}`;
}
async function pollTraffic(): Promise<void> {
  if (document.hidden) return;
  try {
    traffic.setPlanes(await fetchPlanes(AbortSignal.timeout(15_000)));
    trafficOk = true;
  } catch {
    trafficOk = false;
  }
  paintTrafficBtn();
}
trafficBtn.addEventListener('click', () => {
  trafficOn = !trafficOn;
  traffic.setEnabled(trafficOn);
  paintTrafficBtn();
});
document.addEventListener('visibilitychange', () => {
  void pollTraffic();
  void pollRelay();
});

// ---------- live data from the relay ----------
let lastRelayAttempt = 0;
async function pollRelay(): Promise<void> {
  if (!relayMode || document.hidden) return;
  const now = Date.now();
  // oneworld virtual allows one request a minute. The relay enforces it too; this keeps us polite.
  if (now - lastRelayAttempt < CONFIG.livePollMs - 1000) return;
  lastRelayAttempt = now;
  try {
    store.ingest(await fetchRelay());
    rebuildFlights();
  } catch {
    // keep showing the last good data; store.current() raises once it is too old
  }
}

/** Recent flights: the relay's log first, topped up with the hand-entered ones. */
function rebuildFlights(): void {
  if (!relayMode) {
    flightsData = staticFlights;
  } else {
    const logged = store.history;
    const seen = new Set(logged.map((f) => f.callsign));
    const filler = staticFlights.flights.filter((f) => !seen.has(f.callsign)).slice(0, Math.max(0, 3 - logged.length));
    flightsData = {
      updated: new Date().toISOString().slice(0, 10),
      note: filler.length ? 'Older flights were entered by hand.' : undefined,
      flights: [...logged, ...filler],
    };
  }
  const key = JSON.stringify(flightsData);
  if (key === flightsKey) return;
  flightsKey = key;
  if (mode === 'resting') {
    renderResting();
    drawRestPin();
  }
}

// ---------- events ----------
card.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
  if (!el) return;
  if (el.dataset.action === 'toggle') {
    setExpanded(el.getAttribute('aria-expanded') !== 'true');
  } else if (el.dataset.action === 'pick') {
    const i = Number(el.dataset.i);
    selectedPast = selectedPast === i ? null : i;
    renderResting(i);
    showPast(selectedPast);
  }
});

const demoBar = $('demo');
if (!relayMode) {
  demoBar.hidden = false;
  const buttons = demoBar.querySelectorAll<HTMLButtonElement>('[data-demo]');
  const paint = () => buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.demo === demoMode)));
  paint();
  buttons.forEach((b) =>
    b.addEventListener('click', () => {
      demoMode = b.dataset.demo as 'flying' | 'resting';
      history.replaceState(null, '', `?demo=${demoMode}`);
      paint();
      tick();
    }),
  );
}

// ---------- boot ----------
async function loadFlights(): Promise<void> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}flights.json`, { cache: 'no-cache' });
    if (!res.ok) throw new Error(String(res.status));
    staticFlights = (await res.json()) as FlightsFile;
  } catch {
    staticFlights = { updated: null, note: "Couldn't load recent flights.", flights: [] };
  }
  rebuildFlights();
}

async function boot(): Promise<void> {
  const loader = $('loader');
  const a = ll('OTHH')!;
  const b = ll('KMIA')!;
  const stopGlobe = startGlobe($<HTMLCanvasElement>('globe'), a, b, [codeOf('OTHH'), codeOf('KMIA')]);

  const data = Promise.allSettled([loadFlights(), pollTraffic(), pollRelay()]);
  await Promise.race([Promise.all([sleep(CONFIG.loaderMinMs), data]), sleep(CONFIG.loaderMaxMs)]);

  tick();
  paintTrafficBtn();
  loader.classList.add('hide');
  revealed = true;
  viewForCurrent(true);
  setTimeout(() => {
    stopGlobe();
    loader.remove();
  }, 800);

  setInterval(tick, 1000);
  setInterval(() => void pollTraffic(), CONFIG.trafficPollMs);
  setInterval(() => void pollRelay(), CONFIG.livePollMs);
}

void boot();
