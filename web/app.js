import { h, button, tidy } from './dom.js';
import { connect } from './api.js';
import { homeView } from './home.js';
import { chatView } from './chat.js';
import { bookingView, loadDay } from './booking.js';
import { errandsView } from './errands.js';
import { adminView, loadAdmin } from './admin.js';

const ROUTES = {
  '': { name: 'Etusivu', view: homeView, hero: true },
  keskustelu: { name: 'Keskustelu', view: chatView },
  varaa: { name: 'Varaa', view: bookingView, load: loadDay },
  asioinnit: { name: 'Asioinnit', view: errandsView },
  hallinta: { name: 'Hallinta', view: adminView, load: loadAdmin }
};
const THEMES = { timantti: 'Timantti', titaani: 'Titaani', kulta: 'Kulta' };
const root = document.getElementById('app');
const toast = document.getElementById('viesti');
let toastTimer;
let busy = false;

export const app = {
  demo: document.body.dataset.mode !== 'server',
  api: null,
  data: null,
  route: '',
  /** Painikkeen avain, joka odottaa vahvistusta ("Peru" -> "Peru varmasti"). */
  confirming: null,

  say(text) {
    clearTimeout(toastTimer);
    toast.textContent = tidy(text);
    toastTimer = setTimeout(() => { toast.textContent = ''; }, 7000);
  },
  go(route) { location.hash = `#/${route}`; },

  async refresh() {
    app.data = await app.api.call('state');
    await ROUTES[app.route].load?.(app);
  },
  /** Suorittaa toiminnon, kertoo virheen käyttäjälle ja päivittää näkymän. */
  async run(action) {
    if (busy) return;
    busy = true;
    try {
      await action();
    } catch (e) {
      if (!e.code) console.error(e);
      app.say(e.code ? e.message : 'Jokin meni vikaan. Lataa sivu uudelleen.');
    }
    try { await app.refresh(); } catch { /* syy on jo kerrottu */ }
    busy = false;
    app.confirming = null;
    app.render();
  },

  render() {
    const active = document.activeElement?.closest?.('[data-key]')?.dataset.key;
    const { view, hero, name } = ROUTES[app.route];
    document.title = app.route ? `${name} – Ajanvarausbotti` : 'Ajanvarausbotti';
    const content = view(app);
    root.replaceChildren(...(hero ? content(nav(true)) : [nav(false), content]), ...(app.route === 'keskustelu' ? [] : [foot()]));
    if (active) root.querySelector(`[data-key="${CSS.escape(active)}"]`)?.focus({ preventScroll: true });
  }
};

function nav(color) {
  const mark = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ width: 34, height: 30, viewBox: '0 0 34 30', 'aria-hidden': 'true' })) mark.setAttribute(k, v);
  for (const [x, y, w, fill] of [[0, 0, 20, color ? 'var(--sheet)' : 'var(--control-line)'], [8, 11, 26, 'currentColor'], [3, 22, 14, 'var(--confirmed)']]) {
    const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    for (const [k, v] of Object.entries({ x, y, width: w, height: 8, rx: 4, fill })) r.setAttribute(k, v);
    mark.append(r);
  }
  const theme = document.documentElement.dataset.theme;
  return h('nav', { class: `av-nav${color ? ' av-nav--color' : ''}`, 'aria-label': 'Päävalikko' },
    h('a', { class: 'av-logo', href: '#/' }, mark, 'Ajanvarausbotti'),
    h('ul', {}, Object.entries(ROUTES).map(([path, r]) => h('li', {}, h('a', { href: `#/${path}`, 'data-key': `nav-${path}`, 'aria-current': path === app.route && 'page' }, r.name)))),
    h('div', { class: 'av-themes', role: 'group', 'aria-label': 'Teema' }, Object.entries(THEMES).map(([id, label]) =>
      h('button', { type: 'button', 'data-sw': id, 'data-key': `teema-${id}`, 'aria-label': `Teema: ${label}`, 'aria-pressed': String(id === theme), onclick: () => {
        document.documentElement.dataset.theme = id;
        try { localStorage.setItem('ajanvaraus-teema', id); } catch { /* teema säilyy tämän käynnin ajan */ }
        app.render();
      } }, label))));
}

function foot() {
  return h('footer', { class: 'foot t-small' }, app.demo
    ? [h('p', {}, 'Kokeiluversio. Varaukset tallentuvat vain tähän selaimeen, eikä kukaan muu näe niitä.'),
      h('button', { type: 'button', class: 'link', onclick: () => app.api.reset() }, 'Aloita kokeilu alusta')]
    : h('p', {}, 'Ajanvarausbotti'));
}

/** Kaksivaiheinen peruminen: ensimmäinen painallus kysyy, toinen peruu. */
export function cancelButtons(key, label, action, { quiet = 'quiet', main = '' } = {}) {
  if (app.confirming !== key) return button('Peru', () => { app.confirming = key; app.render(); }, { kind: quiet, key, 'aria-label': `Peru varaus: ${tidy(label)}` });
  return [button('Peru varmasti', () => app.run(action), { kind: main, key, 'aria-label': `Peru varmasti: ${tidy(label)}` }),
    button('Pidä', () => { app.confirming = null; app.render(); }, { kind: quiet })];
}

async function navigate(first) {
  const path = location.hash.replace(/^#\/?/, '');
  app.route = Object.hasOwn(ROUTES, path) ? path : '';
  app.confirming = null;
  toast.textContent = '';
  try {
    await app.refresh();
  } catch (e) {
    if (!e.code) console.error(e);
    root.replaceChildren(h('main', { class: 'page' }, h('h1', { class: 't-display' }, 'Ei yhteyttä'), h('p', {}, e.code ? e.message : 'Jokin meni vikaan.'), h('div', {}, button('Yritä uudelleen', () => navigate(true)))));
    return;
  }
  app.render();
  if (first) return;
  scrollTo(0, 0);
  if (app.route !== 'keskustelu') { const title = root.querySelector('h1'); title.tabIndex = -1; title.focus({ preventScroll: true }); }
}

/** Näyttää muiden tekemät varaukset, kun sivulle palataan tai se on auki pitkään. */
async function update() {
  if (document.hidden || busy || !app.data || app.confirming) return;
  const snapshot = () => JSON.stringify([{ ...app.data, now: 0 }, app.shown]);
  const before = snapshot();
  try { await app.refresh(); } catch { return; }
  if (before !== snapshot()) app.render();
}

app.api = await connect(document.body.dataset.mode);
addEventListener('hashchange', () => navigate(false));
addEventListener('storage', update);
document.addEventListener('visibilitychange', update);
setInterval(update, 60_000);
await navigate(true);
