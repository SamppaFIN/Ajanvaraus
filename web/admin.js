import { DAY, formatBooking, formatClock, formatDuration } from '../core/time.js';
import { SLOT_LENGTHS, describe, slotStarts } from '../core/rules.js';
import { h, button } from './dom.js';
import { cancelButtons } from './app.js';

const BLANK = { id: null, name: '', open: 540, close: 1260, slot: 60, max: 180, limit: 2, horizon: 60 };
let form = { ...BLANK };
let bookings = [];

export async function loadAdmin(app) {
  bookings = app.shown = app.data.me.admin ? await app.api.call('allBookings') : [];
}

export function adminView(app) {
  return app.data.me.admin ? manage(app) : login(app);
}

function login(app) {
  const input = h('input', { class: 'av-input', id: 'koodi', 'data-key': 'koodi', type: 'password', autocomplete: 'current-password' });
  return h('main', { class: 'page' }, h('h1', { class: 't-display' }, 'Hallinta'),
    h('form', { class: 'form', style: 'max-width:440px', onsubmit: (e) => { e.preventDefault(); app.run(() => app.api.call('login', { code: input.value })); } },
      h('p', {}, 'Täällä luodaan resurssit ja nähdään kaikki varaukset.'),
      h('div', { class: 'av-field' }, h('label', { for: 'koodi' }, 'Ylläpitokoodi'), input),
      h('div', {}, h('button', { type: 'submit', class: 'av-btn' }, 'Kirjaudu ylläpitäjäksi'))));
}

/** Kestot, jotka sopivat ajan pituuteen ja aukioloon. */
const maxOptions = (f) => [...new Set([30, 60, 120, 180, 240, 480, 720, f.slot])].filter((m) => m >= f.slot && m % f.slot === 0 && m <= f.close - f.open).sort((a, b) => a - b);

function change(app, part) {
  Object.assign(form, part);
  if (form.close - form.open < form.slot) form.close = Math.min(DAY, form.open + form.slot);
  if (form.close - form.open < form.slot) form.open = form.close - form.slot;
  const options = maxOptions(form);
  if (!options.includes(form.max)) form.max = options.filter((m) => m <= form.max).at(-1) ?? options[0];
  app.render();
}

function manage(app) {
  const { resources } = app.data;
  const f = form;
  const nameTitle = h('p', { class: 't-heading' });
  const save = h('button', { type: 'submit', class: 'av-btn', 'data-key': 'tallenna' });
  const problem = () => !f.name.trim() ? 'Anna ensin nimi'
    : resources.some((r) => r.id !== f.id && r.name.toLocaleLowerCase('fi') === f.name.trim().toLocaleLowerCase('fi')) ? 'Nimi on jo käytössä' : null;
  // Nimen kirjoittaminen päivittää vain nämä kaksi kohtaa, jotta kenttä ei vaihdu kesken kirjoituksen.
  const sync = () => {
    nameTitle.textContent = f.name.trim() || 'Resurssin nimi';
    save.disabled = !!problem();
    save.textContent = problem() ?? `Tallenna ${f.name.trim()}`;
  };
  sync();
  const time = (id, label, key, from, to) => h('div', { class: 'av-field' }, h('label', { for: id }, label),
    h('select', { class: 'av-input', id, 'data-key': id, value: f[key], onchange: (e) => change(app, { [key]: Number(e.target.value) }) },
      Array.from({ length: (to - from) / 30 + 1 }, (_, i) => from + i * 30).map((m) => h('option', { value: m }, `klo ${formatClock(m)}`))));
  const seg = (key, label, options, text) => h('div', { class: 'av-field' }, h('span', { class: 't-label', id: `ryhma-${key}` }, label),
    h('div', { class: 'av-seg', role: 'group', 'aria-labelledby': `ryhma-${key}` }, [...new Set([...options, f[key]])].sort((a, b) => a - b).map((v) =>
      h('button', { type: 'button', 'data-key': `${key}-${v}`, 'aria-pressed': String(f[key] === v), onclick: () => change(app, { [key]: v }) }, text(v)))));
  const starts = slotStarts(f);
  const reset = () => { form = { ...BLANK }; };
  const HORIZON = { 14: '2 viikkoa', 30: '1 kk', 60: '2 kk', 180: '6 kk' };

  return h('main', { class: 'page', style: 'gap:48px' },
    h('div', { class: 'cols' },
      h('form', { class: 'form', onsubmit: (e) => {
        e.preventDefault();
        if (problem()) return;
        const { id, ...values } = f;
        app.run(async () => {
          const r = await app.api.call(id ? 'updateResource' : 'createResource', id ? { id, ...values } : values);
          app.say(`${r.name} on tallennettu.`);
          reset();
        });
      } },
      h('h1', { class: 't-display' }, f.id ? 'Muokkaa' : 'Uusi resurssi'),
      h('div', { class: 'av-field' }, h('label', { for: 'nimi' }, 'Nimi'), h('input', { class: 'av-input', id: 'nimi', 'data-key': 'nimi', maxlength: 40, autocomplete: 'off', placeholder: 'Esimerkiksi Paja', value: f.name, oninput: (e) => { f.name = e.target.value; sync(); } })),
      h('div', { class: 'pair' }, time('aukeaa', 'Aukeaa', 'open', 0, DAY - 30), time('sulkeutuu', 'Sulkeutuu', 'close', f.open + 30, DAY)),
      seg('slot', 'Yhden ajan pituus', SLOT_LENGTHS, formatDuration),
      seg('max', 'Enintään kerralla', maxOptions(f), formatDuration),
      seg('limit', 'Varauksia voimassa henkilöä kohti', [1, 2, 5, 10], String),
      seg('horizon', 'Varattavissa etukäteen', [14, 30, 60, 180], (v) => HORIZON[v] ?? `${v} pv`),
      h('div', { class: 'av-actions' }, save, f.id && button('Älä muuta', () => { reset(); app.render(); }, { kind: 'quiet' }))),
      h('section', { class: 'av-brand preview', 'aria-label': 'Esikatselu' }, h('h2', { class: 't-title' }, 'Näin se näkyy varaajalle'),
        h('div', {}, h('div', {}, nameTitle, h('p', { class: 't-small muted' }, describe(f))),
          h('div', { class: 'av-slots' }, starts.map((m) => h('span', { class: 'av-slot' }, formatClock(m, true))))),
        h('p', {}, starts.length === 1 ? 'Päivässä on yksi varattava aika.' : `Päivässä on ${starts.length} varattavaa aikaa.`))),
    h('div', { class: 'cols' },
      h('section', {}, h('h2', { class: 't-title' }, 'Resurssit'),
        resources.length ? h('ul', { class: 'rows' }, resources.map((r) => h('li', {},
          h('div', {}, h('p', { class: 't-heading' }, r.name), h('p', { class: 't-small muted' }, r.active ? describe(r) : 'Pois käytöstä. Tehdyt varaukset ovat voimassa.')),
          button('Muokkaa', () => { const { active, next, ...values } = r; form = values; app.render(); document.getElementById('nimi').focus(); }, { kind: 'quiet', key: `muokkaa-${r.id}`, 'aria-label': `Muokkaa: ${r.name}` }),
          button(r.active ? 'Poista käytöstä' : 'Ota käyttöön', () => app.run(() => app.api.call('updateResource', { id: r.id, active: !r.active })), { kind: 'quiet', key: `kaytto-${r.id}`, 'aria-label': `${r.active ? 'Poista käytöstä' : 'Ota käyttöön'}: ${r.name}` }))))
          : h('p', { class: 'muted', style: 'margin-top:16px' }, 'Luo ensimmäinen resurssi yllä.')),
      h('section', {}, h('h2', { class: 't-title' }, 'Kaikki varaukset'),
        bookings.length ? h('ul', { class: 'rows' }, bookings.map((b) => h('li', {},
          h('div', {}, h('p', { class: 't-heading' }, b.resource), h('p', { class: 't-time' }, formatBooking(b)), h('p', { class: 't-small muted' }, b.person || 'Nimetön varaaja')),
          b.startAt <= app.data.now ? h('span', { class: 'av-tag av-tag--confirmed' }, 'Käynnissä')
            : cancelButtons(`hallinta-${b.id}`, `${b.resource} ${formatBooking(b)}`, async () => { await app.api.call('adminCancel', { id: b.id }); app.say('Varaus on peruttu. Varaaja näkee sen etusivullaan.'); }))))
          : h('p', { class: 'muted', style: 'margin-top:16px' }, 'Tulevia varauksia ei ole.'))),
    !app.demo && h('div', {}, button('Kirjaudu ulos', () => app.run(() => app.api.call('logout')), { kind: 'quiet' })));
}
