// Tallennus muistiin. Selaimen kokeiluversio antaa `load`- ja `save`-funktiot, jotka
// käyttävät localStoragea. Rajapinta on sama kuin server/sqlite-store.js:ssä.

const empty = () => ({ v: 1, seq: 0, users: [], resources: [], bookings: [] });

export class MemoryStore {
  #data; #load; #save; #depth = 0;

  constructor({ load = () => null, save = () => {} } = {}) {
    this.#load = load;
    this.#save = save;
    this.reload();
  }

  /** Hakee tallennetut tiedot uudelleen, esimerkiksi kun toinen välilehti on muuttanut niitä. */
  reload() {
    const stored = this.#load();
    this.#data = stored?.v === 1 ? stored : this.#data ?? empty();
  }

  transaction(fn) {
    if (this.#depth) return fn();
    const before = structuredClone(this.#data);
    this.#depth++;
    try {
      const result = fn();
      this.#save(this.#data);
      return result;
    } catch (e) {
      this.#data = before;
      throw e;
    } finally {
      this.#depth--;
    }
  }

  #insert(table, row) {
    return this.transaction(() => {
      const stored = { ...row, id: ++this.#data.seq };
      this.#data[table].push(stored);
      return { ...stored };
    });
  }

  #update(table, id, change) {
    return this.transaction(() => {
      const row = this.#data[table].find((x) => x.id === id);
      Object.assign(row, change);
      return { ...row };
    });
  }

  #get(table, id) {
    const row = this.#data[table].find((x) => x.id === id);
    return row ? { ...row } : null;
  }

  #bookings(test) {
    return this.#data.bookings.filter(test).sort((a, b) => a.startAt - b.startAt || a.id - b.id).map((b) => ({ ...b }));
  }

  listResources() { return this.#data.resources.map((r) => ({ ...r })); }
  getResource(id) { return this.#get('resources', id); }
  insertResource(r) { return this.#insert('resources', r); }
  updateResource(id, r) { return this.#update('resources', id, r); }

  overlapping(resourceId, from, to) {
    return this.#bookings((b) => b.resourceId === resourceId && b.status === 'confirmed' && b.startAt < to && b.endAt > from);
  }
  insertBooking(b) {
    if (this.overlapping(b.resourceId, b.startAt, b.endAt).length) throw Object.assign(new Error('overlap'), { code: 'overlap' });
    return this.#insert('bookings', { ...b, status: 'confirmed', cancelledBy: null, seen: false });
  }
  getBooking(id) { return this.#get('bookings', id); }
  cancelBooking(id, by) { this.#update('bookings', id, { status: 'cancelled', cancelledBy: by }); }
  markSeen(id) { this.#update('bookings', id, { seen: true }); }
  countActive(userId, resourceId, now) {
    return this.#bookings((b) => b.userId === userId && b.resourceId === resourceId && b.status === 'confirmed' && b.endAt > now).length;
  }
  bookingsOf(userId, now) { return this.#bookings((b) => b.userId === userId && b.status === 'confirmed' && b.endAt > now); }
  unseenCancellations(userId, now) {
    return this.#bookings((b) => b.userId === userId && b.cancelledBy === 'admin' && !b.seen && b.endAt > now);
  }
  allUpcoming(now) { return this.#bookings((b) => b.status === 'confirmed' && b.endAt > now); }

  getUser(id) { return this.#get('users', id); }
  findUser(channel, key) {
    const row = this.#data.users.find((u) => u.channel === channel && u.key === key);
    return row ? { ...row } : null;
  }
  insertUser(u) { return this.#insert('users', u); }
  updateUser(id, change) { return this.#update('users', id, change); }
}
