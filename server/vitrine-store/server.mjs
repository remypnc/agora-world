// AGORA · serveur ÉPHÉMÈRE LOCAL de recette pour les vitrines du modèle sans IA.
//
// Ce n'est PAS un service réel : il écoute seulement sur 127.0.0.1, accepte seulement des comptes de test
// (@agora.test), délivre un jeton sans mot de passe et range les données dans un dossier temporaire.
// Il sert à fixer et tester le CONTRAT de persistance : une vitrine appartient à un compte, le même compte la
// retrouve depuis un autre navigateur et après redémarrage, un autre compte ne la voit pas (404, pas 403).
// Le contrôle propriétaire est fait ici, côté serveur ; le localStorage du navigateur n'est jamais une sécurité.
//
//   node server/vitrine-store/server.mjs --origin http://127.0.0.1:8765 [--port 0] [--dir /tmp/…]
import { createServer } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const MAX_HTML = 200_000;
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); };
const ownerOf = (email) => 'acc-' + createHash('sha256').update(email).digest('hex').slice(0, 16);

export function createStore({ dir }) {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, 'vitrines.json');
  const data = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { vitrines: {} };
  const persist = () => { const tmp = file + '.tmp'; writeFileSync(tmp, JSON.stringify(data)); renameSync(tmp, file); };
  return {
    file,
    put(owner, parcelKey, v) {
      const id = 'srv-' + fnv(owner + ':' + parcelKey);
      data.vitrines[id] = { id, owner, parcelKey, title: v.title, html: v.html, htmlHash: v.htmlHash, mode: 'modele', savedAt: new Date().toISOString() };
      persist();
      return data.vitrines[id];
    },
    get(owner, id) { const v = data.vitrines[id]; return v && v.owner === owner ? v : null; },
    list(owner) { return Object.values(data.vitrines).filter((v) => v.owner === owner).map(({ html, ...rest }) => rest); },
    count() { return Object.keys(data.vitrines).length; },
  };
}

export function startServer({ port = 0, origin, dir = mkdtempSync(join(tmpdir(), 'agora-vitrines-')) } = {}) {
  if (!origin || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)) throw new Error('--origin doit être une origine locale http://127.0.0.1:PORT');
  const store = createStore({ dir });
  const sessions = new Map(); // jeton → compte (en mémoire : un redémarrage demande une nouvelle session, les vitrines restent)
  const send = (res, status, body) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, PUT, POST, OPTIONS', 'cache-control': 'no-store', vary: 'origin' });
    res.end(body === undefined ? '' : JSON.stringify(body));
  };
  const server = createServer(async (req, res) => {
    if (req.headers.origin && req.headers.origin !== origin) return send(res, 403, { error: 'Origine refusée' });
    if (req.method === 'OPTIONS') return send(res, 204);
    let body = {};
    if (req.method === 'POST' || req.method === 'PUT') {
      let raw = ''; for await (const c of req) { raw += c; if (raw.length > MAX_HTML + 10_000) return send(res, 413, { error: 'Trop grand' }); }
      try { body = raw ? JSON.parse(raw) : {}; } catch { return send(res, 400, { error: 'JSON invalide' }); }
    }
    const url = new URL(req.url, 'http://local');
    if (req.method === 'POST' && url.pathname === '/sessions') {
      const email = String(body.email || '').trim().toLowerCase();
      if (!/^[a-z0-9._+-]+@agora\.test$/.test(email)) return send(res, 403, { error: 'Comptes de test @agora.test uniquement' });
      const token = randomBytes(24).toString('hex'); sessions.set(token, ownerOf(email));
      return send(res, 200, { token, owner: ownerOf(email) });
    }
    const owner = sessions.get(String(req.headers.authorization || '').replace(/^Bearer /, ''));
    if (!owner) return send(res, 401, { error: 'Session de test requise' });
    let m;
    if (req.method === 'PUT' && (m = url.pathname.match(/^\/vitrines\/by-parcel\/([\w-]{1,40})$/))) {
      const { title, html, htmlHash } = body;
      if (typeof html !== 'string' || !html || html.length > MAX_HTML) return send(res, 400, { error: 'Page manquante ou trop grande' });
      if (/<script/i.test(html)) return send(res, 400, { error: 'Une vitrine du modèle ne contient pas de script' });
      if (fnv(html) !== htmlHash) return send(res, 400, { error: 'Empreinte de la page incorrecte' });
      const v = store.put(owner, m[1], { title: String(title || '').slice(0, 120), html, htmlHash });
      return send(res, 200, { id: v.id, savedAt: v.savedAt });
    }
    if (req.method === 'GET' && (m = url.pathname.match(/^\/vitrines\/(srv-[0-9a-f]{8})$/))) {
      const v = store.get(owner, m[1]);
      return v ? send(res, 200, v) : send(res, 404, { error: 'Vitrine introuvable pour ce compte' }); // 404 : ne révèle pas qu'elle existe ailleurs
    }
    if (req.method === 'GET' && url.pathname === '/vitrines') return send(res, 200, store.list(owner));
    return send(res, 404, { error: 'Route inconnue' });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ server, store, dir, url: `http://127.0.0.1:${server.address().port}` })));
}

if (process.argv[1] && import.meta.url === new URL('file://' + process.argv[1]).href) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  startServer({ origin: arg('--origin'), port: Number(arg('--port') || 0), dir: arg('--dir') }).then(({ url, dir }) => {
    console.log(`Serveur éphémère LOCAL de vitrines : ${url}\nDonnées : ${dir}\nComptes de test @agora.test uniquement. Ctrl-C pour arrêter.`);
  });
}
