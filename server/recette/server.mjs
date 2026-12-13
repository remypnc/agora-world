// AGORA · serveur de RECETTE LOCAL (127.0.0.1 seulement) : vraie connexion par code, villes et vitrines privées.
//
// Pourquoi ce serveur : aucune pile Supabase Auth locale n'est disponible ici (pas de démon Docker, pas de CLI
// Supabase, installations bloquées), et aucun projet Supabase dédié à AGORA n'existe. Ce serveur n'utilise aucun
// service en ligne et n'envoie aucun e-mail.
//
// Connexion (pas de raccourci « adresse seule ») :
//   POST /auth/code   {email}        → 202 dans tous les cas (aucune énumération). Pour un compte de recette inscrit,
//                                      un code à 6 chiffres (crypto.randomInt) est déposé dans la boîte locale
//                                      <dir>/boite/<compte>.code (fichier 0600). Seule son empreinte SHA-256 est gardée.
//   POST /auth/verify {email, code}  → jeton aléatoire (32 octets) si le code est bon, non expiré (10 min), non utilisé ;
//                                      5 essais au plus ; comparaison à temps constant (crypto.timingSafeEqual).
//   GET  /auth/user · POST /auth/signout  (jeton Bearer ; empreinte seule côté serveur ; expire après 12 h)
// Données (propriétaire seulement) : GET/PUT /cities/me · GET /cities/:owner (404 si ce n'est pas le vôtre)
//                                    PUT /vitrines/by-parcel/:id · GET /vitrines/:id (404 pour un autre compte)
//
// Comptes : créés au premier démarrage dans <dir>/comptes.json (adresses aléatoires @agora.test), hors du dépôt.
// Rien n'est journalisé : ni adresse, ni code, ni jeton.
//
//   node server/recette/server.mjs --origin http://127.0.0.1:8765 [--port 8790] [--dir /tmp/agora-recette]
import { createServer } from 'node:http';
import { randomBytes, randomInt, createHash, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, mkdtempSync, chmodSync } from 'node:fs';
import { join, resolve, relative, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const CODE_TTL = 10 * 60 * 1000, SESSION_TTL = 12 * 60 * 60 * 1000, MAX_TRIES = 5;
const MAX_HTML = 200_000, MAX_CITY = 1_000_000;
// Quota de parcelles (recette) : UNE parcelle offerte par compte. « Ma boutique », l'emplacement de départ (id 1),
// ne compte jamais. Le droit offert est consommé durablement à la première parcelle réelle acceptée (supprimer la
// parcelle ne le rend pas). Au-delà : un droit payé par parcelle, lu côté serveur seulement (jamais envoyé par le
// navigateur ; aucun paiement en recette, donc 0).
const FREE_PARCELS = 1, PRESET_ID = 1;
const REPO = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const sha = (s) => createHash('sha256').update(String(s)).digest();
const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return ('0000000' + h.toString(16)).slice(-8); };
const same = (a, b) => a.length === b.length && timingSafeEqual(a, b);

function insideRepo(dir) { const r = relative(REPO, resolve(dir)); return r === '' || (!r.startsWith('..') && !isAbsolute(r)); }
function writeJson(file, data, mode) { const tmp = file + '.tmp'; writeFileSync(tmp, JSON.stringify(data), { mode: mode || 0o600 }); renameSync(tmp, file); }

export function ensureAccounts(dir, roles = ['proprietaire', 'second']) {
  const file = join(dir, 'comptes.json');
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'));
  const accounts = roles.map((role) => {
    const tag = randomBytes(4).toString('hex');
    return { role, email: `recette-${role}-${tag}@agora.test`, id: 'usr-' + randomBytes(8).toString('hex') };
  });
  writeJson(file, accounts);
  return accounts;
}

export function startServer({ port = 0, origin, dir = mkdtempSync(join(tmpdir(), 'agora-recette-')), roles, now = () => Date.now() } = {}) {
  if (!origin || !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin)) throw new Error('--origin doit être une origine locale http://127.0.0.1:PORT');
  if (insideRepo(dir)) throw new Error('--dir doit être hors du dépôt (aucune donnée de recette dans Git)');
  mkdirSync(join(dir, 'boite'), { recursive: true, mode: 0o700 });
  const accounts = ensureAccounts(dir, roles);
  const byEmail = new Map(accounts.map((a) => [a.email, a]));
  const dataFile = join(dir, 'donnees.json');
  const data = existsSync(dataFile) ? JSON.parse(readFileSync(dataFile, 'utf8')) : { cities: {}, vitrines: {} };
  data.quota = data.quota || {}; // compte → { freeUsed, paidUsed, known: { idParcelle: empreinte de création } }
  const quotaOf = (uid) => (data.quota[uid] = data.quota[uid] || { freeUsed: false, paidUsed: 0, known: {} });
  const quotaView = (uid) => {
    const q = quotaOf(uid), credits = (data.cities[uid] && data.cities[uid].credits) || 0, paid = Math.max(0, credits - q.paidUsed);
    return { offertes: FREE_PARCELS, offerteUtilisee: q.freeUsed, droitsPayes: paid, restantes: (q.freeUsed ? 0 : FREE_PARCELS) + paid };
  };
  const persist = () => writeJson(dataFile, data);
  const codes = new Map();    // email → { hash, exp, tries }
  const sessions = new Map(); // hex(sha(jeton)) → { id, email, exp }

  const send = (res, status, body) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, PUT, POST, OPTIONS', 'cache-control': 'no-store', vary: 'origin' });
    res.end(body === undefined ? '' : JSON.stringify(body));
  };
  const who = (req) => {
    const t = String(req.headers.authorization || '').replace(/^Bearer /, '');
    if (!/^[0-9a-f]{64}$/.test(t)) return null;
    const k = sha(t).toString('hex'), s = sessions.get(k);
    if (!s) return null;
    if (s.exp < now()) { sessions.delete(k); return null; }
    return s;
  };

  const server = createServer(async (req, res) => {
    if (req.headers.origin && req.headers.origin !== origin) return send(res, 403, { error: 'Origine refusée' });
    if (req.method === 'OPTIONS') return send(res, 204);
    let body = {};
    if (req.method === 'POST' || req.method === 'PUT') {
      let raw = ''; for await (const c of req) { raw += c; if (raw.length > MAX_CITY + 10_000) return send(res, 413, { error: 'Trop grand' }); }
      try { body = raw ? JSON.parse(raw) : {}; } catch { return send(res, 400, { error: 'JSON invalide' }); }
    }
    const url = new URL(req.url, 'http://local'), path = url.pathname;
    let m;

    if (req.method === 'POST' && path === '/auth/code') {
      const email = String(body.email || '').trim().toLowerCase(), acc = byEmail.get(email);
      if (acc) {
        const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
        codes.set(email, { hash: sha(email + ':' + code), exp: now() + CODE_TTL, tries: 0 });
        writeFileSync(join(dir, 'boite', acc.role + '.code'), code, { mode: 0o600 });
      }
      return send(res, 202, { envoye: true }); // même réponse pour une adresse inconnue
    }
    if (req.method === 'POST' && path === '/auth/verify') {
      const email = String(body.email || '').trim().toLowerCase(), code = String(body.code || '').trim();
      const rec = codes.get(email), acc = byEmail.get(email);
      const bad = () => send(res, 401, { error: 'Code incorrect ou expiré.' });
      if (!rec || !acc || !/^\d{6}$/.test(code)) return bad();
      if (rec.exp < now() || rec.tries >= MAX_TRIES) { codes.delete(email); return bad(); }
      rec.tries++;
      if (!same(sha(email + ':' + code), rec.hash)) return bad();
      codes.delete(email); // usage unique
      const token = randomBytes(32).toString('hex');
      sessions.set(sha(token).toString('hex'), { id: acc.id, email: acc.email, exp: now() + SESSION_TTL });
      return send(res, 200, { token, user: { id: acc.id, email: acc.email }, expiresIn: SESSION_TTL / 1000 });
    }

    const u = who(req);
    if (!u) return send(res, 401, { error: 'Session requise' });
    if (req.method === 'GET' && path === '/auth/user') return send(res, 200, { user: { id: u.id, email: u.email } });
    if (req.method === 'POST' && path === '/auth/signout') { sessions.delete(sha(String(req.headers.authorization).replace(/^Bearer /, '')).toString('hex')); return send(res, 200, {}); }

    if (req.method === 'GET' && (m = path.match(/^\/cities\/([\w-]{1,40})$/))) {
      const owner = m[1] === 'me' ? u.id : m[1];
      const row = owner === u.id ? data.cities[u.id] : null; // villes privées : seulement la sienne
      return row ? send(res, 200, row) : send(res, 404, { error: 'Aucune ville' });
    }
    if (req.method === 'GET' && path === '/quota') return send(res, 200, quotaView(u.id));
    if (req.method === 'PUT' && path === '/cities/me') {
      if (body.owner !== u.id) return send(res, 403, { error: 'Écriture refusée (pas votre ville)' });
      if (!body.data || typeof body.data !== 'object' || JSON.stringify(body.data).length > MAX_CITY) return send(res, 400, { error: 'Ville invalide' });
      const parcels = Array.isArray(body.data.parcels) ? body.data.parcels : null;
      if (!parcels || parcels.some((p) => !p || !Number.isInteger(p.id)) || new Set(parcels.map((p) => p.id)).size !== parcels.length) return send(res, 400, { error: 'Parcelles invalides' });
      // Contrôle et consommation du quota dans la même étape synchrone : deux confirmations simultanées ne peuvent
      // pas toutes deux utiliser le droit offert. Une parcelle déjà connue (même id, même empreinte) n'est pas recomptée,
      // ce qui préserve les parcelles existantes ; une parcelle supprimée garde son droit consommé.
      const q = quotaOf(u.id), fresh = parcels.filter((p) => p.id !== PRESET_ID && q.known[p.id] !== (p.cid || ''));
      if (fresh.length > quotaView(u.id).restantes) {
        return send(res, 402, { code: 'quota', error: 'Une seule parcelle offerte par compte : elle est déjà utilisée. Une parcelle de plus demande un droit payé.' });
      }
      fresh.forEach((p) => { if (!q.freeUsed) q.freeUsed = true; else q.paidUsed++; q.known[p.id] = p.cid || ''; });
      const prev = data.cities[u.id] || { credits: 0 };
      data.cities[u.id] = { owner: u.id, data: body.data, title: String(body.title || '').slice(0, 120), visibility: 'private', public: false, credits: prev.credits || 0, updated_at: new Date(now()).toISOString() };
      persist(); return send(res, 200, {});
    }
    if (req.method === 'PUT' && (m = path.match(/^\/vitrines\/by-parcel\/([\w-]{1,40})$/))) {
      const { title, html, htmlHash } = body;
      if (typeof html !== 'string' || !html || html.length > MAX_HTML) return send(res, 400, { error: 'Page manquante ou trop grande' });
      if (/<script/i.test(html)) return send(res, 400, { error: 'Une vitrine du modèle ne contient pas de script' });
      if (fnv(html) !== htmlHash) return send(res, 400, { error: 'Empreinte de la page incorrecte' });
      // Une vitrine se construit seulement sur une parcelle RÉELLE de ce compte, présente dans sa ville enregistrée :
      // jamais sur le décor de départ (id 1) ni sur une parcelle inconnue. Les vitrines déjà enregistrées restent lisibles.
      const pid = Number(m[1]), owned = data.cities[u.id] && Array.isArray(data.cities[u.id].data.parcels) ? data.cities[u.id].data.parcels : [];
      if (!Number.isInteger(pid) || pid === PRESET_ID || !owned.some((p) => p.id === pid)) {
        return send(res, 403, { code: 'parcelle', error: 'Une vitrine se construit seulement sur une de vos parcelles réelles.' });
      }
      const id = 'srv-' + fnv(u.id + ':' + m[1]);
      data.vitrines[id] = { id, owner: u.id, parcelKey: m[1], title: String(title || '').slice(0, 120), html, htmlHash, mode: 'modele', savedAt: new Date(now()).toISOString() };
      persist(); return send(res, 200, { id, savedAt: data.vitrines[id].savedAt });
    }
    if (req.method === 'GET' && (m = path.match(/^\/vitrines\/(srv-[0-9a-f]{8})$/))) {
      const v = data.vitrines[m[1]];
      return v && v.owner === u.id ? send(res, 200, v) : send(res, 404, { error: 'Vitrine introuvable pour ce compte' });
    }
    return send(res, 404, { error: 'Route inconnue' });
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok({ server, dir, accounts, url: `http://127.0.0.1:${server.address().port}` })));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  startServer({ origin: arg('--origin'), port: Number(arg('--port') || 0), dir: arg('--dir') }).then(({ url, dir }) => {
    // aucune adresse, aucun code, aucun jeton dans la sortie
    console.log(`Serveur de recette LOCAL : ${url}\nDonnées hors dépôt : ${dir} (comptes.json, boite/)\nCtrl-C pour arrêter.`);
  }, (e) => { console.error(e.message); process.exit(1); });
}
