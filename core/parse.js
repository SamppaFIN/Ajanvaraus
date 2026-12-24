// Tulkitsee suomenkielisen pyynnön, esimerkiksi "sauna perjantaina kuudelta kahdeksi tunniksi".
// Tulos on aina ehdotus: mitään ei varata ennen kuin käyttäjä vahvistaa painikkeella.
import { DAY, addDays, isDate, makeDate, monday, weekday } from './time.js';

const L = '(?<![\\p{L}\\p{N}])';
const R = '(?![\\p{L}\\p{N}])';
const word = (source) => new RegExp(`${L}(?:${source})${R}`, 'u');

const FROM_AT = ['yhdeltä', 'kahdelta', 'kolmelta', 'neljältä', 'viideltä', 'kuudelta', 'seitsemältä', 'kahdeksalta', 'yhdeksältä', 'kymmeneltä', 'yhdeltätoista', 'kahdeltatoista'];
const FROM = ['yhdestä', 'kahdesta', 'kolmesta', 'neljästä', 'viidestä', 'kuudesta', 'seitsemästä', 'kahdeksasta', 'yhdeksästä', 'kymmenestä', 'yhdestätoista', 'kahdestatoista'];
const UNTIL = ['yhteen', 'kahteen', 'kolmeen', 'neljään', 'viiteen', 'kuuteen', 'seitsemään', 'kahdeksaan', 'yhdeksään', 'kymmeneen', 'yhteentoista', 'kahteentoista'];
const PLAIN = ['yksi', 'kaksi', 'kolme', 'neljä', 'viisi', 'kuusi', 'seitsemän', 'kahdeksan', 'yhdeksän', 'kymmenen', 'yksitoista', 'kaksitoista'];
const AMOUNT = [['yksi', 'yhden', 'yhdeksi'], ['kaksi', 'kahden', 'kahdeksi'], ['kolme', 'kolmen', 'kolmeksi'], ['neljä', 'neljän', 'neljäksi'], ['viisi', 'viiden', 'viideksi'], ['kuusi', 'kuuden', 'kuudeksi'], ['seitsemän', 'seitsemäksi'], ['kahdeksan', 'kahdeksaksi']];
const any = (list) => [...list].sort((a, b) => b.length - a.length).join('|');
const hourOf = (list, w) => list.indexOf(w) + 1;

const DAY_STEMS = ['maanantai', 'tiistai', 'keskiviik', 'torstai', 'perjantai', 'lauantai', 'sunnuntai'];
const DAY_SHORT = ['ma', 'ti', 'ke', 'to', 'pe', 'la', 'su'];

const lower = (s) => s.toLocaleLowerCase('fi').replace(/[–—−\u2060]+/g, (c) => c.includes('\u2060') && c.length === 1 ? '' : '-');

/** Kuinka pitkän alun sanasta pitää täsmätä, jotta "pesutuvan" löytää resurssin "Pesutupa". */
function needed(name) {
  if (name.length <= 3) return name.length;
  return Math.max(3, name.length - (/[kpt]+[aeiouyäö]$/.test(name) ? 2 : name.length > 4 ? 1 : 0));
}
function sameWord(name, token) {
  if (/\d/.test(name)) return name === token; // "Sali 1" ei ole "klo 18"
  let i = 0;
  while (i < name.length && i < token.length && name[i] === token[i]) i++;
  if (i < needed(name) || (name.length <= 3 && token.length > name.length + 3)) return false;
  return token.length - i <= 7;
}

/** Palauttaa parhaiten täsmäävät resurssit ja tekstin, josta niiden nimet on poistettu. */
function findResources(text, resources) {
  const tokens = [...text.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ t: m[0], at: m.index }));
  let best = 0;
  let hits = [];
  for (const r of resources) {
    const words = lower(r.name).match(/[\p{L}\p{N}]+/gu) ?? [];
    const used = [];
    for (const w of words) {
      const token = tokens.find((x) => !used.includes(x) && sameWord(w, x.t));
      if (token) used.push(token);
    }
    if (!used.some((x) => /\p{L}/u.test(x.t))) continue;
    // Kaikki nimen sanat täsmäävät > osa täsmää. Useampi sana on aina tarkempi.
    const score = used.length * 10 + (used.length === words.length ? 5 : 0);
    if (score > best) { best = score; hits = []; }
    if (score === best) hits.push({ id: r.id, used });
  }
  let rest = text;
  for (const { t, at } of hits.length === 1 ? hits[0].used : hits.flatMap((h) => h.used).filter((x) => /\p{L}/u.test(x.t))) {
    rest = rest.slice(0, at) + ' '.repeat(t.length) + rest.slice(at + t.length);
  }
  return { ids: hits.map((h) => h.id), rest };
}

export function parseRequest(input, { resources, today }) {
  const text = lower(String(input)).slice(0, 300);
  const out = { intent: 'unknown', resourceIds: [], date: null, badDate: false, time: null, until: null, duration: null };
  const found = findResources(text, resources);
  out.resourceIds = found.ids;
  let rest = found.rest;
  const take = (re) => {
    const m = re.exec(rest);
    if (m) rest = rest.slice(0, m.index) + ' '.repeat(m[0].length) + rest.slice(m.index + m[0].length);
    return m;
  };

  // --- Päivä
  let m;
  const numeric = /(?<![\d.:]|klo\s{0,3})(\d{1,2})\.(\d{1,2})(\.(\d{4})?)?(?![\d:])/u.exec(rest);
  if (numeric && Number(numeric[2]) <= 12 && (numeric[3] || numeric[2].length === 1 || /klo|kello/.test(rest))) {
    take(/(?<![\d.:]|klo\s{0,3})(\d{1,2})\.(\d{1,2})(\.(\d{4})?)?(?![\d:])/u);
    const [, d, mon, , y] = numeric;
    const year = Number(y ?? today.slice(0, 4));
    let date = makeDate(year, Number(mon), Number(d));
    if (!y && isDate(date) && date < today) date = makeDate(year + 1, Number(mon), Number(d));
    if (isDate(date)) out.date = date; else out.badDate = true;
  } else if (take(word('ylihuo(?:menna|miselle|misen|miseksi)'))) out.date = addDays(today, 2);
  else if (take(word('huo(?:menna|miselle|misen|miseksi|menissa)|huomiselle|huomisen|huomiseksi'))) out.date = addDays(today, 1);
  else if (take(word('tänään|tänä\\s+(?:iltana|aamuna|päivänä)|täksi\\s+(?:illaksi|päiväksi)'))) {
    out.date = today;
    if (/ilta|illa/.test(text)) out.evening = true;
  } else if ((m = take(new RegExp(`${L}(ensi\\s+(?:viikon\\s+)?)?(?:(${DAY_STEMS.join('|')})\\p{L}*|(${DAY_SHORT.join('|')})(?:na)?)${R}`, 'u')))) {
    const wd = m[2] ? DAY_STEMS.indexOf(m[2]) : DAY_SHORT.indexOf(m[3]);
    out.date = m[1] ? addDays(monday(today), 7 + wd) : addDays(today, (wd - weekday(today) + 7) % 7);
  }

  // --- Kesto
  if (take(word('puolitoista\\s+tuntia|puoleksitoista\\s+tunniksi|puolentoista\\s+tunnin'))) out.duration = 90;
  else if (take(word('puoli\\s+tuntia|puoleksi\\s+tunniksi|puolen\\s+tunnin'))) out.duration = 30;
  else if ((m = take(/(?<![\d.,:-])(\d{1,2})(?:[.,](5))?\s*(?:h|t|tun(?:ti|tia|nin|niksi))(?![\p{L}\p{N}])/u))) out.duration = Number(m[1]) * 60 + (m[2] ? 30 : 0);
  else if ((m = take(word(`(${any(AMOUNT.flat())})\\s+tun(?:ti|tia|nin|niksi)`)))) out.duration = (AMOUNT.findIndex((a) => a.includes(m[1])) + 1) * 60;
  else if ((m = take(/(?<![\d.,:-])(\d{1,3})\s*min(?:uuttia|uutin|uutiksi)?(?![\p{L}\p{N}])/u))) out.duration = Number(m[1]);
  else if (take(word('tunniksi|tunnin'))) out.duration = 60;

  // --- Kellonaika
  if (take(word('aamulla|aamuksi|aamupäivällä|aamusta'))) out.evening = false;
  else if (take(word('illalla|illaksi|iltapäivällä|illasta|iltana'))) out.evening = true;
  const clock = (h, min) => {
    const minute = Number(h) * 60 + Number(min ?? 0);
    return Number(min ?? 0) < 60 && minute <= DAY ? { minute, spoken: false } : null;
  };
  const spoken = (h, half) => ({ minute: h * 60 - (half ? 30 : 0), spoken: true });
  if ((m = take(/(?<![\d.:])(\d{1,2})(?:[.:](\d{2}))?\s*-\s*(\d{1,2})(?:[.:](\d{2}))?(?![\d:])/u))) {
    out.time = clock(m[1], m[2]);
    out.until = out.time && clock(m[3], m[4]);
  } else if ((m = take(word(`(${any(FROM)})\\s+(${any(UNTIL)})`)))) {
    out.time = spoken(hourOf(FROM, m[1]));
    out.until = spoken(hourOf(UNTIL, m[2]));
  } else if ((m = take(word(`(puoli\\s+)(${any([...FROM_AT, ...PLAIN])})|(${any([...FROM_AT, ...FROM])})|(?:klo|kello)\\s+(${any(PLAIN)})`)))) {
    const w = m[2] ?? m[3] ?? m[4];
    out.time = spoken(Math.max(...[FROM_AT, FROM, PLAIN].map((list) => hourOf(list, w))), !!m[1]);
  } else if ((m = take(/(?:klo|kello)\s*(\d{1,2})(?:[.:](\d{2}))?(?!\d)/u))
    || ((out.resourceIds.length || out.date || out.duration || /^\s*\d{1,2}([.:]\d{2})?\s*$/.test(rest))
      && (m = take(/(?<![\p{L}\d.,:])(\d{1,2})(?:[.:](\d{2}))?(?![\d.,:]|\s*(?:hlö|henk|heng))/u)))) {
    out.time = clock(m[1], m[2]);
  }

  // --- Mitä halutaan
  const has = (source) => word(source).test(text);
  const details = out.resourceIds.length || out.date || out.badDate || out.time || out.duration;
  if (has('peru|perun|perua|peruisin|perutaan|perukaa|peruuta|peruutan|peruuttaa|peruuttaisin|peruutus')) out.intent = 'cancel';
  else if (has('omat|varaukseni|varauksiani|varaukset|varannut')) out.intent = 'list';
  else if (!out.resourceIds.length && /kela(?!i)|asumistu|opintotu|vero(?!n)|hakemu|ravintol|pöytä|pöydän|parturi|kampaa|hammas|hiero|lääkär/.test(text)) out.intent = 'errand';
  else if (has('apua|ohje|ohjeet|help|start|mitä\\s+osaat|mitä\\s+voit\\s+tehdä')) out.intent = 'help';
  else if (has('kyllä|joo|juu|ok|okei|selvä|sopii|vahvista') && !details) out.intent = 'yes';
  else if (has('ei|en|älä|unohda|keskeytä|lopeta') && !details) out.intent = 'no';
  else if (details || /varaa|vara(?:ta|isin|ukse|us)|resurss|vapaa/.test(text)) out.intent = 'book';
  else if (has('moi|moikka|hei|heippa|terve|morjens|moro|huomenta|päivää|iltaa')) out.intent = 'help';
  return out;
}

/** "kuudelta" on saunassa 18 ja aamulla avoinna olevassa pesutuvassa voi olla 6: aukiolo ratkaisee. */
export function resolveMinute(time, resource, evening) {
  const { minute, spoken } = time;
  if (minute > 720 || minute < 60) return minute;
  const later = minute === 720 ? minute : minute + 720;
  const open = (m) => m >= resource.open && m < resource.close;
  if (evening === true) return later;
  if (evening === false) return minute;
  if (open(minute) && open(later)) return spoken && minute < 7 * 60 ? later : minute;
  return open(later) ? later : minute;
}
