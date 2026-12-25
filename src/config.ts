export const CONFIG = {
  /** Hardik's oneworld virtual profile, opened by his photo. */
  profileUrl: 'https://oneworldvirtual.org/pilots/01efyh0dm8rtq6wjt3y88hgx3m',
  /**
   * URL of the relay Worker (see worker/). Set VITE_RELAY_URL in .env.production.
   * Empty means demo mode with a pretend flight.
   */
  relayUrl: ((import.meta.env.VITE_RELAY_URL as string | undefined) ?? '').replace(/\/+$/, ''),
  /** oneworld virtual asked for at most one request a minute. */
  livePollMs: 60_000,
  vatsimUrl: 'https://data.vatsim.net/v3/vatsim-data.json',
  /** Other-traffic refresh. The feed itself only changes every ~15s. */
  trafficPollMs: 30_000,
  maxTraffic: 800,
  /** Everything is shown in Eastern time, with UTC in small text. */
  timeZone: 'America/New_York',
  // Esri's public dark-gray basemap (no API key). Swap here if you ever change provider.
  tiles: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
  tilesAttribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
  /** Minimum time the loading globe stays up, and the longest we wait for data. */
  loaderMinMs: 2400,
  loaderMaxMs: 7000,
};

export const LIVE_SOURCE: 'relay' | 'demo' = CONFIG.relayUrl ? 'relay' : 'demo';
