import { MemoryStore } from '../core/memory-store.js';
import { SqliteStore } from '../server/sqlite-store.js';
import { BookingService } from '../core/service.js';
import { toUtc } from '../core/time.js';

/** to 7.1.2027 klo 12 Suomen aikaa */
export const NOON = toUtc('2027-01-07', 720);
export const SAUNA = { name: 'Sauna', open: 960, close: 1320, slot: 60, max: 180, limit: 2 };
export const LAUNDRY = { name: 'Pesutupa', open: 480, close: 1260, slot: 60, max: 180, limit: 2 };

export const STORES = { muisti: () => new MemoryStore(), sqlite: () => new SqliteStore() };

export function setup(makeStore = STORES.muisti, at = NOON) {
  const clock = { now: at };
  const store = makeStore();
  const service = new BookingService(store, { now: () => clock.now });
  const [aino, eero] = ['aino', 'eero'].map((k) => service.user('testi', k).id);
  return { clock, store, service, aino, eero };
}
