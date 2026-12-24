import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { SqliteStore } from '../server/sqlite-store.js';
import { createAuth, createWebServer } from '../server/http.js';
import { BookingService } from '../core/service.js';
import { Dialog } from '../core/dialog.js';
import { NOON, SAUNA } from './helpers.js';

const CODE = 'oikea-koodi-1';

async function start(t) {
  const clock = { now: NOON };
  const now = () => clock.now;
  const store = new SqliteStore();
  const service = new BookingService(store, { now });
  const errors = [];
  const server = createWebServer({ service, dialog: new Dialog(service), auth: createAuth({ store, code: CODE, now }), log: (e) => errors.push(e) });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); store.close(); assert.deepEqual(errors, []); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = () => {
    let cookie = '';
    return async (name, params = {}, headers = {}) => {
      const res = await fetch(`${base}/api/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }), ...headers }, body: typeof params === 'string' ? params : JSON.stringify(params) });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      return { status: res.status, set, ...(await res.json()) };
    };
  };
  return { base, browser, service, clock };
}

test('ylläpitäjä luo resurssin, kaksi varaajaa kilpailee ja ylläpitäjä peruu', async (t) => {
  const { browser } = await start(t);
  const [admin, aino, eero] = [browser(), browser(), browser()];
  assert.equal((await admin('login', { code: CODE })).status, 200);
  const { result: r } = await admin('createResource', SAUNA);
  const wish = { resourceId: r.id, date: '2027-01-08', start: 1080, count: 2 };
  await aino('setName', { name: 'Aino' });
  assert.equal((await aino('book', wish)).status, 200);
  const lost = await eero('book', wish);
  assert.equal(lost.status, 409);
  assert.match(lost.error, /Aika meni juuri toiselle/);
  const all = (await admin('allBookings')).result;
  assert.deepEqual(all.map((b) => [b.person, b.resource, b.start]), [['Aino', 'Sauna', 1080]]);
  assert.equal((await admin('adminCancel', { id: all[0].id })).status, 200);
  assert.equal((await aino('state')).result.notices.length, 1);
  assert.equal((await eero('state')).result.notices.length, 0);
});

test('ylläpidon toiminnot vaativat kirjautumisen, ja se vanhenee', async (t) => {
  const { browser, clock } = await start(t);
  const visitor = browser();
  for (const name of ['createResource', 'updateResource', 'allBookings', 'adminCancel']) assert.equal((await visitor(name, { ...SAUNA, id: 1 })).status, 403, name);
  const admin = browser();
  await admin('login', { code: CODE });
  assert.equal((await admin('allBookings')).status, 200);
  clock.now += 13 * 3600_000;
  assert.equal((await admin('allBookings')).status, 403);
  await admin('login', { code: CODE });
  await admin('logout');
  assert.equal((await admin('allBookings')).status, 403);
});

test('koodin arvailu lukkiutuu', async (t) => {
  const { browser, clock } = await start(t);
  for (let i = 0; i < 5; i++) assert.equal((await browser()('login', { code: `väärä${i}` })).status, 403);
  assert.equal((await browser()('login', { code: CODE })).status, 429);
  clock.now += 16 * 60_000;
  assert.equal((await browser()('login', { code: CODE })).status, 200);
});

test('eväste on HttpOnly, ja vieraan sivuston pyynnöt torjutaan', async (t) => {
  const { browser, base } = await start(t);
  const visitor = browser();
  assert.match((await visitor('state')).set, /HttpOnly; SameSite=Lax/);
  assert.equal((await visitor('state', {}, { Origin: 'https://paha.example' })).status, 403);
  assert.equal((await visitor('state', {}, { Origin: 'null' })).status, 403);
  assert.equal((await visitor('state', {}, { 'Content-Type': 'text/plain' })).status, 403);
  assert.equal((await visitor('state', {}, { Origin: base })).status, 200);
});

test('virheelliset pyynnöt eivät kaada palvelinta', async (t) => {
  const { browser, base } = await start(t);
  const visitor = browser();
  for (const body of ['', '[]', 'null', '{', '"x"', `{"x":"${'a'.repeat(20_000)}"}`]) assert.ok([200, 400].includes((await visitor('state', body)).status), body.slice(0, 20));
  for (const name of ['toString', '__proto__', 'constructor', 'eiole']) assert.equal((await visitor(name)).status, 404, name);
  assert.equal((await visitor('book', { resourceId: { $gt: 0 } })).status, 404);
  assert.equal((await fetch(`${base}/api/state`)).status, 405);
});

test('vain sivuston omat tiedostot ovat haettavissa', async (t) => {
  const { base } = await start(t);
  const home = await fetch(`${base}/`);
  assert.equal(home.status, 200);
  assert.match(home.headers.get('content-security-policy'), /default-src 'none'/);
  assert.match(await home.text(), /data-mode="server"/);
  assert.equal((await fetch(`${base}/core/service.js`)).status, 200);
  for (const path of ['server/main.js', 'package.json', 'data/ajanvaraus.db', '.env', 'web/../package.json', 'web/%2e%2e/package.json', '..%2f..%2fetc/passwd', 'core/', 'test/http.test.js', '.git/config']) {
    assert.equal((await fetch(`${base}/${path}`)).status, 404, path);
  }
});
