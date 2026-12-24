// Esimerkki siitä, miten asiointi muissa palveluissa tulee toimimaan. Ei yhteyksiä mihinkään.
import { h, button, icon, ICONS } from './dom.js';

const START = { task: 'table', table: 'ask', editing: false, time: '19.00', files: { a: true, b: false }, copied: false, sent: false };
let s = structuredClone(START);
const DRAFT = 'Muutin 1.1.2027 vuokra-asuntoon, jossa asun yksin. Vuokra on 640 euroa kuukaudessa, ja vesi maksetaan erikseen. Haen asumistukea muuttopäivästä alkaen.';

export function errandsView(app) {
  const set = (part) => { s = { ...s, ...part }; app.render(); };
  const turn = ['Sinun vuorosi', ' av-tag--turn'];
  const tasks = [
    { id: 'table', name: 'Pöytä kahdelle', place: 'Ravintola Kaisla', tag: { ask: turn, done: ['Vahvistettu', ' av-tag--confirmed'], no: ['Peruttu', ''] }[s.table],
      steps: [[1, 'Löysin ravintolan oman varaussivun.'], [1, 'Lauantaina on vapaana klo 18.30, 19.00 ja 20.00.'], [1, 'Täytin lomakkeen. En ole lähettänyt sitä.']], view: table },
    { id: 'kela', name: 'Asumistuen hakemus', place: 'Kela', tag: s.sent ? ['Valmis', ' av-tag--confirmed'] : turn,
      steps: [[1, 'Kysyin sinulta asumisesi tiedot.'], [1, 'Kirjoitin hakemukseen selityksen valmiiksi.'], [s.sent, s.sent ? 'Lähetit hakemuksen itse.' : 'Sinä kirjaudut ja lähetät.']], view: official },
    { id: 'tooth', name: 'Hammaslääkärin ajan siirto', place: 'Hammashoitola Helmi', tag: ['Botti työskentelee', ' av-tag--working'],
      steps: [[1, 'Löysin hammashoitolan ajanvaraussivun.'], [0, 'Vertaan vapaita aikoja.']], view: working }
  ];
  const now = tasks.find((t) => t.id === s.task);
  return h('main', { class: 'page' },
    h('h1', { class: 't-display' }, 'Hoidan näitä'),
    h('div', { class: 'av-card stack' }, h('p', { class: 't-heading' }, 'Tämä sivu on esimerkki'), h('p', {}, 'Näin asiointi muissa palveluissa tulee toimimaan. Botti ei vielä ota yhteyttä mihinkään palveluun, ja paikat ja tiedot ovat keksittyjä.')),
    h('div', { class: 'split' },
      h('section', { 'aria-label': 'Tehtävät' }, tasks.map((t) => h('button', { type: 'button', class: `av-resource${t === now ? ' av-resource--on' : ''}`, 'data-key': `tehtava-${t.id}`, 'aria-pressed': String(t === now), onclick: () => set({ task: t.id, copied: false }) },
        h('b', {}, t.name), h('span', {}, t.place), h('em', { class: `av-tag${t.tag[1]}`, style: 'margin-top:8px' }, t.tag[0])))),
      h('section', { 'aria-label': 'Tehtävän tiedot' },
        h('h2', { class: 't-title' }, now.name),
        h('ol', { class: 'steps' }, now.steps.map(([ok, text]) => h('li', {}, icon(ok ? ICONS.check : ICONS.clock, 24), h('span', {}, text)))),
        now.view(set))));
}

function table(set) {
  if (s.table === 'no') return h('div', { class: 'av-card stack' }, h('p', { class: 't-heading' }, 'En varannut pöytää. Tietojasi ei lähetetty.'), h('div', {}, button('Palaa takaisin', () => set({ table: 'ask' }), { kind: 'quiet' })));
  if (s.table === 'done') return h('div', { class: 'av-approve av-approve--confirmed' }, h('h3', { class: 't-title' }, 'Pöytä on varattu'), h('p', {}, `Ravintola Kaisla, la 9.1. klo ${s.time}, kaksi henkilöä.`),
    h('div', { class: 'av-sheet' }, h('p', { class: 't-heading' }, 'Opin uuden palvelun'), h('p', {}, 'Tallensin ohjeen Kaislan varaussivusta ilman henkilötietojasi. Ylläpitäjä tarkistaa sen, ennen kuin käytän sitä uudelleen.')),
    h('div', { class: 'av-actions' }, button('Aloita esimerkki alusta', () => set({ table: 'ask' }), { kind: 'on-color' })));
  const facts = [['Paikka', 'Ravintola Kaisla'], ['Aika', `la 9.1. klo ${s.time}`], ['Seurue', '2 henkilöä'], ['Nimi', 'Aino Esimerkki'], ['Puhelin', '040 555 0100']];
  return h('div', { class: 'av-approve' }, h('h3', { class: 't-title' }, 'Varaanko pöydän?'),
    h('div', { class: 'av-sheet' }, h('dl', { class: 'av-facts' }, facts.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]))),
    s.editing && h('div', { class: 'av-replies', role: 'group', 'aria-label': 'Vaihda aikaa' }, ['18.30', '19.00', '20.00'].map((t) => button(t, () => set({ time: t }), { kind: t === s.time ? 'dark' : 'on-color', key: `poyta-${t}`, 'aria-pressed': String(t === s.time) }))),
    h('p', {}, 'Ravintola saa nämä tiedot. Varaus on maksuton, ja sen voi perua.'),
    h('div', { class: 'av-actions' }, button('Varaa pöytä kahdelle', () => set({ table: 'done', editing: false }), { kind: 'dark' }), button('Vaihda aikaa', () => set({ editing: !s.editing }), { kind: 'on-color', key: 'poyta-aika' }), button('Älä varaa', () => set({ table: 'no', editing: false }), { kind: 'on-color' })));
}

function official(set) {
  return [
    h('div', { class: 'stack' }, h('h3', { class: 't-heading' }, 'Teksti hakemukseen'), h('div', { class: 'av-card' }, h('p', {}, DRAFT)),
      h('div', {}, button(s.copied ? 'Kopioitu' : 'Kopioi teksti', () => navigator.clipboard?.writeText(DRAFT).then(() => set({ copied: true }), () => {}), { kind: 'quiet', key: 'kopioi' })),
      h('fieldset', { class: 'checks' }, h('legend', { class: 't-heading' }, 'Ota nämä valmiiksi'), [['a', 'Vuokrasopimus'], ['b', 'Selvitys tuloista']].map(([id, name]) =>
        h('label', {}, h('input', { type: 'checkbox', checked: s.files[id], onchange: (e) => { s.files[id] = e.target.checked; } }), name))),
      h('p', { class: 't-small muted' }, 'Liitelista on esimerkki. Tarkista ajantasaiset liitteet Kelan sivuilta.')),
    h('div', { class: 'av-approve av-approve--lock av-brand' }, h('h3', { class: 't-title' }, 'Sinä tunnistaudut'),
      h('p', {}, 'Kela vaatii vahvan tunnistautumisen. Kirjaudu itse, liitä teksti ja lähetä hakemus. En kysy enkä käsittele pankkitunnuksiasi.'),
      h('div', { class: 'av-actions' }, h('a', { class: 'av-btn av-btn--dark', href: 'https://www.kela.fi', rel: 'noopener' }, icon(ICONS.lock, 20, 2), 'Avaa kela.fi'), button(s.sent ? 'En lähettänyt vielä' : 'Lähetin hakemuksen', () => set({ sent: !s.sent }), { kind: 'on-color', key: 'lahetin' })))
  ];
}

const working = () => h('div', { class: 'av-approve av-approve--working' }, h('h3', { class: 't-title' }, 'Etsin sopivaa aikaa'), h('p', {}, 'Vertaan vapaita aikoja kalenteriisi. Kysyn sinulta ennen kuin siirrän mitään.'));
