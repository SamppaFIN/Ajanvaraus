// HTTP-palvelin: sivut ja POST /api/<toiminto>. Ei ulkoisia riippuvuuksia.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { extname } from 'node:path';
import { UserError } from '../core/rules.js';
import { createRpc } from '../core/rpc.js';

const ROOT = new URL('../', import.meta.url);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
// Vain nämä tiedostot ovat julkisia. Tietokantaa tai palvelimen koodia ei voi hakea.
const PUBLIC = /^(?:web\/(?:fonts\/)?|core\/)[a-z0-9][a-z0-9-]*\.(?:js|css|woff2|svg)$/;
const STATUS = { forbidden: 403, missing: 404, taken: 409, limit: 409, duplicate: 409, throttled: 429 };
const MAX_BODY = 10_000;
const COOKIE = 'ajanvaraus';
const COOKIE_LIFE = 400 * 86400;
const ADMIN_LIFE = 12 * 3600_000;

const sha = (text) => createHash('sha256').update(text).digest();

/** Ylläpitäjän kirjautuminen: viisi väärää koodia neljännestunnissa lukitsee osoitteen. */
export function createAuth({ store, code, now = Date.now }) {
  const failures = new Map();
  const wanted = sha(code);
  return {
    isAdmin: (user) => user.adminUntil > now(),
    login(user, given, client = '') {
      const recent = (failures.get(client) ?? []).filter((t) => t > now() - 15 * 60_000);
      if (recent.length >= 5) throw new UserError('throttled', 'Liian monta yritystä. Kokeile uudelleen 15 minuutin kuluttua.');
      if (typeof given !== 'string' || !timingSafeEqual(sha(given.trim()), wanted)) {
        if (failures.size > 10_000) failures.clear();
        failures.set(client, [...recent, now()]);
        throw new UserError('forbidden', 'Koodi ei täsmää. Tarkista se palvelimen asetuksista.');
      }
      failures.delete(client);
      store.updateUser(user.id, { adminUntil: now() + ADMIN_LIFE });
    },
    logout: (user) => { store.updateUser(user.id, { adminUntil: 0 }); }
  };
}

export function createWebServer({ service, dialog, auth, secureCookie = false, log = console.error }) {
  const rpc = createRpc({ service, dialog, auth });

  function headers(res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'");
  }
  function json(res, status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  }

  /** Selain tunnistetaan satunnaisesta evästeestä. Tietokantaan menee vain sen tiiviste. */
  function visitor(req, res) {
    const given = new RegExp(`(?:^|;\\s*)${COOKIE}=([A-Za-z0-9_-]{43})(?:;|$)`).exec(req.headers.cookie ?? '')?.[1];
    const token = given ?? randomBytes(32).toString('base64url');
    res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; Max-Age=${COOKIE_LIFE}; HttpOnly; SameSite=Lax${secureCookie ? '; Secure' : ''}`);
    return service.user('web', sha(token).toString('hex'));
  }

  async function body(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BODY) throw new UserError('invalid', 'Pyyntö on liian suuri.');
      chunks.push(chunk);
    }
    let value;
    try { value = JSON.parse(Buffer.concat(chunks).toString() || '{}'); } catch { /* alla */ }
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new UserError('invalid', 'Pyyntö ei kelpaa.');
    return value;
  }

  async function api(req, res, name) {
    if (req.method !== 'POST') return json(res, 405, { error: 'Käytä POST-pyyntöä.' });
    if (!rpc.has(name)) return json(res, 404, { error: 'Tuntematon toiminto.' });
    // Toisen sivuston lomake tai skripti ei saa toimia käyttäjän nimissä.
    const origin = req.headers.origin;
    let sameOrigin = !origin;
    try { sameOrigin ||= new URL(origin).host === req.headers.host; } catch { /* hylätään */ }
    if (!sameOrigin || !/^application\/json\b/.test(req.headers['content-type'] ?? '')) return json(res, 403, { error: 'Pyyntö tuli väärästä paikasta.' });
    try {
      const params = await body(req);
      const result = rpc.call(name, visitor(req, res), params, req.socket.remoteAddress);
      json(res, 200, { result });
    } catch (e) {
      if (e instanceof UserError) return json(res, STATUS[e.code] ?? 400, { error: e.message, code: e.code });
      log(e);
      json(res, 500, { error: 'Jokin meni vikaan. Yritä hetken päästä uudelleen.' });
    }
  }

  async function page(req, res, path) {
    if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405).end(); return; }
    const file = path === '' || path === 'index.html' ? 'index.html' : path;
    if (file !== 'index.html' && !PUBLIC.test(file)) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Sivua ei löydy.'); return; }
    let data;
    try { data = await readFile(new URL(file, ROOT)); } catch { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Sivua ei löydy.'); return; }
    // Sama index.html toimii GitHub Pagesissa kokeiluversiona ja täällä oikeana.
    if (file === 'index.html') data = Buffer.from(data.toString().replace('data-mode="demo"', 'data-mode="server"'));
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)], 'Content-Length': data.length, 'Cache-Control': file.endsWith('.woff2') ? 'public, max-age=31536000' : 'no-cache' });
    res.end(req.method === 'HEAD' ? undefined : data);
  }

  return createServer((req, res) => {
    headers(res);
    const path = (req.url ?? '/').split('?')[0].slice(1);
    const done = path.startsWith('api/') ? api(req, res, path.slice(4)) : page(req, res, path);
    done.catch((e) => { log(e); if (!res.headersSent) res.writeHead(500); res.end(); });
  });
}
