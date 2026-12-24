import test from 'node:test';
import assert from 'node:assert/strict';
import { Dialog } from '../core/dialog.js';
import { LAUNDRY, SAUNA, setup } from './helpers.js';

function start() {
  const s = setup();
  const sauna = s.service.createResource(SAUNA);
  const laundry = s.service.createResource(LAUNDRY);
  const dialog = new Dialog(s.service);
  const talk = (user) => {
    let last = { buttons: [] };
    const step = (request) => { last = dialog.respond(user, request); return last.messages.join(' '); };
    return {
      say: (text) => step({ text }),
      press: (label) => {
        const b = last.buttons.find((x) => x.label === label);
        assert.ok(b, `Ei painiketta "${label}": ${last.buttons.map((x) => x.label).join(', ')}`);
        return step({ action: b.action });
      },
      raw: (action) => step({ action }),
      labels: () => last.buttons.map((b) => b.label),
      buttons: () => last.buttons
    };
  };
  return { ...s, sauna, laundry, dialog, talk };
}

test('vapaasta tekstistä vahvistukseen ja varaukseen', () => {
  const { talk, service, aino } = start();
  const t = talk(aino);
  assert.equal(t.say('Sauna perjantaina kuudelta'), 'Sauna on vapaa pe 8.1. klo 18 alkaen. Kuinka pitkäksi aikaa?');
  assert.deepEqual(t.labels(), ['1 tunti', '2 tuntia', '3 tuntia']);
  assert.equal(t.press('2 tuntia'), 'Sauna pe 8.1. klo 18–20. Varaanko?');
  assert.equal(service.upcoming(aino).length, 0);
  assert.equal(t.press('Varaa sauna'), 'Varattu: Sauna pe 8.1. klo 18–20.');
  assert.equal(service.upcoming(aino).length, 1);
});

test('pelkillä painikkeilla alusta loppuun', () => {
  const { talk, aino } = start();
  const t = talk(aino);
  t.say('moi');
  assert.equal(t.press('Varaa'), 'Mitä varataan?');
  assert.equal(t.press('Pesutupa'), 'Pesutupa. Mille päivälle?');
  assert.equal(t.press('Tänään'), 'Pesutupa to 7.1. Mistä aloitetaan?');
  assert.equal(t.labels()[0], 'klo 13');
  t.press('klo 13');
  t.press('1 tunti');
  assert.equal(t.press('Varaa pesutupa'), 'Varattu: Pesutupa to 7.1. klo 13–14.');
});

test('jo kerrotut tiedot säilyvät, kun loput valitaan painikkeilla', () => {
  const { talk, aino } = start();
  const t = talk(aino);
  assert.equal(t.say('huomenna kuudelta kahdeksi tunniksi'), 'Mitä varataan?');
  assert.equal(t.press('Sauna'), 'Sauna pe 8.1. klo 18–20. Varaanko?');
  t.press('Vaihda päivää');
  assert.equal(t.press('la 9.1.'), 'Sauna la 9.1. klo 18–20. Varaanko?');
  assert.equal(t.press('Vaihda aikaa'), 'Sauna la 9.1. Mistä aloitetaan?');
});

test('tietoja voi täydentää tekstillä palasina', () => {
  const { talk, aino } = start();
  const t = talk(aino);
  t.say('sauna');
  t.say('lauantaina');
  t.say('klo 19');
  assert.equal(t.say('2 tuntia'), 'Sauna la 9.1. klo 19–21. Varaanko?');
  assert.match(t.say('joo'), /^Vahvista vielä painikkeella/);
  t.press('Varaa sauna');
});

test('teksti ei koskaan varaa eikä peru ilman painiketta', () => {
  const { talk, service, aino, sauna } = start();
  const t = talk(aino);
  for (const text of ['varaa sauna pe klo 18-20', 'joo', 'kyllä', 'vahvista', 'varaa']) t.say(text);
  assert.equal(service.upcoming(aino).length, 0);
  service.book(aino, { resourceId: sauna.id, date: '2027-01-08', start: 1080, count: 1 });
  for (const text of ['peru sauna', 'joo', 'peru']) t.say(text);
  assert.equal(service.upcoming(aino).length, 1);
  t.press('Peru varaus');
  assert.equal(service.upcoming(aino).length, 0);
});

test('varattu aika, liian pitkä varaus ja täysi päivä selitetään', () => {
  const { talk, service, aino, eero, sauna } = start();
  service.book(eero, { resourceId: sauna.id, date: '2027-01-08', start: 1080, count: 1 });
  const t = talk(aino);
  assert.equal(t.say('sauna perjantaina klo 18'), 'Klo 18 on varattu. Nämä ajat ovat lähimpänä.');
  assert.deepEqual(t.labels(), ['klo 16', 'klo 17', 'klo 19', 'klo 20', 'klo 21', 'Vaihda päivää']);
  assert.equal(t.say('sauna perjantaina 16-20'), 'Sauna: enintään 3 tuntia kerrallaan. Kuinka pitkäksi aikaa?');
  assert.equal(t.say('sauna perjantaina 16-19'), 'Vapaata on klo 18 asti. Kuinka pitkäksi aikaa?');
  assert.equal(t.say('sauna perjantaina 18.30'), 'Varaus ei voi alkaa klo 18.30. Nämä ajat ovat lähimpänä.');
  service.updateResource(sauna.id, { close: 1080 });
  service.book(eero, { resourceId: sauna.id, date: '2027-01-08', start: 960, count: 2 });
  assert.equal(t.say('sauna perjantaina'), 'Sauna on täynnä pe 8.1. Kokeile toista päivää.');
  assert.equal(t.labels()[0], 'la 9.1.');
});

test('aika ehtii mennä toiselle ennen vahvistusta', () => {
  const { talk, service, aino, eero, sauna } = start();
  const t = talk(aino);
  t.say('sauna pe 18-20');
  service.book(eero, { resourceId: sauna.id, date: '2027-01-08', start: 1140, count: 1 });
  assert.equal(t.press('Varaa sauna'), 'Aika meni juuri toiselle. Klo 18 on vapaa.');
  assert.equal(t.press('Valitse toinen aika'), 'Sauna pe 8.1. Mistä aloitetaan?');
});

test('raja kerrotaan heti eikä vasta lopussa', () => {
  const { talk, service, aino, sauna } = start();
  for (const start of [960, 1080]) service.book(aino, { resourceId: sauna.id, date: '2027-01-08', start, count: 1 });
  assert.match(talk(aino).say('sauna lauantaina'), /^Sinulla on jo 2 varausta: Sauna\./);
});

test('toisen käyttäjän varausta ei voi perua painiketta väärentämällä', () => {
  const { talk, service, aino, eero, sauna } = start();
  const b = service.book(aino, { resourceId: sauna.id, date: '2027-01-08', start: 1080, count: 1 });
  const t = talk(eero);
  assert.match(t.raw(`x:${b.id}`), /ei löydy/);
  assert.match(t.raw(`c:${b.id}`), /ei löydy/);
  assert.equal(service.upcoming(aino).length, 1);
});

test('väärennetyt painikkeet eivät kaada eivätkä varaa ohi sääntöjen', () => {
  const { talk, service, aino, sauna, dialog } = start();
  const t = talk(aino);
  for (const a of ['', ':', 'b', 'b:1', `b:${sauna.id}:2027-01-08:1080:9`, `b:${sauna.id}:2027-01-08:1081:1`, `b:${sauna.id}:x:1080:1`, 'b:abc:2027-01-08:1080:1', 'r:999', 'n:1:2027-01-08:NaN:1', `n:${sauna.id}:2027-01-08:1080:99`, 'W:zz', '__proto__', 'x:-1']) t.raw(a);
  assert.equal(service.upcoming(aino).length, 0);
  for (const bad of [{ text: 5 }, { action: {} }, {}, undefined]) dialog.respond(aino, bad);
});

test('jokainen painike mahtuu Telegramin 64 tavuun', () => {
  const { dialog, aino } = start();
  const seen = new Set();
  const walk = (reply, depth) => {
    for (const b of reply.buttons) {
      assert.ok(Buffer.byteLength(b.action) <= 64, b.action);
      if (depth && !seen.has(b.action) && !/^[bx]:/.test(b.action)) { seen.add(b.action); walk(dialog.respond(aino, { action: b.action }), depth - 1); }
    }
  };
  walk(dialog.welcome(), 4);
  assert.ok(seen.size > 20);
});

test('ilman resursseja ohjataan ylläpitäjän luo', () => {
  const { service, aino } = setup();
  assert.match(new Dialog(service).respond(aino, { action: 'v' }).messages[0], /Varattavaa ei ole vielä/);
});
