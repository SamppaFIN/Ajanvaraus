// Käynnistys: node server/main.js. Asetukset tulevat ympäristömuuttujista, katso .env.example.
import { mkdirSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname } from 'node:path';
import { SqliteStore } from './sqlite-store.js';
import { createAuth, createWebServer } from './http.js';
import { BookingService } from '../core/service.js';
import { Dialog } from '../core/dialog.js';
import { EXAMPLES } from '../core/examples.js';

const { DATABASE = 'data/ajanvaraus.db', HOST = '127.0.0.1', PORT = '3000', PUBLIC_URL = '' } = process.env;
let code = process.env.ADMIN_CODE?.trim();
if (code && code.length < 8) {
  console.error('ADMIN_CODE on liian lyhyt. Anna vähintään 8 merkkiä.');
  process.exit(1);
}

mkdirSync(dirname(DATABASE), { recursive: true });
const store = new SqliteStore(DATABASE);
const service = new BookingService(store);

if (process.argv.includes('--esimerkit')) {
  const known = new Set(service.resources({ all: true }).map((r) => r.name));
  for (const r of EXAMPLES) if (!known.has(r.name)) console.log(`Lisätty: ${service.createResource(r).name}`);
  store.close();
} else {
  if (!code) {
    code = randomBytes(9).toString('base64url');
    console.log(`Ylläpitokoodi tälle käynnistykselle: ${code}`);
    console.log('Aseta pysyvä koodi muuttujalla ADMIN_CODE.');
  }
  const server = createWebServer({ service, dialog: new Dialog(service), auth: createAuth({ store, code }), secureCookie: PUBLIC_URL.startsWith('https:') });
  server.listen(Number(PORT), HOST, () => console.log(`Ajanvarausbotti: http://${HOST}:${server.address().port}`));
  const stop = () => { server.close(() => { store.close(); process.exit(0); }); server.closeAllConnections(); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
