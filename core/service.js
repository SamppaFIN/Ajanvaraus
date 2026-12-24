// Varausydin. Ei tiedä kanavista eikä tietokannasta: tallennus tulee `store`-oliosta
// (server/sqlite-store.js tai core/memory-store.js) ja kello funktiosta `now`.
import { addDays, formatClock, formatDuration, isDate, toLocal, toUtc } from './time.js';
import { UserError, checkResource, nameKey, slotStarts } from './rules.js';

const isId = (v) => Number.isInteger(v) && v > 0;

export class BookingService {
  constructor(store, { now = Date.now } = {}) {
    this.store = store;
    this.now = now;
  }

  today() { return toLocal(this.now()).date; }

  // --- Resurssit

  resources({ all = false } = {}) {
    return this.store.listResources().filter((r) => all || r.active)
      .sort((a, b) => a.name.localeCompare(b.name, 'fi', { numeric: true }));
  }

  resource(id, { all = false } = {}) {
    const found = isId(id) ? this.store.getResource(id) : null;
    if (!found) throw new UserError('missing', 'Resurssia ei löydy.');
    if (!found.active && !all) throw new UserError('inactive', `${found.name} ei ole nyt varattavissa.`);
    return found;
  }

  #uniqueName(name, exceptId) {
    const key = nameKey(name);
    if (this.store.listResources().some((r) => r.id !== exceptId && nameKey(r.name) === key)) {
      throw new UserError('duplicate', 'Nimi on jo käytössä. Valitse toinen nimi.');
    }
  }

  createResource(input) {
    const value = checkResource(input);
    return this.store.transaction(() => {
      this.#uniqueName(value.name);
      return this.store.insertResource({ ...value, active: true });
    });
  }

  /** Muutos koskee uusia varauksia. Voimassa olevat varaukset säilyvät. */
  updateResource(id, input) {
    return this.store.transaction(() => {
      const old = this.resource(id, { all: true });
      const value = checkResource({ ...old, ...input });
      this.#uniqueName(value.name, old.id);
      const active = typeof input.active === 'boolean' ? input.active : old.active;
      return this.store.updateResource(old.id, { ...value, active });
    });
  }

  // --- Vapaat ajat

  /** Päivän ajat tiloineen: free, taken, mine, past tai closed (liian kaukana). */
  day(resourceId, date, userId) {
    const r = this.resource(resourceId);
    if (!isDate(date)) throw new UserError('invalid', 'Päivä ei kelpaa.');
    const now = this.now();
    const tooFar = date > addDays(this.today(), r.horizon);
    const booked = this.store.overlapping(r.id, toUtc(date, 0), toUtc(addDays(date, 1), 0));
    const slots = [];
    for (const start of slotStarts(r)) {
      const startAt = toUtc(date, start);
      if (startAt === null) continue; // kellonsiirto: tätä tuntia ei ole
      const endAt = toUtc(date, start + r.slot, 'forward');
      const hit = booked.find((b) => b.startAt < endAt && b.endAt > startAt);
      const state = hit ? (hit.userId === userId ? 'mine' : 'taken') : startAt <= now ? 'past' : tooFar ? 'closed' : 'free';
      slots.push({ start, end: start + r.slot, state });
    }
    return slots;
  }

  /** Montako peräkkäistä aikaa voi varata annetusta alusta. */
  run(resource, slots, start) {
    let n = 0;
    const most = resource.max / resource.slot;
    for (let i = slots.findIndex((s) => s.start === start); i >= 0 && i < slots.length && n < most; i++) {
      if (slots[i].state !== 'free' || slots[i].start !== start + n * resource.slot) break;
      n++;
    }
    return n;
  }

  nextFree(resource, userId, days = 7) {
    for (let i = 0, date = this.today(); i < days; i++, date = addDays(date, 1)) {
      const slot = this.day(resource.id, date, userId).find((s) => s.state === 'free');
      if (slot) return { date, start: slot.start };
    }
    return null;
  }

  // --- Varaukset

  book(userId, { resourceId, date, start, count }) {
    return this.store.transaction(() => {
      const r = this.resource(resourceId);
      const now = this.now();
      if (!isDate(date)) throw new UserError('invalid', 'Päivä ei kelpaa.');
      if (!slotStarts(r).includes(start)) throw new UserError('invalid', 'Varaus ei voi alkaa tähän aikaan. Valitse aika listasta.');
      if (!Number.isInteger(count) || count < 1) throw new UserError('invalid', 'Valitse varauksen pituus.');
      if (count * r.slot > r.max) throw new UserError('too-long', `${r.name}: enintään ${formatDuration(r.max)} kerrallaan.`);
      const end = start + count * r.slot;
      if (end > r.close) throw new UserError('invalid', `${r.name} sulkeutuu klo ${formatClock(r.close)}.`);
      const startAt = toUtc(date, start);
      const endAt = toUtc(date, end, 'forward');
      if (startAt === null) throw new UserError('invalid', 'Kelloja siirretään tuona yönä, eikä tätä aikaa ole.');
      if (startAt <= now) throw new UserError('past', 'Aika on jo mennyt. Valitse myöhempi aika.');
      if (date > addDays(this.today(), r.horizon)) {
        throw new UserError('too-far', `Varauksia voi tehdä enintään ${r.horizon} päivää eteenpäin.`);
      }
      if (this.store.overlapping(r.id, startAt, endAt).length) throw this.#taken(r, date, start, userId);
      if (this.store.countActive(userId, r.id, now) >= r.limit) throw this.limitError(r);
      try {
        return this.store.insertBooking({ resourceId: r.id, userId, date, start, end, startAt, endAt, createdAt: now });
      } catch (e) {
        if (e?.code === 'overlap') throw this.#taken(r, date, start, userId);
        throw e;
      }
    });
  }

  limitError(r) {
    return new UserError('limit', r.limit === 1
      ? `Sinulla on jo varaus: ${r.name}. Uuden voi tehdä, kun se on käytetty tai peruttu.`
      : `Sinulla on jo ${r.limit} varausta: ${r.name}. Uuden voi tehdä, kun yksi niistä on käytetty tai peruttu.`);
  }

  atLimit(userId, r) { return this.store.countActive(userId, r.id, this.now()) >= r.limit; }

  #taken(r, date, start, userId) {
    const free = this.day(r.id, date, userId).filter((s) => s.state === 'free')
      .sort((a, b) => Math.abs(a.start - start) - Math.abs(b.start - start) || a.start - b.start)[0];
    return new UserError('taken', free
      ? `Aika meni juuri toiselle. Klo ${formatClock(free.start)} on vapaa.`
      : 'Aika meni juuri toiselle, eikä päivälle jäänyt vapaata.');
  }

  /** Käyttäjä peruu oman varauksensa. Toisen varauksesta kerrotaan vain, ettei sitä löydy. */
  cancel(userId, bookingId) {
    return this.store.transaction(() => {
      const b = isId(bookingId) ? this.store.getBooking(bookingId) : null;
      if (!b || b.userId !== userId) throw new UserError('missing', 'Varausta ei löydy.');
      return this.#cancel(b, 'user');
    });
  }

  cancelAsAdmin(bookingId) {
    return this.store.transaction(() => {
      const b = isId(bookingId) ? this.store.getBooking(bookingId) : null;
      if (!b) throw new UserError('missing', 'Varausta ei löydy.');
      return this.#cancel(b, 'admin');
    });
  }

  #cancel(b, by) {
    if (b.status !== 'confirmed') throw new UserError('cancelled', 'Varaus on jo peruttu.');
    if (b.startAt <= this.now()) throw new UserError('started', 'Varaus on jo alkanut, joten sitä ei voi perua.');
    this.store.cancelBooking(b.id, by);
    return this.#named(this.store.getBooking(b.id));
  }

  #named(b) { return { ...b, resource: this.store.getResource(b.resourceId).name }; }

  upcoming(userId) { return this.store.bookingsOf(userId, this.now()).map((b) => this.#named(b)); }

  /** Ylläpitäjän perumat varaukset, joita käyttäjä ei ole vielä kuitannut. */
  notices(userId) { return this.store.unseenCancellations(userId, this.now()).map((b) => this.#named(b)); }

  acknowledge(userId, bookingId) {
    const b = isId(bookingId) ? this.store.getBooking(bookingId) : null;
    if (b && b.userId === userId) this.store.markSeen(b.id);
  }

  allUpcoming() {
    return this.store.allUpcoming(this.now()).map((b) => ({ ...this.#named(b), person: this.store.getUser(b.userId)?.name || '' }));
  }

  // --- Käyttäjät

  user(channel, key) {
    return this.store.transaction(() => this.store.findUser(channel, key)
      ?? this.store.insertUser({ channel, key, name: '', adminUntil: 0, context: null, createdAt: this.now() }));
  }

  setName(userId, name) {
    const clean = typeof name === 'string' ? name.replace(/[\s\p{Cc}\p{Cf}]+/gu, ' ').trim() : '';
    if (clean.length > 60) throw new UserError('invalid', 'Nimi on liian pitkä. Enintään 60 merkkiä.');
    this.store.updateUser(userId, { name: clean });
    return clean;
  }
}
