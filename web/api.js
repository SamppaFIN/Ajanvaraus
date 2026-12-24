// Yhteys varausytimeen. Palvelimella kutsut menevät verkon yli. Kokeiluversiossa (GitHub Pages)
// sama ydin toimii suoraan selaimessa ja tallentaa localStorageen.
import { addDays } from '../core/time.js';

export class ApiError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

function serverApi() {
  return {
    async call(name, params = {}) {
      let res;
      try {
        res = await fetch(`api/${name}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(params) });
      } catch {
        throw new ApiError('Palvelimeen ei saada yhteyttä. Tarkista verkko ja yritä uudelleen.', 'offline');
      }
      const body = await res.json().catch(() => null);
      if (!res.ok || !body) throw new ApiError(body?.error ?? 'Palvelin ei vastaa. Yritä hetken päästä uudelleen.', body?.code);
      return body.result;
    }
  };
}

const KEY = 'ajanvaraus-kokeilu';

async function demoApi() {
  const [{ MemoryStore }, { BookingService }, { Dialog }, { createRpc }, { UserError }, { EXAMPLES }] = await Promise.all(
    ['memory-store', 'service', 'dialog', 'rpc', 'rules', 'examples'].map((f) => import(`../core/${f}.js`)));
  const store = new MemoryStore({
    load: () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } },
    save: (data) => { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* tiedot säilyvät vain tämän sivun ajan */ } }
  });
  const service = new BookingService(store);
  if (!store.listResources().length) seed(service, EXAMPLES);
  // Kokeilussa jokainen on oman selaimensa ylläpitäjä.
  const rpc = createRpc({ service, dialog: new Dialog(service), auth: { isAdmin: () => true, login() {}, logout() {} } });
  return {
    async call(name, params) {
      store.reload();
      try {
        return structuredClone(rpc.call(name, service.user('web', 'minä'), params));
      } catch (e) {
        if (e instanceof UserError) throw new ApiError(e.message, e.code);
        throw e;
      }
    },
    reset() { try { localStorage.removeItem(KEY); } catch { /* ei tallennettua */ } location.reload(); }
  };
}

/** Esimerkkiresurssit ja muutama naapurin varaus, jotta kalenteri ei ole tyhjä. */
function seed(service, examples) {
  const ids = examples.map((r) => service.createResource(r).id);
  const neighbours = [1, 2, 3].map((n) => {
    const { id } = service.user('web', `naapuri-${n}`);
    service.setName(id, `Naapuri ${n}`);
    return id;
  });
  const bookings = [[0, 0, 1, 960, 1], [1, 0, 2, 1080, 3], [2, 0, 4, 1140, 1], [0, 1, 1, 540, 3], [1, 1, 3, 960, 3], [2, 2, 2, 480, 8], [0, 3, 1, 1020, 4], [2, 3, 5, 720, 3]];
  for (const [who, what, inDays, start, count] of bookings) {
    service.book(neighbours[who], { resourceId: ids[what], date: addDays(service.today(), inDays), start, count });
  }
}

export const connect = (mode) => mode === 'server' ? serverApi() : demoApi();
