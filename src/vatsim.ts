import { CONFIG } from './config';
import type { Plane } from './types';

interface RawPilot {
  latitude: number;
  longitude: number;
  heading: number;
  groundspeed: number;
}

/**
 * Other people's traffic, scenery only. We keep just position and heading:
 * no names, IDs or callsigns ever leave this function.
 */
export async function fetchPlanes(signal?: AbortSignal): Promise<Plane[]> {
  const res = await fetch(CONFIG.vatsimUrl, { signal });
  if (!res.ok) throw new Error(`VATSIM feed returned ${res.status}`);
  const data = (await res.json()) as { pilots?: RawPilot[] };
  return (data.pilots ?? [])
    .filter((p) => p.groundspeed > 40) // skip parked/taxiing clutter at airports
    .map((p) => ({ lat: p.latitude, lon: p.longitude, hdg: p.heading }));
}
