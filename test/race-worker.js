// Yksi kilpaileva varaaja omassa säikeessään ja omalla tietokantayhteydellään.
import { parentPort, workerData } from 'node:worker_threads';
import { SqliteStore } from '../server/sqlite-store.js';
import { BookingService } from '../core/service.js';

const store = new SqliteStore(workerData.path);
const service = new BookingService(store, { now: () => workerData.now });
const user = service.user('testi', `kilpailija-${workerData.n}`);
parentPort.postMessage('valmis');
parentPort.once('message', () => {
  const won = [];
  for (const wish of workerData.wishes) {
    try { service.book(user.id, wish); won.push(wish.start); } catch (e) { if (e.code !== 'taken') throw e; }
  }
  store.close();
  parentPort.postMessage(won);
  parentPort.close();
});
