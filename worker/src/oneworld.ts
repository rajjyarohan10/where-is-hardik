/** Pure helpers: parse oneworld virtual's live stream and track Hardik's flights. No Cloudflare APIs here. */

interface RawAirport {
  icao: string;
  iata?: string;
  name?: string;
  position?: { latitude: number; longitude: number };
}

export interface RawFlight {
  uuid: string;
  status?: string;
  position: { latitude: number; longitude: number };
  altitudeMeters?: number;
  groundSpeedMetersPerSecond?: number;
  headingTrueDegrees?: number;
  onGround?: boolean;
  arrivalDistanceMeters?: number | null;
  route?: { icaoFlightNumber?: string };
  departure: RawAirport;
  arrival: RawAirport;
  pilot?: { publicId?: string };
  aircraft?: { tailNumber?: string; model?: { name?: string } };
  eta?: { estimatedTouchdownTime?: string } | null;
}

export interface AirportOut {
  icao: string;
  iata: string;
  name: string;
  lat: number;
  lon: number;
}

/** What the relay exposes. Deliberately small: no pilot name, passengers or cargo. */
export interface RelayFlight {
  id: string;
  callsign: string;
  status: string;
  lat: number;
  lon: number;
  altM: number;
  gsMps: number;
  hdg: number;
  onGround: boolean;
  remainingM: number | null;
  etaIso: string | null;
  dep: AirportOut;
  arr: AirportOut;
  aircraftType: string;
  registration: string;
}

export interface Tracking {
  id: string;
  callsign: string;
  aircraftType: string;
  registration: string;
  dep: AirportOut;
  arr: AirportOut;
  firstSeen: number;
  lastSeen: number;
  missingSince: number | null;
}

export interface HistoryItem {
  id: string;
  callsign: string;
  aircraftType: string;
  registration: string;
  dep: AirportOut;
  arr: AirportOut;
  startedAt: number;
  endedAt: number;
}

/** A flight must be missing this long before we call it finished (covers short disconnects). */
export const MISSING_GRACE_MS = 5 * 60_000;
/** Shorter than this is a connection test, not a flight. */
export const MIN_FLIGHT_MS = 10 * 60_000;

/** Reads an SSE body until the first `flight_data` event and returns its flights, then closes the stream. */
export async function readFirstFlightData(body: ReadableStream<Uint8Array>, maxChars = 3_000_000): Promise<RawFlight[]> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      if (buf.length > maxChars) throw new Error('stream too large');
      let end: number;
      while ((end = buf.indexOf('\n\n')) !== -1) {
        const block = buf.slice(0, end);
        buf = buf.slice(end + 2);
        let event = '';
        const data: string[] = [];
        for (const line of block.split('\n')) {
          if (line.startsWith('event:')) event = line.slice(6).trim();
          else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
        }
        if (event === 'flight_data') {
          const parsed = JSON.parse(data.join('\n')) as { flights?: RawFlight[] };
          return parsed.flights ?? [];
        }
      }
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  throw new Error('stream ended without flight_data');
}

function airportOut(a: RawAirport): AirportOut {
  return {
    icao: a.icao,
    iata: a.iata ?? a.icao,
    name: a.name ?? a.icao,
    lat: a.position?.latitude ?? NaN,
    lon: a.position?.longitude ?? NaN,
  };
}

export function pickPilot(flights: RawFlight[], pilotId: string): RawFlight | undefined {
  return flights.find((f) => f.pilot?.publicId === pilotId);
}

export function toRelayFlight(f: RawFlight): RelayFlight {
  return {
    id: f.uuid,
    callsign: f.route?.icaoFlightNumber ?? '—',
    status: f.status ?? 'FLIGHT_STATUS_UNKNOWN',
    lat: f.position.latitude,
    lon: f.position.longitude,
    altM: f.altitudeMeters ?? 0,
    gsMps: f.groundSpeedMetersPerSecond ?? 0,
    hdg: f.headingTrueDegrees ?? 0,
    onGround: f.onGround ?? false,
    remainingM: f.arrivalDistanceMeters ?? null,
    etaIso: f.eta?.estimatedTouchdownTime ?? null,
    dep: airportOut(f.departure),
    arr: airportOut(f.arrival),
    aircraftType: f.aircraft?.model?.name ?? 'Unknown aircraft',
    registration: f.aircraft?.tailNumber ?? '',
  };
}

function finish(t: Tracking): HistoryItem | null {
  if (t.lastSeen - t.firstSeen < MIN_FLIGHT_MS) return null;
  return {
    id: t.id,
    callsign: t.callsign,
    aircraftType: t.aircraftType,
    registration: t.registration,
    dep: t.dep,
    arr: t.arr,
    startedAt: t.firstSeen,
    endedAt: t.lastSeen,
  };
}

function begin(f: RelayFlight, now: number): Tracking {
  return {
    id: f.id,
    callsign: f.callsign,
    aircraftType: f.aircraftType,
    registration: f.registration,
    dep: f.dep,
    arr: f.arr,
    firstSeen: now,
    lastSeen: now,
    missingSince: null,
  };
}

/** Advance the flight log by one successful snapshot. Failed fetches must NOT call this. */
export function step(
  tracking: Tracking | null,
  flight: RelayFlight | null,
  now: number,
): { tracking: Tracking | null; finished: HistoryItem | null } {
  if (flight) {
    if (tracking && tracking.id === flight.id) {
      return { tracking: { ...tracking, lastSeen: now, missingSince: null }, finished: null };
    }
    return { tracking: begin(flight, now), finished: tracking ? finish(tracking) : null };
  }
  if (!tracking) return { tracking: null, finished: null };
  const missingSince = tracking.missingSince ?? now;
  if (now - missingSince >= MISSING_GRACE_MS) return { tracking: null, finished: finish(tracking) };
  return { tracking: { ...tracking, missingSince }, finished: null };
}
