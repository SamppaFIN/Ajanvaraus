// Resurssin tiedot ja niistä johdetut säännöt. Kaikki kestot ovat minuutteja.
import { DAY, formatDuration, formatClock } from './time.js';

/** Virhe, jonka teksti on tarkoitettu käyttäjälle sellaisenaan. */
export class UserError extends Error {
  constructor(code, message, extra = {}) {
    super(message);
    this.name = 'UserError';
    this.code = code;
    Object.assign(this, extra);
  }
}

export const SLOT_LENGTHS = [30, 60, 120];

const whole = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

/** Tarkistaa ylläpitäjän antamat tiedot ja palauttaa ne siistittyinä. */
export function checkResource(input) {
  const fail = (message) => { throw new UserError('invalid', message); };
  const name = typeof input?.name === 'string' ? input.name.replace(/[\s\p{Cc}\p{Cf}]+/gu, ' ').trim() : '';
  if (!name) fail('Anna resurssille nimi.');
  if (name.length > 40) fail('Nimi on liian pitkä. Enintään 40 merkkiä.');
  if (!/[\p{L}\p{N}]/u.test(name)) fail('Nimessä pitää olla ainakin yksi kirjain tai numero.');
  const { open, close, slot, max, limit, horizon = 60 } = input;
  if (!SLOT_LENGTHS.includes(slot)) fail('Valitse yhden ajan pituus.');
  if (!whole(open, 0, DAY - 30) || !whole(close, 30, DAY) || open % 30 || close % 30) fail('Valitse aukioloajat.');
  if (close - open < slot) fail('Aukiolon pitää olla vähintään yhden ajan mittainen.');
  if (!whole(max, slot, DAY) || max % slot) fail('Enimmäiskeston pitää olla ajan pituuden kerrannainen.');
  if (!whole(limit, 1, 50)) fail('Valitse, montako varausta yhdellä saa olla voimassa.');
  if (!whole(horizon, 1, 365)) fail('Varauksia voi avata 1–365 päivää eteenpäin.');
  return { name, open, close, slot, max, limit, horizon };
}

export const nameKey = (name) => name.toLocaleLowerCase('fi');

/** Yhden päivän varattavat alkuajat. */
export function slotStarts({ open, close, slot }) {
  const starts = [];
  for (let m = open; m + slot <= close; m += slot) starts.push(m);
  return starts;
}

export const describe = (r) =>
  `Joka päivä ${formatClock(r.open)}–${formatClock(r.close)}, enintään ${formatDuration(r.max)}`;

/** 'Sauna' -> 'sauna' lauseen sisällä, mutta 'WC' ja 'ATK-luokka' säilyvät. */
export const inSentence = (name) =>
  /^\p{Lu}\p{Lu}/u.test(name) ? name : name.charAt(0).toLocaleLowerCase('fi') + name.slice(1);
