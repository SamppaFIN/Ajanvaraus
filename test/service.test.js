import test from 'node:test';
import assert from 'node:assert/strict';
import { toUtc } from '../core/time.js';
import { LAUNDRY, SAUNA, STORES, setup } from './helpers.js';

const fails = (code) => (e) => e.name === 'UserError' && e.code === code;
const wish = (resourceId, start, count = 1, date = '2027-01-08') => ({ resourceId, date, start, count });

// Samat vaatimukset molemmille tallennustavoille.
for (const [name, make] of Object.entries(STORES)) {
  test(`${name}: varaus tallentuu ja näkyy oikeana tilana`, () => {
    const { service, aino, eero } = setup(make);
    const r = service.createResource(SAUNA);
    const b = service.book(aino, wish(r.id, 1080, 2));
    assert.equal(b.startAt, toUtc('2027-01-08', 1080));
    assert.equal(b.end, 1200);
    const states = (user) => service.day(r.id, '2027-01-08', user).map((s) => s.state).join(' ');
    assert.equal(states(aino), 'free free mine mine free free');
    assert.equal(states(eero), 'free free taken taken free free');
    assert.deepEqual(service.upcoming(aino).map((x) => x.resource), ['Sauna']);
    assert.deepEqual(service.upcoming(eero), []);
  });

  test(`${name}: päällekkäistä varausta ei synny, vierekkäinen onnistuu`, () => {
    const { service, aino, eero } = setup(make);
    const r = service.createResource(SAUNA);
    service.book(aino, wish(r.id, 1080, 2));
    for (const [start, count] of [[1080, 1], [1140, 1], [1020, 2], [1020, 3], [1140, 2]]) {
      assert.throws(() => service.book(eero, wish(r.id, start, count)), fails('taken'));
    }
    service.book(eero, wish(r.id, 1020, 1));
    service.book(eero, wish(r.id, 1200, 1));
    assert.equal(service.allUpcoming().length, 3);
  });

  test(`${name}: varattu aika kertoo lähimmän vapaan`, () => {
    const { service, aino, eero } = setup(make);
    const r = service.createResource(SAUNA);
    service.book(aino, wish(r.id, 1080, 1));
    assert.throws(() => service.book(eero, wish(r.id, 1080)), /Klo 17 on vapaa\./);
  });

  test(`${name}: säännöt koskevat myös suoraan lähetettyjä pyyntöjä`, () => {
    const { service, aino } = setup(make);
    const r = service.createResource({ ...SAUNA, horizon: 30 });
    const bad = [
      [wish(r.id, 1080, 4), 'too-long'], [wish(r.id, 1260, 2), 'invalid'], [wish(r.id, 1090), 'invalid'], [wish(r.id, 900), 'invalid'],
      [wish(r.id, 1080, 0), 'invalid'], [wish(r.id, 1080, 1.5), 'invalid'], [wish(r.id, 1080, '1'), 'invalid'], [wish(r.id, '1080'), 'invalid'],
      [wish(r.id, 1080, 1, '2027-02-30'), 'invalid'], [wish(r.id, 1080, 1, '2027-01-06'), 'past'], [wish(r.id, 1080, 1, '2027-02-07'), 'too-far'],
      [wish(999, 1080), 'missing'], [wish("1' OR 1=1", 1080), 'missing'], [{}, 'missing']
    ];
    for (const [w, code] of bad) assert.throws(() => service.book(aino, w), fails(code), JSON.stringify(w));
    service.book(aino, wish(r.id, 1080, 1, '2027-02-06'));
    assert.equal(service.upcoming(aino).length, 1);
  });

  test(`${name}: henkilökohtainen raja vapautuu, kun varaus perutaan tai päättyy`, () => {
    const { service, clock, aino, eero } = setup(make);
    const r = service.createResource({ ...SAUNA, limit: 1 });
    const other = service.createResource(LAUNDRY);
    const b = service.book(aino, wish(r.id, 1080));
    assert.throws(() => service.book(aino, wish(r.id, 1200)), fails('limit'));
    service.book(aino, wish(other.id, 1200));
    service.book(eero, wish(r.id, 1200));
    service.cancel(aino, b.id);
    service.book(aino, wish(r.id, 1080));
    clock.now = toUtc('2027-01-08', 1140);
    service.book(aino, wish(r.id, 1080, 1, '2027-01-09'));
  });

  test(`${name}: vain omansa voi perua, eikä alkanutta enää`, () => {
    const { service, clock, aino, eero } = setup(make);
    const r = service.createResource(SAUNA);
    const b = service.book(aino, wish(r.id, 1080));
    assert.throws(() => service.cancel(eero, b.id), fails('missing'));
    service.cancel(aino, b.id);
    assert.throws(() => service.cancel(aino, b.id), fails('cancelled'));
    const c = service.book(eero, wish(r.id, 1080));
    clock.now = c.startAt;
    assert.throws(() => service.cancel(eero, c.id), fails('started'));
    assert.throws(() => service.cancelAsAdmin(c.id), fails('started'));
  });

  test(`${name}: ylläpitäjän peruma varaus kerrotaan varaajalle kerran`, () => {
    const { service, aino, eero } = setup(make);
    const r = service.createResource(SAUNA);
    const b = service.book(aino, wish(r.id, 1080));
    service.cancelAsAdmin(b.id);
    assert.deepEqual(service.notices(aino).map((n) => n.id), [b.id]);
    service.acknowledge(eero, b.id);
    assert.equal(service.notices(aino).length, 1);
    service.acknowledge(aino, b.id);
    assert.equal(service.notices(aino).length, 0);
  });

  test(`${name}: resurssin muokkaus ja poisto käytöstä säilyttävät varaukset`, () => {
    const { service, aino } = setup(make);
    const r = service.createResource(SAUNA);
    service.book(aino, wish(r.id, 1260));
    service.updateResource(r.id, { close: 1200 });
    assert.equal(service.day(r.id, '2027-01-08', aino).length, 4);
    service.updateResource(r.id, { active: false });
    assert.throws(() => service.book(aino, wish(r.id, 1080)), fails('inactive'));
    assert.equal(service.resources().length, 0);
    assert.equal(service.upcoming(aino).length, 1);
    // Aikojen uusi jako ei pääse vanhan varauksen päälle.
    service.updateResource(r.id, { active: true, close: 1320, slot: 120, max: 240 });
    assert.deepEqual(service.day(r.id, '2027-01-08', aino).map((s) => s.state), ['free', 'free', 'mine']);
  });

  test(`${name}: resurssin tiedot tarkistetaan`, () => {
    const { service } = setup(make);
    service.createResource({ ...SAUNA, name: '  Iso \n sauna ' });
    assert.equal(service.resources()[0].name, 'Iso sauna');
    assert.throws(() => service.createResource({ ...SAUNA, name: 'ISO SAUNA' }), fails('duplicate'));
    for (const change of [{ name: '' }, { name: 'x'.repeat(41) }, { name: '--' }, { name: 5 }, { open: 1320 }, { open: 965 }, { close: 1500 }, { slot: 45 }, { max: 90 }, { max: 0 }, { limit: 0 }, { limit: 1.5 }, { horizon: 400 }]) {
      assert.throws(() => service.createResource({ ...SAUNA, name: 'Paja', ...change }), fails('invalid'), JSON.stringify(change));
    }
    assert.equal(service.resources().length, 1);
  });

  test(`${name}: epäonnistunut toimenpide ei jätä jälkiä`, () => {
    const { store, service } = setup(make);
    assert.throws(() => store.transaction(() => { service.createResource(SAUNA); throw new Error('keskeytys'); }), /keskeytys/);
    assert.equal(service.resources().length, 0);
  });

  test(`${name}: kellonsiirtoyönä varattavissa ovat vain olemassa olevat tunnit`, () => {
    const { service, aino } = setup(make, toUtc('2027-03-27', 720));
    const r = service.createResource({ ...SAUNA, open: 0, close: 360 });
    assert.deepEqual(service.day(r.id, '2027-03-28', aino).map((s) => s.start / 60), [0, 1, 2, 4, 5]);
    assert.throws(() => service.book(aino, wish(r.id, 180, 1, '2027-03-28')), fails('invalid'));
    const b = service.book(aino, wish(r.id, 120, 3, '2027-03-28'));
    assert.equal(b.endAt - b.startAt, 2 * 3600_000);
  });
}
