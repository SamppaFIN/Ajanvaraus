// Aika. Varaukset tallennetaan UTC-hetkinä, mutta säännöt ja näkymät käyttävät Suomen kelloa.
// Paikallinen aika on pari: päivä 'YYYY-MM-DD' ja minuutit keskiyöstä (18.30 = 1110).

export const ZONE = 'Europe/Helsinki';
export const DAY = 1440;

const format = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONE, hourCycle: 'h23',
  year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric'
});

const pad = (n) => String(n).padStart(2, '0');
const isoDate = (ms) => new Date(ms).toISOString().slice(0, 10);

/** UTC-hetki paikallisena seinäkellona, ilmaistuna niin kuin se olisi UTC. */
function wallClock(ms) {
  const p = {};
  for (const { type, value } of format.formatToParts(ms)) p[type] = Number(value);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}

export function toLocal(ms) {
  const wall = wallClock(ms);
  const date = isoDate(wall);
  return { date, minute: Math.floor((wall - Date.parse(date)) / 60000) };
}

/**
 * Paikallinen aika UTC-hetkeksi. Kun kelloja siirretään eteenpäin, välistä puuttuu tunti:
 * silloin tulos on null, tai siirtohetki, jos `gap` on 'forward'. Kun kelloja siirretään
 * taaksepäin, sama kellonaika on kahdesti ja tulos on niistä ensimmäinen.
 */
export function toUtc(date, minute, gap) {
  const wanted = Date.parse(date) + minute * 60000;
  const offsets = [-86400000, 86400000].map((d) => wallClock(wanted + d) - (wanted + d));
  const hits = offsets.map((o) => wanted - o).filter((ms) => wallClock(ms) === wanted);
  if (hits.length) return Math.min(...hits);
  return gap === 'forward' ? wanted - offsets[0] : null;
}

export function isDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(Date.parse(value)) && isoDate(Date.parse(value)) === value;
}

export const makeDate = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export const addDays = (date, n) => isoDate(Date.parse(date) + n * 86400000);
/** 0 = maanantai */
export const weekday = (date) => (new Date(Date.parse(date)).getUTCDay() + 6) % 7;
export const monday = (date) => addDays(date, -weekday(date));

export const WEEKDAYS = ['maanantai', 'tiistai', 'keskiviikko', 'torstai', 'perjantai', 'lauantai', 'sunnuntai'];
export const WEEKDAYS_SHORT = ['ma', 'ti', 'ke', 'to', 'pe', 'la', 'su'];
export const MONTHS = ['tammikuu', 'helmikuu', 'maaliskuu', 'huhtikuu', 'toukokuu', 'kesäkuu', 'heinäkuu', 'elokuu', 'syyskuu', 'lokakuu', 'marraskuu', 'joulukuu'];

export const dayNumber = (date) => Number(date.slice(8));
export const monthName = (date) => MONTHS[Number(date.slice(5, 7)) - 1];
/** 'pe 8.1.' */
export const formatDay = (date) => `${WEEKDAYS_SHORT[weekday(date)]} ${dayNumber(date)}.${Number(date.slice(5, 7))}.`;
/** '18' tai '18.30'; `exact` pakottaa muodon '18.00' */
export const formatClock = (minute, exact = false) => {
  const m = minute % 60;
  return m || exact ? `${Math.floor(minute / 60)}.${pad(m)}` : String(minute / 60);
};
/** 'klo 18–20' tai 'klo 18.30–20.00' */
export const formatRange = (start, end) => {
  const exact = start % 60 !== 0 || end % 60 !== 0;
  return `klo ${formatClock(start, exact)}–${formatClock(end, exact)}`;
};
export const formatBooking = (b) => `${formatDay(b.date)} ${formatRange(b.start, b.end)}`;
/** '30 min', '1 tunti', '1,5 tuntia' */
export const formatDuration = (minutes) =>
  minutes < 60 ? `${minutes} min` : minutes === 60 ? '1 tunti' : `${String(minutes / 60).replace('.', ',')} tuntia`;
