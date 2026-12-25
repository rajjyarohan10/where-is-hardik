import { registerAirport } from './airports';
import { CONFIG } from './config';
import { destination, distanceNm, type LatLon } from './geo';
import { durationText, whenText } from './time';
import type { LiveFlight, PastFlight } from './types';

interface WireAirport { icao: string; iata: string; name: string; lat: number; lon: number }
interface WireFlight {
  id: string; callsign: string; status: string;
  lat: number; lon: number; altM: number; gsMps: number; hdg: number; onGround: boolean;
  remainingM: number | null; etaIso: string | null;
  dep: WireAirport; arr: WireAirport; aircraftType: string; registration: string;
}
interface WireHistory {
  id: string; callsign: string; aircraftType: string; registration: string;
  dep: WireAirport; arr: WireAirport; startedAt: number; endedAt: number;
}
export interface WirePayload { ageMs: number; flight: WireFlight | null; history: WireHistory[] }

const M_PER_NM = 1852;
const KT_PER_MPS = 1.943844;
const FT_PER_M = 3.28084;
/** After this long without a good update we say "can't reach live data". */
const STALE_MS = 5 * 60_000;
/** Don't extrapolate forever: after this, hold position. */
const MAX_EXTRAPOLATE_S = 180;
/** A fresh real position is eased in over this long, so the plane never jumps. */
const BLEND_MS = 4000;

const STATUS_LABEL: Record<string, string> = {
  CRUISE: 'Cruising', CLIMB: 'Climbing', DESCENT: 'Descending', APPROACH: 'On approach', LANDING: 'Landing',
  TAKEOFF: 'Taking off', TAXI: 'Taxiing', BOARDING: 'Boarding', PAUSED: 'Paused', LANDED: 'Landed',
};
function phaseLabel(status: string): string {
  const k = status.replace('FLIGHT_STATUS_', '');
  return STATUS_LABEL[k] ?? k.charAt(0) + k.slice(1).toLowerCase().replace(/_/g, ' ');
}

/** "Chhatrapati Shivaji Maharaj International Airport" -> "Chhatrapati Shivaji Maharaj" */
function shortName(name: string): string {
  return name.replace(/\b(International|Intl|Airport)\b/gi, '').replace(/\s+/g, ' ').trim() || name;
}
function register(a: WireAirport): void {
  registerAirport({ icao: a.icao, iata: a.iata, name: a.name, city: shortName(a.name), lat: a.lat, lon: a.lon });
}

export async function fetchRelay(): Promise<WirePayload> {
  const res = await fetch(`${CONFIG.relayUrl}/live`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`relay returned ${res.status}`);
  return (await res.json()) as WirePayload;
}

const wrapLon = (d: number) => ((d + 540) % 360) - 180;

interface Held { flight: WireFlight | null; receivedAt: number }

/**
 * Holds the latest snapshot and answers "where is the plane right now?" by projecting it
 * along its heading at its ground speed, easing into each new real position.
 */
export class LiveStore {
  history: PastFlight[] = [];
  private held: Held | null = null;
  private lastOkAt = 0;
  private offset: { dLat: number; dLon: number; at: number } | null = null;

  ingest(p: WirePayload, now = Date.now()): void {
    const prev = this.held;
    const prevPos = prev?.flight ? this.extrapolate(prev, now) : null;
    if (p.flight) { register(p.flight.dep); register(p.flight.arr); }
    for (const h of p.history) { register(h.dep); register(h.arr); }

    this.held = { flight: p.flight, receivedAt: now - Math.max(0, p.ageMs) };
    this.offset = null;
    if (prevPos && p.flight && prev?.flight?.id === p.flight.id) {
      const np = this.extrapolate(this.held, now);
      this.offset = { dLat: prevPos[0] - np[0], dLon: wrapLon(prevPos[1] - np[1]), at: now };
    }
    this.lastOkAt = now;
    this.history = p.history.map((h) => ({
      callsign: h.callsign,
      aircraftType: h.aircraftType,
      registration: h.registration || undefined,
      dep: h.dep.icao,
      arr: h.arr.icao,
      when: whenText(h.endedAt, now),
      duration: durationText(h.endedAt - h.startedAt),
    }));
  }

  private elapsedS(h: Held, now: number): number {
    return Math.min(Math.max(0, now - h.receivedAt) / 1000, MAX_EXTRAPOLATE_S);
  }

  private extrapolate(h: Held, now: number): LatLon {
    const f = h.flight!;
    const start: LatLon = [f.lat, f.lon];
    if (f.onGround || f.gsMps < 2) return start;
    return destination(start, f.hdg, (f.gsMps * this.elapsedS(h, now)) / M_PER_NM);
  }

  /** The flight as it's most likely right now; null if he isn't flying. Throws if our data is too old. */
  current(now = Date.now()): LiveFlight | null {
    const h = this.held;
    if (!h || now - this.lastOkAt > STALE_MS) throw new Error('live data is stale');
    const w = h.flight;
    if (!w) return null;

    let pos = this.extrapolate(h, now);
    if (this.offset) {
      const k = Math.max(0, 1 - (now - this.offset.at) / BLEND_MS);
      pos = [pos[0] + this.offset.dLat * k, pos[1] + this.offset.dLon * k];
    }
    const moving = !w.onGround && w.gsMps >= 2;
    const gsKt = w.gsMps * KT_PER_MPS;
    const travelledNm = moving ? (w.gsMps * this.elapsedS(h, now)) / M_PER_NM : 0;
    const dest: LatLon = [w.arr.lat, w.arr.lon];
    const remainingNm = Math.max(0, w.remainingM !== null ? w.remainingM / M_PER_NM - travelledNm : distanceNm(pos, dest));
    const total = distanceNm([w.dep.lat, w.dep.lon], dest);
    const progress = total > 1 ? Math.min(1, Math.max(0, 1 - remainingNm / total)) : 0;

    let eta: Date | null = null;
    if (w.etaIso) {
      const d = new Date(w.etaIso.replace(/(\.\d{3})\d+/, '$1')); // JS dates only do milliseconds
      if (!Number.isNaN(d.getTime())) eta = d;
    }
    if (!eta && gsKt > 50) eta = new Date(now + (remainingNm / gsKt) * 3_600_000);

    return {
      callsign: w.callsign,
      aircraftType: w.aircraftType,
      registration: w.registration || undefined,
      dep: w.dep.icao,
      arr: w.arr.icao,
      lat: pos[0],
      lon: pos[1],
      altFt: w.altM * FT_PER_M,
      gsKt,
      hdg: w.hdg,
      cruiseAltFt: w.altM * FT_PER_M,
      departedAt: null,
      eta,
      progress,
      remainingNm,
      phase: phaseLabel(w.status),
    };
  }
}
