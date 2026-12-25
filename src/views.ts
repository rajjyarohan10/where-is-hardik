import { cityOf, codeOf, getAirport } from './airports';
import { photoFor } from './aircraft';
import { CONFIG } from './config';
import { distanceNm } from './geo';
import { esc, timeHtml } from './time';
import type { FlightsFile, LiveFlight } from './types';

export function phaseOf(f: LiveFlight): string {
  if (f.phase) return f.phase;
  if (f.gsKt < 40 && f.altFt < 1000) return f.progress < 0.5 ? 'Preflight / taxi' : 'Arrived';
  if (f.altFt >= f.cruiseAltFt - 1000) return 'Cruising';
  return f.progress < 0.5 ? 'Climbing' : 'Descending';
}

/** Values for every [data-bind] element in the live card. */
export function liveValues(f: LiveFlight): Record<string, string> {
  const alt = f.altFt < 100 ? 'On ground' : `${(Math.round(f.altFt / 100) * 100).toLocaleString('en-US')} ft`;
  return {
    phase: phaseOf(f),
    alt,
    gs: `${Math.round(f.gsKt)} kt`,
    hdg: `${String(Math.round(f.hdg) % 360).padStart(3, '0')}°`,
    remaining: `${Math.round(f.remainingNm).toLocaleString('en-US')} nm`,
    pct: `${Math.round(f.progress * 100)}%`,
    bar: `${(f.progress * 100).toFixed(1)}%`,
    eta: f.eta ? timeHtml(f.eta) : '—',
    etd: f.departedAt ? timeHtml(f.departedAt) : '—',
  };
}

const BASE = import.meta.env.BASE_URL;

function captainHtml(): string {
  const label = "Captain Hardik's oneworld virtual profile";
  return `<a class="captain" href="${CONFIG.profileUrl}" title="${esc(label)}">
      <img src="${BASE}captain.jpg" alt="${esc(label)}" width="56" height="56" /></a>`;
}

function photoHtml(callsign: string, aircraftType: string): string {
  const p = photoFor(callsign, aircraftType);
  if (!p) return '';
  return `<figure class="photo">
      <img src="${BASE}aircraft/${p.file}" alt="Qatar Airways ${esc(p.label)}" loading="lazy" />
      <figcaption>Photo: <a href="${esc(p.source)}" target="_blank" rel="noopener">${esc(p.by)}, ${esc(p.license)}</a></figcaption>
    </figure>`;
}

export function liveCardHtml(f: LiveFlight): string {
  const reg = f.registration ? `<div><dt>Registration</dt><dd>${esc(f.registration)}</dd></div>` : '';
  return `
    <div class="head"><div>
      <div class="eyebrow"><span class="dot live"></span>Live now</div>
      <h1>Hardik is flying <span aria-hidden="true">✈️</span></h1>
      <p class="sub">${esc(f.callsign)} · ${esc(f.aircraftType)}</p>
    </div>${captainHtml()}</div>
    <div class="route">
      <b>${esc(codeOf(f.dep))}</b>
      <span class="track"><i data-bind="bar"></i></span>
      <b>${esc(codeOf(f.arr))}</b>
    </div>
    <p class="cities">${esc(cityOf(f.dep))} → ${esc(cityOf(f.arr))}</p>
    <dl class="kv">
      <div><dt>Status</dt><dd data-bind="phase"></dd></div>
      <div><dt>Arrives (ETA)</dt><dd data-bind="eta"></dd></div>
    </dl>
    <button class="more" type="button" data-action="toggle" aria-expanded="false">Flight details</button>
    <div class="details" hidden>
      ${photoHtml(f.callsign, f.aircraftType)}
      <dl class="kv grid">
        <div><dt>Altitude</dt><dd data-bind="alt"></dd></div>
        <div><dt>Ground speed</dt><dd data-bind="gs"></dd></div>
        <div><dt>Heading</dt><dd data-bind="hdg"></dd></div>
        <div><dt>Distance to go</dt><dd data-bind="remaining"></dd></div>
        <div><dt>Departed</dt><dd data-bind="etd"></dd></div>
        <div><dt>Progress</dt><dd data-bind="pct"></dd></div>
        <div><dt>Aircraft</dt><dd>${esc(f.aircraftType)}</dd></div>
        ${reg}
      </dl>
    </div>`;
}

function updatedText(updated: string | null): string {
  if (!updated) return 'never';
  const d = new Date(`${updated}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return esc(updated);
  return d.toLocaleDateString('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
}

export function restingCardHtml(data: FlightsFile | null, selected: number | null): string {
  let list: string;
  if (!data) {
    list = '<p class="muted">Loading recent flights…</p>';
  } else if (data.flights.length === 0) {
    list = '<p class="muted">No flights recorded yet.</p>';
  } else {
    const items = data.flights.map((fl, i) => {
      const open = i === selected;
      const a = getAirport(fl.dep);
      const b = getAirport(fl.arr);
      const dist = a && b ? `${Math.round(distanceNm([a.lat, a.lon], [b.lat, b.lon])).toLocaleString('en-US')} nm` : '—';
      const detail = open
        ? `<div class="detail">${photoHtml(fl.callsign, fl.aircraftType)}<dl class="kv grid">
            <div><dt>From</dt><dd>${esc(a ? `${a.city} (${a.iata})` : fl.dep)}</dd></div>
            <div><dt>To</dt><dd>${esc(b ? `${b.city} (${b.iata})` : fl.arr)}</dd></div>
            <div><dt>Flight time</dt><dd>${esc(fl.duration)}</dd></div>
            <div><dt>Distance</dt><dd>${dist}</dd></div>
            <div><dt>Aircraft</dt><dd>${esc(fl.aircraftType)}</dd></div>
            <div><dt>Registration</dt><dd>${esc(fl.registration ?? '—')}</dd></div>
          </dl></div>`
        : '';
      return `<li class="${open ? 'open' : ''}">
        <button type="button" data-action="pick" data-i="${i}" aria-expanded="${open}">
          <span class="r"><b>${esc(codeOf(fl.dep))}</b> → <b>${esc(codeOf(fl.arr))}</b></span>
          <span class="m">${esc(fl.callsign)} · ${esc(fl.when)}</span>
        </button>${detail}</li>`;
    });
    list = `<ul class="flights">${items.join('')}</ul>`;
  }
  const note = data?.note ? ` ${esc(data.note)}` : '';
  return `
    <div class="head"><div>
      <div class="eyebrow"><span class="dot rest"></span>Offline</div>
      <h1>Hardik is resting <span aria-hidden="true">😴</span></h1>
      <p class="sub">Not flying right now. Recent flights:</p>
    </div>${captainHtml()}</div>
    ${list}
    <p class="foot">Last updated ${updatedText(data?.updated ?? null)}.${note}</p>`;
}

export function offlineCardHtml(): string {
  return `
    <div class="eyebrow"><span class="dot warn"></span>No signal</div>
    <h1>Can't reach live data</h1>
    <p class="sub">That doesn't mean Hardik is resting. We just can't tell right now. Retrying…</p>`;
}
