export interface Airport {
  icao: string;
  iata: string;
  name: string;
  city: string;
  lat: number;
  lon: number;
}

const list: Airport[] = [
  { icao: 'OTHH', iata: 'DOH', name: 'Hamad International', city: 'Doha', lat: 25.2731, lon: 51.6081 },
  { icao: 'VABB', iata: 'BOM', name: 'Chhatrapati Shivaji Maharaj Intl', city: 'Mumbai', lat: 19.0887, lon: 72.8679 },
  { icao: 'EGLL', iata: 'LHR', name: 'Heathrow', city: 'London', lat: 51.4706, lon: -0.4619 },
  { icao: 'KMIA', iata: 'MIA', name: 'Miami International', city: 'Miami', lat: 25.7932, lon: -80.2906 },
  { icao: 'WSSS', iata: 'SIN', name: 'Changi', city: 'Singapore', lat: 1.3502, lon: 103.9944 },
  { icao: 'KJFK', iata: 'JFK', name: 'John F. Kennedy International', city: 'New York', lat: 40.6398, lon: -73.7789 },
  { icao: 'RPLL', iata: 'MNL', name: 'Ninoy Aquino International', city: 'Manila', lat: 14.5086, lon: 121.0194 },
  { icao: 'VTBS', iata: 'BKK', name: 'Suvarnabhumi', city: 'Bangkok', lat: 13.69, lon: 100.7501 },
];

const byIcao = new Map(list.map((a) => [a.icao, a]));

/** Add an airport learned at runtime (e.g. from the live feed). Bundled airports win. */
export function registerAirport(a: Airport): void {
  if (byIcao.has(a.icao) || !Number.isFinite(a.lat) || !Number.isFinite(a.lon)) return;
  byIcao.set(a.icao, a);
}

/** Unknown airports return undefined: callers must cope (no route line, ICAO shown). */
export function getAirport(icao: string): Airport | undefined {
  return byIcao.get(icao);
}

export function codeOf(icao: string): string {
  return getAirport(icao)?.iata ?? icao;
}

export function cityOf(icao: string): string {
  return getAirport(icao)?.city ?? icao;
}
