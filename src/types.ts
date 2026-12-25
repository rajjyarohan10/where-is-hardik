export interface LiveFlight {
  callsign: string;
  aircraftType: string;
  registration?: string;
  dep: string; // ICAO
  arr: string; // ICAO
  lat: number;
  lon: number;
  altFt: number;
  gsKt: number;
  hdg: number;
  cruiseAltFt: number;
  /** null when the source doesn't say */
  departedAt: Date | null;
  eta: Date | null;
  /** human label from the source, e.g. "Cruising" */
  phase?: string;
  /** 0..1 share of the great-circle route covered */
  progress: number;
  remainingNm: number;
}

export interface PastFlight {
  callsign: string;
  aircraftType: string;
  registration?: string;
  dep: string;
  arr: string;
  when: string;
  duration: string;
}

export interface FlightsFile {
  updated: string | null;
  note?: string;
  flights: PastFlight[];
}

export interface Plane {
  lat: number;
  lon: number;
  hdg: number;
}
