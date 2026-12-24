import { addDays, formatBooking, formatClock, formatDay } from '../core/time.js';
import { inSentence } from '../core/rules.js';
import { h, askField, button } from './dom.js';
import { cancelButtons } from './app.js';
import { openChat } from './chat.js';
import { openBooking } from './booking.js';

export function homeView(app) {
  const { resources, bookings, notices } = app.data;
  const active = resources.filter((r) => r.active);
  const ask = (text) => openChat(app, text);
  const { send, field } = askField({ id: 'kysymys', placeholder: active[0] ? `${active[0].name} pe klo 18` : 'Mitä varataan ja milloin', onsend: ask });
  const ideas = [active[0] && `${active[0].name} huomenna`, active[1] && `${active[1].name} lauantaina`, 'Omat varaukset'].filter(Boolean);

  return (nav) => [
    h('div', { class: 'av-brand hero' }, nav, h('main', { class: 'page' },
      h('div', { class: 'stack' },
        h('h1', { class: 't-display' }, 'Mitä varataan?'),
        h('p', { class: 'lead' }, 'Kerro asia omin sanoin. Etsin vapaan ajan ja varaan sen vasta, kun vahvistat.'),
        h('form', { class: 'av-ask', onsubmit: send }, field),
        h('div', { class: 'av-replies' }, ideas.map((t) => button(t, () => ask(t), { kind: 'on-color' })))),
      week(app, active))),
    h('div', { class: 'page cols' },
      notices.length > 0 && h('section', { class: 'stack' }, h('h2', { class: 't-title' }, 'Ylläpitäjä perui varauksesi'),
        notices.map((n) => h('div', { class: 'av-card stack' },
          h('p', { class: 't-heading' }, `${n.resource} ${formatBooking(n)}`),
          h('div', { class: 'av-actions' },
            button('Valitse uusi aika', () => app.run(async () => { await app.api.call('acknowledge', { id: n.id }); openBooking(app, n.resourceId, n.date); })),
            button('Selvä', () => app.run(() => app.api.call('acknowledge', { id: n.id })), { kind: 'quiet' }))))),
      h('section', { class: 'stack' }, h('h2', { class: 't-title' }, 'Tulossa'),
        bookings.length ? h('ul', { class: 'rows' }, bookings.map((b) => {
          const when = formatBooking(b);
          return h('li', {},
            h('div', {}, h('p', { class: 't-heading' }, b.resource), h('p', { class: 't-time' }, when)),
            b.startAt <= app.data.now ? h('span', { class: 'av-tag av-tag--confirmed' }, 'Käynnissä')
              : [h('span', { class: 'av-tag av-tag--confirmed' }, 'Vahvistettu'), cancelButtons(`peru-${b.id}`, `${b.resource} ${when}`, () => app.api.call('cancel', { id: b.id }))]);
        })) : h('p', { class: 'muted' }, 'Sinulla ei ole vielä varauksia.')),
      h('section', { class: 'stack' }, h('h2', { class: 't-title' }, 'Seuraavaksi vapaana'),
        active.length ? h('ul', { class: 'rows' }, active.map((r) => h('li', {},
          h('div', {}, h('p', { class: 't-heading' }, r.name), h('p', { class: 't-time muted' }, nextText(r, app.data.today))),
          button('Katso ajat', () => openBooking(app, r.id, r.next?.date), { kind: 'quiet', key: `ajat-${r.id}`, 'aria-label': `Katso ajat: ${r.name}` }))))
          : h('div', { class: 'av-card stack' }, h('p', {}, 'Varattavaa ei ole vielä. Ylläpitäjä lisää ensimmäisen resurssin.'), h('div', {}, button('Avaa hallinta', () => app.go('hallinta'))))))
  ];
}

const nextText = (r, today) => !r.next ? 'Täynnä viikon ajan'
  : `${r.next.date === today ? 'Tänään' : r.next.date === addDays(today, 1) ? 'Huomenna' : formatDay(r.next.date)} klo ${formatClock(r.next.start)}`;

function week(app, active) {
  const { bookings, today } = app.data;
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const shown = bookings.filter((b) => days.includes(b.date));
  const from = Math.floor(Math.min(...active.map((r) => r.open), ...shown.map((b) => b.start), ...(active.length ? [] : [480])) / 60) * 60;
  const to = Math.ceil(Math.max(...active.map((r) => r.close), ...shown.map((b) => b.end), ...(active.length ? [] : [1320])) / 60) * 60;
  const pct = (m) => `${(m / (to - from)) * 100}%`;
  return h('section', { 'aria-label': 'Viikkosi', style: 'min-width:0' },
    h('div', { class: 'head', style: 'margin-bottom:12px' }, h('h2', { class: 't-title' }, 'Viikkosi'), h('span', { class: 't-label' }, `klo ${formatClock(from)}–${formatClock(to)}`)),
    h('div', { class: 'av-week' }, days.map((date) => {
      // Samaan aikaan osuvat varaukset jaetaan päällekkäisille kaistoille.
      const lanes = [];
      const blocks = shown.filter((b) => b.date === date).map((b) => {
        let lane = lanes.findIndex((end) => end <= b.start);
        if (lane < 0) lane = lanes.length;
        lanes[lane] = b.end;
        return { b, lane };
      });
      return h('div', { class: 'av-week__row' }, h('span', {}, formatDay(date)), h('div', { class: 'av-week__track' }, blocks.map(({ b, lane }) =>
        h('div', { class: 'av-week__block', title: `${inSentence(b.resource)} ${formatBooking(b)}`, style: `left:${pct(b.start - from)};width:${pct(b.end - b.start)};top:${(lane / lanes.length) * 100}%;bottom:auto;height:${100 / lanes.length}%;${lanes.length > 1 ? 'font-size:12px;line-height:14px' : ''}` }, b.resource))));
    })));
}
