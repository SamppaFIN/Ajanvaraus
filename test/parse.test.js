import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRequest, resolveMinute } from '../core/parse.js';

const names = ['Sauna', 'Pesutupa', 'Peräkärry', 'Kerhohuone', 'Sali 1', 'Sali 2', 'Mökki', 'WC'];
const resources = names.map((name, i) => ({ id: i + 1, name }));
const today = '2027-01-07'; // torstai
const read = (text) => {
  const p = parseRequest(text, { resources, today });
  return { ...p, what: p.resourceIds.map((id) => names[id - 1]).join(', ') };
};
const expect = (text, wanted) => test(text, () => {
  const p = read(text);
  const got = Object.fromEntries(Object.keys(wanted).map((k) => [k, k === 'time' || k === 'until' ? p[k]?.minute ?? null : p[k]]));
  assert.deepEqual(got, wanted);
});

expect('Sauna perjantaina kuudelta', { intent: 'book', what: 'Sauna', date: '2027-01-08', time: 360 });
expect('varaa pesutuvan ti 12.1. klo 17–20', { what: 'Pesutupa', date: '2027-01-12', time: 1020, until: 1200 });
expect('peräkärryn huomenna kahdeksasta kymmeneen', { what: 'Peräkärry', date: '2027-01-08', time: 480, until: 600 });
expect('Kerhohuoneen 8.1.2028 kahdeksi tunniksi', { what: 'Kerhohuone', date: '2028-01-08', time: null, duration: 120 });
expect('mökin ylihuomenna', { what: 'Mökki', date: '2027-01-09' });
expect('sali 2 pe 18', { what: 'Sali 2', date: '2027-01-08', time: 1080 });
expect('salin lauantaiksi', { what: 'Sali 1, Sali 2', date: '2027-01-09' });
expect('sauna 8.10 klo 19', { date: '2027-10-08', time: 1140 });
expect('sauna klo 8.10', { date: null, time: 490 });
expect('sauna 18.30-20', { date: null, time: 1110, until: 1200 });
expect('sauna 5.1.', { date: '2028-01-05' });
expect('sauna 31.2.', { date: null, badDate: true });
expect('sauna ensi perjantaina', { date: '2027-01-15' });
expect('sauna torstaina', { date: '2027-01-07' });
expect('sauna tänä iltana 7', { date: '2027-01-07', time: 420, evening: true });
expect('sauna puoli seitsemältä puoleksitoista tunniksi', { time: 390, duration: 90 });
expect('sauna su 2 tuntia', { date: '2027-01-10', time: null, duration: 120 });
expect('sauna la klo 19 1,5h', { date: '2027-01-09', time: 1140, duration: 90 });
expect('90 min', { intent: 'book', time: null, duration: 90 });
expect('klo 18', { intent: 'book', time: 1080 });
expect('19.30', { intent: 'book', time: 1170 });
expect('peru saunavuoro', { intent: 'cancel', what: 'Sauna' });
expect('peräkärry', { intent: 'book', what: 'Peräkärry' });
expect('näytä omat varaukset', { intent: 'list' });
expect('haluan tehdä varauksen', { intent: 'book', what: '' });
expect('pöytä kahdelle lauantaiksi', { intent: 'errand' });
expect('asumistuen hakemus Kelaan', { intent: 'errand' });
expect('moi', { intent: 'help' });
expect('joo', { intent: 'yes' });
expect('ei', { intent: 'no' });
expect('kuka olet', { intent: 'unknown' });
expect('', { intent: 'unknown' });

test('outo syöte ei kaada tulkintaa', () => {
  for (const text of ['99.99.', 'klo 77', '((((', '\u0000', 'sauna '.repeat(500), '1-1-1-1', 'klo', '🧖', '0.0.', '24-25', '%s%n']) parseRequest(text, { resources, today });
});

test('aukiolo ratkaisee, tarkoittaako kuusi aamua vai iltaa', () => {
  const sauna = { open: 960, close: 1320 };
  const day = { open: 480, close: 1260 };
  const always = { open: 0, close: 1440 };
  assert.equal(resolveMinute({ minute: 360, spoken: true }, sauna), 1080);
  assert.equal(resolveMinute({ minute: 360, spoken: true }, always), 1080);
  assert.equal(resolveMinute({ minute: 360, spoken: false }, always), 360);
  assert.equal(resolveMinute({ minute: 540, spoken: true }, day), 540);
  assert.equal(resolveMinute({ minute: 540, spoken: false }, always, true), 1260);
  assert.equal(resolveMinute({ minute: 1080, spoken: false }, day), 1080);
});
