import { WEEKDAYS, WEEKDAYS_SHORT, addDays, dayNumber, formatBooking, formatClock, formatDay, formatDuration, formatRange, monday, monthName, weekday } from '../core/time.js';
import { describe, inSentence } from '../core/rules.js';
import { h, button, icon, ICONS } from './dom.js';
import { cancelButtons } from './app.js';

const s = { id: null, date: null, start: null, end: null, slots: [], last: null, name: '' };

export function openBooking(app, id, date) {
  Object.assign(s, { id, date: date ?? null, start: null, end: null, last: null });
  if (app.route === 'varaa') app.run(async () => {});
  else app.go('varaa');
}

const list = (app) => app.data.resources.filter((r) => r.active);

export async function loadDay(app) {
  const all = list(app);
  const r = all.find((x) => x.id === s.id) ?? all[0];
  if (!r) { s.id = null; app.shown = null; return; }
  if (r.id !== s.id) Object.assign(s, { id: r.id, date: null, start: null, end: null });
  if (!s.date || s.date < app.data.today) Object.assign(s, { date: r.next?.date ?? app.data.today, start: null, end: null });
  s.slots = app.shown = await app.api.call('day', { resourceId: r.id, date: s.date });
  if (s.start !== null && !free(s.start, s.end)) Object.assign(s, { start: null, end: null });
  if (s.last && !app.data.bookings.some((b) => b.id === s.last.id)) s.last = null;
}

const free = (from, to) => {
  const wanted = s.slots.filter((x) => x.start >= from && x.end <= to);
  return wanted.length > 0 && wanted[0].start === from && wanted.at(-1).end === to && wanted.every((x) => x.state === 'free');
};

function pick(app, r, slot) {
  if (s.start === slot.start && s.end === slot.end) Object.assign(s, { start: null, end: null });
  else if (s.start !== null && slot.start >= s.end && slot.end - s.start <= r.max && free(s.start, slot.end)) s.end = slot.end;
  else Object.assign(s, { start: slot.start, end: slot.end });
  s.last = null;
  app.render();
}

const STATES = { taken: 'varattu', mine: 'oma varaus', past: 'mennyt', closed: 'ei vielä varattavissa', free: 'vapaa' };

export function bookingView(app) {
  const all = list(app);
  const r = all.find((x) => x.id === s.id);
  if (!r) return h('main', { class: 'page' }, h('h1', { class: 't-display' }, 'Varaa aika'), h('p', {}, 'Varattavaa ei ole vielä. Ylläpitäjä lisää ensimmäisen resurssin.'), h('div', {}, button('Avaa hallinta', () => app.go('hallinta'))));

  const { today } = app.data;
  const choose = (change) => { Object.assign(s, { start: null, end: null, last: null }, change); app.run(async () => {}); };
  const first = monday(s.date);
  const last = addDays(today, r.horizon);
  const clamp = (d) => d < today ? today : d > last ? last : d;
  const arrow = (name, path, target, off) => h('button', { type: 'button', class: 'round', 'data-key': name, 'aria-label': name, disabled: off, onclick: () => choose({ date: clamp(target) }) }, icon(path));

  return h('main', { class: 'page' },
    h('h1', { class: 't-display' }, 'Varaa aika'),
    h('div', { class: 'split' },
      h('section', { 'aria-label': 'Resurssit' }, all.map((x) => h('button', { type: 'button', class: `av-resource${x.id === r.id ? ' av-resource--on' : ''}`, 'data-key': `resurssi-${x.id}`, 'aria-pressed': String(x.id === r.id), onclick: () => choose({ id: x.id, date: clamp(s.date) }) }, h('b', {}, x.name), h('span', {}, describe(x))))),
      h('section', { 'aria-label': 'Vapaat ajat' },
        h('div', { class: 'head' }, h('h2', { class: 't-title' }, `${r.name}, ${WEEKDAYS[weekday(s.date)]}`), h('p', { class: 'muted' }, `${capital(monthName(s.date))} ${s.date.slice(0, 4)}`)),
        h('div', { class: 'av-days--nav' },
          arrow('Edellinen viikko', ICONS.left, addDays(first, -7), first <= today),
          h('div', { class: 'av-days' }, Array.from({ length: 7 }, (_, i) => addDays(first, i)).map((d, i) =>
            h('button', { type: 'button', class: `av-day${d === s.date ? ' av-day--on' : ''}`, 'data-key': `paiva-${i}`, disabled: d < today || d > last, 'aria-pressed': String(d === s.date), 'aria-label': `${WEEKDAYS[i]} ${dayNumber(d)}. ${monthName(d)}ta`, onclick: () => choose({ date: d }) },
              h('span', {}, WEEKDAYS_SHORT[i]), h('b', {}, String(dayNumber(d)))))),
          arrow('Seuraava viikko', ICONS.right, addDays(first, 7), addDays(first, 7) > last)),
        h('div', { class: 'av-slots' }, s.slots.map((x) => {
          const on = s.start !== null && x.start >= s.start && x.end <= s.end;
          return h('button', { type: 'button', class: `av-slot${x.state === 'mine' ? ' av-slot--mine' : on ? ' av-slot--on' : ''}`, 'data-key': `aika-${x.start}`, disabled: x.state !== 'free', 'aria-pressed': String(on), 'aria-label': `${formatRange(x.start, x.end)}, ${STATES[x.state]}`, onclick: () => pick(app, r, x) }, formatClock(x.start, true));
        })),
        h('p', { class: 'muted' }, !s.slots.some((x) => x.state === 'free') ? 'Tälle päivälle ei ole vapaata. Valitse toinen päivä.'
          : r.max === r.slot ? 'Napauta vapaata aikaa.' : `Napauta alkua ja sitten viimeistä aikaa. Enintään ${formatDuration(r.max)} kerrallaan.`),
        summary(app, r))));
}

const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);

function summary(app, r) {
  const card = (...children) => h('div', { class: 'av-approve av-approve--lock av-brand', 'aria-live': 'polite' }, ...children);
  if (s.last) {
    const b = s.last;
    return card(
      h('div', {}, h('p', {}, 'Varattu sinulle'), h('p', { class: 't-display big' }, `${b.resource} ${formatBooking(b)}`)),
      app.demo && h('p', { class: 't-small' }, 'Kokeiluversio: varaus tallentui vain tähän selaimeen.'),
      h('div', { class: 'av-actions' }, cancelButtons(`peru-${b.id}`, `${b.resource} ${formatBooking(b)}`, async () => { await app.api.call('cancel', { id: b.id }); s.last = null; }, { quiet: 'on-color', main: 'dark' })));
  }
  if (s.start === null) return card(h('p', { class: 't-heading' }, 'Valitse vapaa aika, niin näet varauksen tässä.'));
  const known = app.data.me.name;
  return card(
    h('div', {}, h('p', {}, `${r.name}, ${WEEKDAYS[weekday(s.date)]}`), h('p', { class: 't-display big' }, `${formatDay(s.date).split(' ')[1]} ${formatRange(s.start, s.end)}`)),
    known ? h('p', {}, `Varaaja: ${known}`)
      : h('div', { class: 'av-field' }, h('label', { for: 'varaaja' }, 'Nimesi, näkyy vain ylläpitäjälle'), h('input', { class: 'av-input', id: 'varaaja', 'data-key': 'varaaja', maxlength: 60, autocomplete: 'name', value: s.name, oninput: (e) => { s.name = e.target.value; } })),
    h('div', { class: 'av-actions' }, button(`Varaa ${inSentence(r.name)}`, () => app.run(async () => {
      if (!known && s.name.trim()) await app.api.call('setName', { name: s.name });
      s.last = await app.api.call('book', { resourceId: r.id, date: s.date, start: s.start, count: (s.end - s.start) / r.slot });
      Object.assign(s, { start: null, end: null });
    }), { kind: 'dark', key: 'varaa' })));
}
