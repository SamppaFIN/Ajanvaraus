import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { Worker } from 'node:worker_threads';
import { SqliteStore } from '../server/sqlite-store.js';
import { BookingService } from '../core/service.js';
import { NOON, SAUNA } from './helpers.js';

test('kahdeksan yhtäaikaista varaajaa: jokaisen ajan saa täsmälleen yksi', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ajanvaraus-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'kilpa.db');
  const store = new SqliteStore(path);
  t.after(() => store.close());
  const service = new BookingService(store, { now: () => NOON });
  const r = service.createResource({ ...SAUNA, open: 480, close: 1440, limit: 50 });
  const wishes = Array.from({ length: 16 }, (_, i) => ({ resourceId: r.id, date: '2027-01-08', start: 480 + i * 60, count: 1 }));
  const workers = Array.from({ length: 8 }, (_, n) => new Worker(new URL('./race-worker.js', import.meta.url), { workerData: { path, n, now: NOON, wishes } }));
  await Promise.all(workers.map((w) => once(w, 'message')));
  const results = workers.map((w) => once(w, 'message'));
  for (const w of workers) w.postMessage('nyt');
  const won = (await Promise.all(results)).flatMap(([list]) => list).sort((a, b) => a - b);
  assert.deepEqual(won, wishes.map((w) => w.start));
  assert.equal(service.allUpcoming().length, 16);
});

test('tietokanta itse torjuu päällekkäisyyden, vaikka ohjelma ohittaisi tarkistuksen', () => {
  const store = new SqliteStore();
  const service = new BookingService(store, { now: () => NOON });
  const user = service.user('testi', 'a');
  const r = service.createResource(SAUNA);
  const b = service.book(user.id, { resourceId: r.id, date: '2027-01-08', start: 1080, count: 2 });
  assert.throws(() => store.insertBooking({ ...b, startAt: b.startAt + 60_000 }), (e) => e.code === 'overlap');
  store.insertBooking({ ...b, startAt: b.endAt, endAt: b.endAt + 60_000 });
});
