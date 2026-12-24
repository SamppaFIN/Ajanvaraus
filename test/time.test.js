import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, formatDuration, formatRange, formatDay, isDate, monday, toLocal, toUtc, weekday } from '../core/time.js';

test('talvi- ja kesäaika muuntuvat oikein molempiin suuntiin', () => {
  assert.equal(new Date(toUtc('2027-01-08', 1080)).toISOString(), '2027-01-08T16:00:00.000Z');
  assert.equal(new Date(toUtc('2027-07-08', 1080)).toISOString(), '2027-07-08T15:00:00.000Z');
  assert.deepEqual(toLocal(Date.parse('2026-12-31T22:30:00Z')), { date: '2027-01-01', minute: 30 });
  assert.equal(toUtc('2027-01-08', 1440), toUtc('2027-01-09', 0));
});

test('kevään kellonsiirrossa klo 3–4 puuttuu', () => {
  assert.equal(toUtc('2027-03-28', 180), null);
  assert.equal(toUtc('2027-03-28', 210), null);
  assert.equal(new Date(toUtc('2027-03-28', 180, 'forward')).toISOString(), '2027-03-28T01:00:00.000Z');
  assert.equal(new Date(toUtc('2027-03-28', 240)).toISOString(), '2027-03-28T01:00:00.000Z');
});

test('syksyn kellonsiirrossa klo 3 on kahdesti ja valitaan ensimmäinen', () => {
  assert.equal(new Date(toUtc('2027-10-31', 180)).toISOString(), '2027-10-31T00:00:00.000Z');
  assert.equal(new Date(toUtc('2027-10-31', 240)).toISOString(), '2027-10-31T02:00:00.000Z');
});

test('jokainen tasatunti koko vuoden ajalta palautuu samaksi', () => {
  for (let i = 0, date = '2027-01-01'; i < 365; i++, date = addDays(date, 1)) {
    for (let m = 0; m < 1440; m += 60) {
      const ms = toUtc(date, m);
      if (ms === null) assert.equal(`${date} ${m}`, '2027-03-28 180');
      else assert.deepEqual(toLocal(ms), { date, minute: m });
    }
  }
});

test('päivät ja muotoilut', () => {
  assert.equal(weekday('2027-01-08'), 4);
  assert.equal(monday('2027-01-10'), '2027-01-04');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.ok(isDate('2028-02-29'));
  for (const bad of ['2027-02-29', '2027-13-01', '27-01-01', '', null, 5]) assert.ok(!isDate(bad), String(bad));
  assert.equal(formatDay('2027-01-08'), 'pe 8.1.');
  assert.equal(formatRange(1080, 1200), 'klo 18–20');
  assert.equal(formatRange(1110, 1200), 'klo 18.30–20.00');
  assert.deepEqual([30, 60, 90, 120].map(formatDuration), ['30 min', '1 tunti', '1,5 tuntia', '2 tuntia']);
});
