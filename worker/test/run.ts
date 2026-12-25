import assert from 'node:assert/strict';
import { MISSING_GRACE_MS, MIN_FLIGHT_MS, pickPilot, readFirstFlightData, step, toRelayFlight, type RelayFlight, type RawFlight } from '../src/oneworld.ts';

const airport = (icao: string, lat: number, lon: number) => ({ icao, iata: icao.slice(1), name: `${icao} Intl`, position: { latitude: lat, longitude: lon } });
const raw = (uuid: string, pilot: string): RawFlight => ({
  uuid, status: 'FLIGHT_STATUS_CRUISE', position: { latitude: 30, longitude: 40 }, altitudeMeters: 11000,
  groundSpeedMetersPerSecond: 240, headingTrueDegrees: 100, onGround: false, arrivalDistanceMeters: 1_000_000,
  route: { icaoFlightNumber: 'QTR556' }, departure: airport('OTHH', 25.27, 51.6), arrival: airport('VABB', 19.09, 72.87),
  pilot: { publicId: pilot }, aircraft: { tailNumber: 'A7-ANG', model: { name: 'Airbus A350-1041' } },
  eta: { estimatedTouchdownTime: '2026-12-25T03:33:55.402238897Z' },
});

/** Stream the text in awkward chunk sizes, like a real network would. */
function stream(text: string, chunk: number, closeAfter = true): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  let i = 0;
  return new ReadableStream({
    pull(c) {
      if (i < bytes.length) { c.enqueue(bytes.slice(i, i + chunk)); i += chunk; }
      else if (closeAfter) c.close();
    },
  });
}
const sse = (flights: RawFlight[]) =>
  `event: init\ndata: {}\n\nevent: flight_data\ndata: ${JSON.stringify({ flights })}\n\nevent: flight_data\ndata: {"flights":[]}\n\n`;

let n = 0;
const t = async (name: string, fn: () => unknown | Promise<unknown>) => { await fn(); n++; console.log('ok -', name); };

await t('parses first flight_data, whatever the chunk size', async () => {
  for (const chunk of [1, 7, 64, 100_000]) {
    const got = await readFirstFlightData(stream(sse([raw('a', 'p1'), raw('b', 'p2')]), chunk));
    assert.deepEqual(got.map((f) => f.uuid), ['a', 'b'], `chunk ${chunk}`);
  }
});
await t('handles CRLF line endings', async () => {
  const got = await readFirstFlightData(stream(sse([raw('a', 'p1')]).replace(/\n/g, '\r\n'), 13));
  assert.equal(got.length, 1);
});
await t('does not wait for the stream to end (stays open)', async () => {
  const got = await readFirstFlightData(stream(sse([raw('a', 'p1')]), 50, false));
  assert.equal(got.length, 1);
});
await t('rejects a stream that ends without flight_data', async () => {
  await assert.rejects(readFirstFlightData(stream('event: init\ndata: {}\n\n', 8)), /without flight_data/);
});
await t('rejects garbage JSON', async () => {
  await assert.rejects(readFirstFlightData(stream('event: flight_data\ndata: {oops\n\n', 8)));
});
await t('an empty flight list is valid (nobody flying)', async () => {
  assert.deepEqual(await readFirstFlightData(stream('event: flight_data\ndata: {"flights":[]}\n\n', 9)), []);
});
await t('picks only Hardik, by public pilot id', () => {
  const list = [raw('a', 'someone'), raw('b', 'hardik')];
  assert.equal(pickPilot(list, 'hardik')?.uuid, 'b');
  assert.equal(pickPilot(list, 'nobody'), undefined);
});
await t('relay output leaves out pilot name, passengers and cargo', () => {
  const dirty = { ...raw('a', 'hardik'), passengers: 300, cargoKilograms: 9, pilot: { publicId: 'hardik', name: 'Secret Name' } };
  const out = JSON.stringify(toRelayFlight(dirty as unknown as RawFlight));
  assert.ok(!/Secret Name|passengers|cargo|publicId/.test(out), out);
});
await t('missing optional fields do not crash', () => {
  const sparse = { uuid: 'x', position: { latitude: 1, longitude: 2 }, departure: { icao: 'AAAA' }, arrival: { icao: 'BBBB' } } as RawFlight;
  const f = toRelayFlight(sparse);
  assert.equal(f.remainingM, null); assert.equal(f.etaIso, null); assert.equal(f.callsign, '—');
});

// ---- flight log ----
const f1: RelayFlight = toRelayFlight(raw('f1', 'h'));
const min = 60_000;
await t('records a flight only after it has been missing past the grace period', () => {
  let s = step(null, f1, 0);
  assert.ok(s.tracking && !s.finished);
  s = step(s.tracking, f1, 60 * min);
  s = step(s.tracking, null, 61 * min);
  assert.ok(s.tracking && !s.finished, 'a short blip must not end the flight');
  s = step(s.tracking, f1, 63 * min);
  assert.equal(s.tracking?.missingSince, null, 'reappearing clears the blip');
  s = step(s.tracking, null, 70 * min);
  s = step(s.tracking, null, 70 * min + MISSING_GRACE_MS);
  assert.ok(s.finished && !s.tracking);
  assert.equal(s.finished?.startedAt, 0);
  assert.equal(s.finished?.endedAt,63 * min, 'ends when last seen, not when we gave up');
});
await t('ignores connection tests shorter than the minimum', () => {
  let s = step(null, f1, 0);
  s = step(s.tracking, f1, MIN_FLIGHT_MS - min);
  s = step(s.tracking, null, MIN_FLIGHT_MS);
  s = step(s.tracking, null, MIN_FLIGHT_MS + MISSING_GRACE_MS);
  assert.equal(s.finished, null); assert.equal(s.tracking, null);
});
await t('a new flight id closes the previous one', () => {
  let s = step(null, f1, 0);
  s = step(s.tracking, f1, 90 * min);
  const f2 = { ...f1, id: 'f2' };
  s = step(s.tracking, f2, 100 * min);
  assert.equal(s.finished?.id, 'f1'); assert.equal(s.tracking?.id, 'f2');
});
await t('no flight and nothing tracked stays idle', () => {
  const s = step(null, null, 5);
  assert.deepEqual(s, { tracking: null, finished: null });
});
console.log(`\n${n} tests passed`);
