import { DurableObject } from 'cloudflare:workers';
import {
  pickPilot,
  readFirstFlightData,
  step,
  toRelayFlight,
  type HistoryItem,
  type RelayFlight,
  type Tracking,
} from './oneworld.ts';

export interface Env {
  RELAY: DurableObjectNamespace<Relay>;
  PILOT_ID: string;
  ALLOWED_ORIGINS: string;
  ONEWORLD_STREAM: string;
}

/** oneworld virtual asked for no more than one request a minute. 75s leaves a safety margin. */
const MIN_INTERVAL_MS = 75_000;
const HISTORY_KEEP = 10;
const HISTORY_SHOWN = 3;

interface Snapshot {
  fetchedAt: number;
  flight: RelayFlight | null;
}

/**
 * One instance holds everything, so the rate limit is enforced in exactly one place
 * no matter how many browsers (or the cron) ask.
 */
export class Relay extends DurableObject<Env> {
  private inflight: Promise<void> | null = null;

  async fetch(req: Request): Promise<Response> {
    const path = new URL(req.url).pathname;
    if (path !== '/live' && path !== '/tick') return new Response('not found', { status: 404 });
    await this.refresh();
    if (path === '/tick') return new Response('ok');

    const snap = await this.ctx.storage.get<Snapshot>('snap');
    if (!snap) return json({ error: 'no data yet' }, 503);
    const history = (await this.ctx.storage.get<HistoryItem[]>('history')) ?? [];
    return json({
      ageMs: Date.now() - snap.fetchedAt,
      flight: snap.flight,
      history: history.slice(0, HISTORY_SHOWN),
    });
  }

  private refresh(): Promise<void> {
    this.inflight ??= this.doRefresh().finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }

  private async doRefresh(): Promise<void> {
    const now = Date.now();
    const last = (await this.ctx.storage.get<number>('lastAttempt')) ?? 0;
    if (now - last < MIN_INTERVAL_MS) return;
    // Record the attempt BEFORE calling out, so failures count against the limit too.
    await this.ctx.storage.put('lastAttempt', now);

    let flight: RelayFlight | null;
    try {
      const res = await fetch(this.env.ONEWORLD_STREAM, {
        headers: { Accept: 'text/event-stream', 'User-Agent': 'personal-flight-tracker/1.0' },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok || !res.body) throw new Error(`upstream ${res.status}`);
      const mine = pickPilot(await readFirstFlightData(res.body), this.env.PILOT_ID);
      flight = mine ? toRelayFlight(mine) : null;
    } catch (err) {
      console.log('upstream fetch failed', String(err));
      return; // keep the previous snapshot; the site treats old data as "can't reach"
    }

    await this.ctx.storage.put('snap', { fetchedAt: now, flight } satisfies Snapshot);
    const tracking = (await this.ctx.storage.get<Tracking>('tracking')) ?? null;
    const next = step(tracking, flight, now);
    await this.ctx.storage.put('tracking', next.tracking);
    if (next.finished) {
      const history = (await this.ctx.storage.get<HistoryItem[]>('history')) ?? [];
      await this.ctx.storage.put('history', [next.finished, ...history].slice(0, HISTORY_KEEP));
    }
  }
}

function json(body: unknown, status = 200, extra: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra },
  });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const origin = req.headers.get('Origin');
    const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim());
    const cors: Record<string, string> = origin && allowed.includes(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};

    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Max-Age': '86400' } });
    }
    const path = new URL(req.url).pathname;
    if (req.method !== 'GET' || path !== '/live') return new Response('where-is-hardik relay', { status: path === '/' ? 200 : 404, headers: cors });

    const stub = env.RELAY.get(env.RELAY.idFromName('main'));
    const res = await stub.fetch(req);
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(cors)) headers.set(k, v);
    return new Response(res.body, { status: res.status, headers });
  },

  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const stub = env.RELAY.get(env.RELAY.idFromName('main'));
    ctx.waitUntil(stub.fetch('https://relay.internal/tick'));
  },
} satisfies ExportedHandler<Env>;
