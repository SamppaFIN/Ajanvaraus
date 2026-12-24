// Tallennus SQLite-tiedostoon Noden omalla node:sqlite-moduulilla.
import { DatabaseSync } from 'node:sqlite';
import { nameKey } from '../core/rules.js';

const SCHEMA = `
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  channel TEXT NOT NULL,
  key TEXT NOT NULL,
  name TEXT NOT NULL,
  admin_until INTEGER NOT NULL,
  context TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE (channel, key)
) STRICT;
CREATE TABLE resources (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  open INTEGER NOT NULL,
  close INTEGER NOT NULL,
  slot INTEGER NOT NULL,
  max INTEGER NOT NULL,
  max_active INTEGER NOT NULL,
  horizon INTEGER NOT NULL,
  active INTEGER NOT NULL
) STRICT;
CREATE TABLE bookings (
  id INTEGER PRIMARY KEY,
  resource_id INTEGER NOT NULL REFERENCES resources (id),
  user_id INTEGER NOT NULL REFERENCES users (id),
  date TEXT NOT NULL,
  start INTEGER NOT NULL,
  end INTEGER NOT NULL,
  start_at INTEGER NOT NULL,
  end_at INTEGER NOT NULL CHECK (end_at > start_at),
  status TEXT NOT NULL CHECK (status IN ('confirmed', 'cancelled')),
  cancelled_by TEXT CHECK (cancelled_by IN ('user', 'admin')),
  seen INTEGER NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX bookings_by_resource ON bookings (resource_id, start_at) WHERE status = 'confirmed';
CREATE INDEX bookings_by_user ON bookings (user_id, end_at);
-- Viimeinen varmistus: tietokanta ei hyväksy päällekkäistä varausta, tuli se mistä tahansa.
CREATE TRIGGER bookings_no_overlap BEFORE INSERT ON bookings
WHEN NEW.status = 'confirmed' AND EXISTS (
  SELECT 1 FROM bookings WHERE resource_id = NEW.resource_id AND status = 'confirmed'
    AND start_at < NEW.end_at AND end_at > NEW.start_at)
BEGIN SELECT RAISE(ABORT, 'overlap'); END;
CREATE TRIGGER bookings_no_revival BEFORE UPDATE ON bookings
WHEN NEW.status = 'confirmed' AND (OLD.status <> 'confirmed' OR NEW.resource_id <> OLD.resource_id
  OR NEW.start_at <> OLD.start_at OR NEW.end_at <> OLD.end_at)
BEGIN SELECT RAISE(ABORT, 'booking is immutable'); END;
`;

const RESOURCE = 'id, name, open, close, slot, max, max_active AS "limit", horizon, active';
const BOOKING = `id, resource_id AS resourceId, user_id AS userId, date, start, end, start_at AS startAt, end_at AS endAt,
  status, cancelled_by AS cancelledBy, seen, created_at AS createdAt`;
const USER = 'id, channel, key, name, admin_until AS adminUntil, context, created_at AS createdAt';

const resource = (row) => row ? { ...row, active: row.active === 1 } : null;
const booking = (row) => row ? { ...row, seen: row.seen === 1 } : null;
const user = (row) => row ? { ...row, context: row.context ? JSON.parse(row.context) : null } : null;

export class SqliteStore {
  #db; #depth = 0; #statements = new Map();

  constructor(path = ':memory:') {
    this.#db = new DatabaseSync(path);
    this.#db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    this.transaction(() => {
      const { user_version: version } = this.#db.prepare('PRAGMA user_version').get();
      if (version === 0) this.#db.exec(`${SCHEMA} PRAGMA user_version = 1;`);
      else if (version !== 1) throw new Error(`Tietokannan versio ${version} on uudempi kuin tämä ohjelma.`);
    });
  }

  close() { this.#db.close(); }

  /** Kirjoituslukko otetaan heti, joten tarkistus ja tallennus ovat yksi jakamaton toimenpide. */
  transaction(fn) {
    if (this.#depth) return fn();
    this.#db.exec('BEGIN IMMEDIATE');
    this.#depth++;
    try {
      const result = fn();
      this.#db.exec('COMMIT');
      return result;
    } catch (e) {
      this.#db.exec('ROLLBACK');
      throw e;
    } finally {
      this.#depth--;
    }
  }

  #sql(text) {
    let s = this.#statements.get(text);
    if (!s) this.#statements.set(text, s = this.#db.prepare(text));
    return s;
  }

  listResources() { return this.#sql(`SELECT ${RESOURCE} FROM resources ORDER BY id`).all().map(resource); }
  getResource(id) { return resource(this.#sql(`SELECT ${RESOURCE} FROM resources WHERE id = ?`).get(id)); }
  insertResource(r) {
    const { lastInsertRowid } = this.#sql(`INSERT INTO resources (name, name_key, open, close, slot, max, max_active, horizon, active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(r.name, nameKey(r.name), r.open, r.close, r.slot, r.max, r.limit, r.horizon, Number(r.active));
    return this.getResource(Number(lastInsertRowid));
  }
  updateResource(id, r) {
    this.#sql(`UPDATE resources SET name = ?, name_key = ?, open = ?, close = ?, slot = ?, max = ?, max_active = ?, horizon = ?, active = ?
      WHERE id = ?`).run(r.name, nameKey(r.name), r.open, r.close, r.slot, r.max, r.limit, r.horizon, Number(r.active), id);
    return this.getResource(id);
  }

  overlapping(resourceId, from, to) {
    return this.#sql(`SELECT ${BOOKING} FROM bookings WHERE resource_id = ? AND status = 'confirmed' AND start_at < ? AND end_at > ?
      ORDER BY start_at`).all(resourceId, to, from).map(booking);
  }
  insertBooking(b) {
    try {
      const { lastInsertRowid } = this.#sql(`INSERT INTO bookings
        (resource_id, user_id, date, start, end, start_at, end_at, status, cancelled_by, seen, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmed', NULL, 0, ?)`)
        .run(b.resourceId, b.userId, b.date, b.start, b.end, b.startAt, b.endAt, b.createdAt);
      return this.getBooking(Number(lastInsertRowid));
    } catch (e) {
      if (e?.message === 'overlap') throw Object.assign(new Error('overlap'), { code: 'overlap' });
      throw e;
    }
  }
  getBooking(id) { return booking(this.#sql(`SELECT ${BOOKING} FROM bookings WHERE id = ?`).get(id)); }
  cancelBooking(id, by) { this.#sql(`UPDATE bookings SET status = 'cancelled', cancelled_by = ? WHERE id = ?`).run(by, id); }
  markSeen(id) { this.#sql('UPDATE bookings SET seen = 1 WHERE id = ?').run(id); }
  countActive(userId, resourceId, now) {
    return this.#sql(`SELECT count(*) AS n FROM bookings WHERE user_id = ? AND resource_id = ? AND status = 'confirmed' AND end_at > ?`)
      .get(userId, resourceId, now).n;
  }
  bookingsOf(userId, now) {
    return this.#sql(`SELECT ${BOOKING} FROM bookings WHERE user_id = ? AND status = 'confirmed' AND end_at > ? ORDER BY start_at, id`)
      .all(userId, now).map(booking);
  }
  unseenCancellations(userId, now) {
    return this.#sql(`SELECT ${BOOKING} FROM bookings WHERE user_id = ? AND cancelled_by = 'admin' AND seen = 0 AND end_at > ?
      ORDER BY start_at, id`).all(userId, now).map(booking);
  }
  allUpcoming(now) {
    return this.#sql(`SELECT ${BOOKING} FROM bookings WHERE status = 'confirmed' AND end_at > ? ORDER BY start_at, id`).all(now).map(booking);
  }

  getUser(id) { return user(this.#sql(`SELECT ${USER} FROM users WHERE id = ?`).get(id)); }
  findUser(channel, key) { return user(this.#sql(`SELECT ${USER} FROM users WHERE channel = ? AND key = ?`).get(channel, key)); }
  insertUser(u) {
    const { lastInsertRowid } = this.#sql(`INSERT INTO users (channel, key, name, admin_until, context, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
      .run(u.channel, u.key, u.name, u.adminUntil, u.context ? JSON.stringify(u.context) : null, u.createdAt);
    return this.getUser(Number(lastInsertRowid));
  }
  updateUser(id, change) {
    const u = { ...this.getUser(id), ...change };
    this.#sql('UPDATE users SET name = ?, admin_until = ?, context = ? WHERE id = ?')
      .run(u.name, u.adminUntil, u.context ? JSON.stringify(u.context) : null, id);
    return this.getUser(id);
  }
}
