import { getAirport } from './airports';
import { bearingDeg, distanceNm, intermediate, type LatLon } from './geo';
import type { LiveFlight } from './types';

/**
 * DEMO ONLY. A pretend QTR556 Doha -> Mumbai that loops, sped up so you can watch it move.
 * Replace with a real source once oneworld virtual's live data is available.
 */
const ROUTE = {
  callsign: 'QTR556',
  aircraftType: 'Airbus A350-1041',
  registration: 'A7-ANG',
  dep: 'OTHH',
  arr: 'VABB',
  cruiseAltFt: 38_000,
  blockMs: (2 * 60 + 53) * 60_000,
};
const SPEEDUP = 20;
const START_FRACTION = 0.3;
const t0 = Date.now();

/** Piecewise profile: ground, climb to 14%, cruise to 84%, descend to 98%, ground. */
function profile(p: number, cruise: number): { alt: number; gs: number } {
  if (p < 0.01) return { alt: 0, gs: 20 };
  if (p < 0.14) return { alt: (cruise * (p - 0.01)) / 0.13, gs: 160 + (310 * (p - 0.01)) / 0.13 };
  if (p < 0.84) return { alt: cruise, gs: 470 };
  if (p < 0.98) return { alt: (cruise * (0.98 - p)) / 0.14, gs: 140 + (330 * (0.98 - p)) / 0.14 };
  return { alt: 0, gs: 12 };
}

export function demoFlight(now = Date.now()): LiveFlight {
  const dep = getAirport(ROUTE.dep)!;
  const arr = getAirport(ROUTE.arr)!;
  const a: LatLon = [dep.lat, dep.lon];
  const b: LatLon = [arr.lat, arr.lon];

  const virtualElapsed = (now - t0) * SPEEDUP + START_FRACTION * ROUTE.blockMs;
  const p = (virtualElapsed % ROUTE.blockMs) / ROUTE.blockMs;
  const virtualNow = t0 + (now - t0) * SPEEDUP;
  const departedAt = new Date(virtualNow - p * ROUTE.blockMs);

  const pos = intermediate(a, b, p);
  const { alt, gs } = profile(p, ROUTE.cruiseAltFt);
  return {
    callsign: ROUTE.callsign,
    aircraftType: ROUTE.aircraftType,
    registration: ROUTE.registration,
    dep: ROUTE.dep,
    arr: ROUTE.arr,
    lat: pos[0],
    lon: pos[1],
    altFt: alt,
    gsKt: gs,
    hdg: bearingDeg(pos, b),
    cruiseAltFt: ROUTE.cruiseAltFt,
    departedAt,
    eta: new Date(departedAt.getTime() + ROUTE.blockMs),
    progress: p,
    remainingNm: distanceNm(a, b) * (1 - p),
  };
}
