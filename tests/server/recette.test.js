// Serveur de recette LOCAL : connexion réelle par code (vérifiée côté serveur), villes et vitrines privées.
// Aucun code ni jeton n'est imprimé : les assertions les lisent dans la boîte locale (dossier temporaire).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../../server/recette/server.mjs';
import '../../public/ville/vitrine-modele.js';

const M = globalThis.AgoraVitrineModele;
const ORIGIN = 'http://127.0.0.1:8765';
const site = M.build({ id: 1, name: 'Boutique de recette', brief: 'Projet inventé pour la recette.' }, { parcels: [] });

async function req(base, method, path, { token, body, origin = ORIGIN } = {}) {
  const r = await fetch(base + path, { method, headers: { origin, 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: r.status === 204 ? null : await r.json() };
}
const inbox = (dir, role) => readFileSync(join(dir, 'boite', role + '.code'), 'utf8');
async function signIn(s, role) {
  const acc = s.accounts.find((a) => a.role === role);
  assert.equal((await req(s.url, 'POST', '/auth/code', { body: { email: acc.email } })).status, 202);
  const r = await req(s.url, 'POST', '/auth/verify', { body: { email: acc.email, code: inbox(s.dir, role) } });
  assert.equal(r.status, 200);
  return { token: r.json.token, user: r.json.user, acc };
}
const fresh = (opts = {}) => startServer({ origin: ORIGIN, ...opts });

test('deux comptes distincts, générés hors du dépôt ; refus d’un dossier dans le dépôt', async () => {
  const s = await fresh();
  try {
    assert.equal(s.accounts.length, 2);
    assert.notEqual(s.accounts[0].id, s.accounts[1].id);
    assert.ok(s.accounts.every((a) => /^recette-(proprietaire|second)-[0-9a-f]{8}@agora\.test$/.test(a.email)));
    assert.ok(!s.dir.startsWith(process.cwd()));
    assert.throws(() => startServer({ origin: ORIGIN, dir: join(process.cwd(), 'tmp-recette') }), /hors du dépôt/);
    assert.throws(() => startServer({ origin: 'https://agora-world-live.vercel.app' }), /origine locale/);
  } finally { s.server.close(); }
});

test('plus d’adresse seule : ni /sessions, ni jeton sans code', async () => {
  const s = await fresh();
  try {
    const email = s.accounts[0].email;
    assert.equal((await req(s.url, 'POST', '/sessions', { body: { email } })).status, 401);
    assert.equal((await req(s.url, 'POST', '/auth/verify', { body: { email, code: '000000' } })).status, 401, 'sans code demandé');
    assert.equal((await req(s.url, 'GET', '/cities/me')).status, 401);
  } finally { s.server.close(); }
});

test('code : aléatoire, empreinte seule, boîte 0600, usage unique, adresse inconnue = même réponse sans code', async () => {
  const s = await fresh();
  try {
    const { acc } = await signIn(s, 'proprietaire');
    const st = statSync(join(s.dir, 'boite', 'proprietaire.code'));
    assert.equal(st.mode & 0o777, 0o600);
    const reused = await req(s.url, 'POST', '/auth/verify', { body: { email: acc.email, code: inbox(s.dir, 'proprietaire') } });
    assert.equal(reused.status, 401, 'un code ne sert qu’une fois');
    const unk = await req(s.url, 'POST', '/auth/code', { body: { email: 'inconnu@agora.test' } });
    assert.deepEqual([unk.status, unk.json], [202, { envoye: true }]);
  } finally { s.server.close(); }
});

test('code : 5 essais au plus, puis expiré ; expiration à 10 min', async () => {
  let t = Date.now();
  const s = await fresh({ now: () => t });
  try {
    const email = s.accounts[0].email;
    await req(s.url, 'POST', '/auth/code', { body: { email } });
    const good = inbox(s.dir, 'proprietaire'), wrong = good === '111111' ? '222222' : '111111';
    for (let i = 0; i < 5; i++) assert.equal((await req(s.url, 'POST', '/auth/verify', { body: { email, code: wrong } })).status, 401);
    assert.equal((await req(s.url, 'POST', '/auth/verify', { body: { email, code: good } })).status, 401, 'bloqué après 5 essais');
    await req(s.url, 'POST', '/auth/code', { body: { email } });
    const c2 = inbox(s.dir, 'proprietaire');
    t += 10 * 60 * 1000 + 1;
    assert.equal((await req(s.url, 'POST', '/auth/verify', { body: { email, code: c2 } })).status, 401, 'expiré');
  } finally { s.server.close(); }
});

test('session : expire après 12 h, déconnexion révoque le jeton', async () => {
  let t = Date.now();
  const s = await fresh({ now: () => t });
  try {
    const a = await signIn(s, 'proprietaire');
    assert.equal((await req(s.url, 'GET', '/auth/user', { token: a.token })).json.user.id, a.user.id);
    await req(s.url, 'POST', '/auth/signout', { token: a.token });
    assert.equal((await req(s.url, 'GET', '/auth/user', { token: a.token })).status, 401);
    const b = await signIn(s, 'proprietaire');
    t += 12 * 60 * 60 * 1000 + 1;
    assert.equal((await req(s.url, 'GET', '/auth/user', { token: b.token })).status, 401);
  } finally { s.server.close(); }
});

test('villes et vitrines : chacun la sienne, l’autre compte reçoit 404, persistance au redémarrage', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agora-recette-t-'));
  let s = await fresh({ dir });
  const A = await signIn(s, 'proprietaire'), B = await signIn(s, 'second');
  assert.equal((await req(s.url, 'PUT', '/cities/me', { token: A.token, body: { owner: B.user.id, data: { parcels: [] } } })).status, 403);
  assert.equal((await req(s.url, 'PUT', '/cities/me', { token: A.token, body: { owner: A.user.id, data: { name: 'Ville A', parcels: [{ id: 1, name: 'Ma boutique' }, { id: 2, cid: 'a', name: 'Boutique A' }] }, title: 'Ville A' } })).status, 200);
  assert.equal((await req(s.url, 'GET', '/cities/' + A.user.id, { token: B.token })).status, 404);
  assert.equal((await req(s.url, 'GET', '/cities/me', { token: B.token })).status, 404);
  const put = await req(s.url, 'PUT', '/vitrines/by-parcel/2', { token: A.token, body: site }); // parcelle réelle de A
  assert.equal(put.status, 200);
  const other = await req(s.url, 'GET', '/vitrines/' + put.json.id, { token: B.token });
  const none = await req(s.url, 'GET', '/vitrines/srv-00000000', { token: B.token });
  assert.deepEqual([other.status, other.json], [none.status, none.json], 'même réponse qu’une vitrine inexistante');
  assert.equal((await req(s.url, 'PUT', '/vitrines/by-parcel/2', { token: A.token, body: { ...site, html: site.html + '<script>x</script>', htmlHash: M.hash(site.html + '<script>x</script>') } })).status, 400);
  s.server.close();
  s = await fresh({ dir });
  try {
    assert.equal((await req(s.url, 'GET', '/cities/me', { token: A.token })).status, 401, 'sessions en mémoire : nouvelle connexion requise');
    const A2 = await signIn(s, 'proprietaire');
    assert.equal(A2.user.id, A.user.id, 'mêmes comptes après redémarrage');
    assert.equal((await req(s.url, 'GET', '/cities/me', { token: A2.token })).json.title, 'Ville A');
    assert.equal((await req(s.url, 'GET', '/vitrines/' + put.json.id, { token: A2.token })).json.htmlHash, site.htmlHash);
  } finally { s.server.close(); }
});

// ---------- AG-QUOTA-01 : une parcelle offerte par compte (recette) ----------
const PRESET = { id: 1, name: 'Ma boutique', i: 0, j: 0 };
const city = (uid, parcels, extra = {}) => ({ owner: uid, data: { name: 'Ville', parcels, ...extra }, title: 'Ville' });
const real = (id, cid) => ({ id, cid, name: 'Projet ' + id, i: id, j: 0 });

test('quota : « Ma boutique » ne compte pas, première parcelle offerte, seconde refusée (402)', async () => {
  const s = await fresh();
  try {
    const A = await signIn(s, 'proprietaire');
    assert.deepEqual((await req(s.url, 'GET', '/quota', { token: A.token })).json, { offertes: 1, offerteUtilisee: false, droitsPayes: 0, restantes: 1 });
    assert.equal((await req(s.url, 'PUT', '/cities/me', { token: A.token, body: city(A.user.id, [PRESET]) })).status, 200, 'ville de départ seule');
    assert.equal((await req(s.url, 'GET', '/quota', { token: A.token })).json.restantes, 1, 'Ma boutique n’a rien consommé');
    assert.equal((await req(s.url, 'PUT', '/cities/me', { token: A.token, body: city(A.user.id, [PRESET, real(2, 'a')]) })).status, 200);
    assert.deepEqual((await req(s.url, 'GET', '/quota', { token: A.token })).json, { offertes: 1, offerteUtilisee: true, droitsPayes: 0, restantes: 0 });
    const r = await req(s.url, 'PUT', '/cities/me', { token: A.token, body: city(A.user.id, [PRESET, real(2, 'a'), real(3, 'b')]) });
    assert.deepEqual([r.status, r.json.code], [402, 'quota']);
    assert.deepEqual((await req(s.url, 'GET', '/cities/me', { token: A.token })).json.data.parcels.map((p) => p.id), [1, 2], 'ville inchangée');
    // les autres modifications des parcelles connues restent possibles (parcelles existantes préservées)
    assert.equal((await req(s.url, 'PUT', '/cities/me', { token: A.token, body: city(A.user.id, [{ ...PRESET, name: 'Renommée' }, { ...real(2, 'a'), i: 9 }]) })).status, 200);
  } finally { s.server.close(); }
});

test('quota : comptes isolés, droit consommé durable (suppression), crédits du navigateur ignorés, redémarrage', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agora-quota-'));
  let s = await fresh({ dir });
  try {
  const A = await signIn(s, 'proprietaire'), B = await signIn(s, 'second');
  assert.equal((await req(s.url, 'PUT', '/cities/me', { token: A.token, body: city(A.user.id, [PRESET, real(2, 'a')]) })).status, 200);
  assert.equal((await req(s.url, 'PUT', '/cities/me', { token: B.token, body: city(B.user.id, [PRESET, real(2, 'x')]) })).status, 200, 'B a sa propre parcelle offerte');
  assert.equal((await req(s.url, 'PUT', '/cities/me', { token: A.token, body: city(A.user.id, [PRESET]) })).status, 200, 'suppression acceptée');
  assert.equal((await req(s.url, 'PUT', '/cities/me', { token: A.token, body: city(A.user.id, [PRESET, real(3, 'c')]) })).status, 402, 'la suppression ne rend pas le droit');
  // remettre exactement la parcelle supprimée (même id, même empreinte) : acceptée sans consommer, le compte reste à 1
  assert.equal((await req(s.url, 'PUT', '/cities/me', { token: A.token, body: city(A.user.id, [PRESET, real(2, 'a')]) })).status, 200);
  assert.equal((await req(s.url, 'PUT', '/cities/me', { token: A.token, body: city(A.user.id, [PRESET, real(2, 'a'), real(3, 'c')]) })).status, 402, 'mais aucune parcelle de plus');
  const forged = { ...city(A.user.id, [PRESET, real(4, 'd')], { credits: 99 }), credits: 99 };
  assert.equal((await req(s.url, 'PUT', '/cities/me', { token: A.token, body: forged })).status, 402, 'crédits envoyés par le navigateur ignorés');
  assert.equal((await req(s.url, 'GET', '/cities/me', { token: A.token })).json.credits, 0);
  } finally { s.server.close(); }
  s = await fresh({ dir });
  try {
    const A2 = await signIn(s, 'proprietaire');
    assert.equal((await req(s.url, 'GET', '/quota', { token: A2.token })).json.restantes, 0, 'droit consommé conservé après redémarrage');
    assert.equal((await req(s.url, 'PUT', '/cities/me', { token: A2.token, body: city(A2.user.id, [PRESET, real(5, 'e')]) })).status, 402);
  } finally { s.server.close(); }
});

test('quota : confirmations concurrentes → une seule création acceptée', async () => {
  const s = await fresh();
  try {
    const A = await signIn(s, 'proprietaire');
    // deux onglets partis du même état : même id, empreintes différentes, positions différentes
    const tabs = [city(A.user.id, [PRESET, { ...real(2, 'onglet1'), i: 3 }]), city(A.user.id, [PRESET, { ...real(2, 'onglet2'), i: -3 }]),
                  city(A.user.id, [PRESET, real(3, 'onglet3')])];
    const out = await Promise.all(tabs.map((b) => req(s.url, 'PUT', '/cities/me', { token: A.token, body: b })));
    assert.deepEqual(out.map((r) => r.status).sort(), [200, 402, 402]);
    const kept = (await req(s.url, 'GET', '/cities/me', { token: A.token })).json.data.parcels.filter((p) => p.id !== 1);
    assert.equal(kept.length, 1, 'une seule parcelle réelle enregistrée');
    assert.equal((await req(s.url, 'GET', '/quota', { token: A.token })).json.restantes, 0);
  } finally { s.server.close(); }
});

// ---------- AG-STARTER-01 : vitrines réservées aux parcelles réelles du compte ----------
test('vitrine : refusée sur le décor de départ, une parcelle inconnue ou celle d’un autre compte ; acceptée sur sa parcelle réelle', async () => {
  const s = await fresh();
  try {
    const A = await signIn(s, 'proprietaire'), B = await signIn(s, 'second');
    assert.equal((await req(s.url, 'PUT', '/vitrines/by-parcel/2', { token: A.token, body: site })).status, 403, 'aucune ville enregistrée');
    await req(s.url, 'PUT', '/cities/me', { token: A.token, body: city(A.user.id, [PRESET]) });
    const decor = await req(s.url, 'PUT', '/vitrines/by-parcel/1', { token: A.token, body: site });
    assert.deepEqual([decor.status, decor.json.code], [403, 'parcelle'], 'décor de départ');
    assert.equal((await req(s.url, 'PUT', '/vitrines/by-parcel/7', { token: A.token, body: site })).status, 403, 'parcelle inconnue');
    await req(s.url, 'PUT', '/cities/me', { token: A.token, body: city(A.user.id, [PRESET, real(2, 'a')]) });
    assert.equal((await req(s.url, 'PUT', '/vitrines/by-parcel/2', { token: A.token, body: site })).status, 200, 'parcelle réelle de A');
    await req(s.url, 'PUT', '/cities/me', { token: B.token, body: city(B.user.id, [PRESET]) });
    assert.equal((await req(s.url, 'PUT', '/vitrines/by-parcel/2', { token: B.token, body: site })).status, 403, 'B n’a pas de parcelle 2 : celle de A ne compte pas');
    assert.equal(Object.keys(JSON.parse(readFileSync(join(s.dir, 'donnees.json'), 'utf8')).vitrines).length, 1, 'une seule vitrine créée');
  } finally { s.server.close(); }
});

test('vitrine historique d’un décor : jamais supprimée, toujours lisible par son propriétaire', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'agora-hist-'));
  let s = await fresh({ dir });
  const A = await signIn(s, 'proprietaire'); s.server.close();
  // état laissé par une version antérieure : une vitrine enregistrée sur le décor (parcelle 1)
  const file = join(dir, 'donnees.json'), d = { cities: { [A.user.id]: { owner: A.user.id, data: { parcels: [PRESET] }, credits: 0 } }, vitrines: {} };
  d.vitrines['srv-0000abcd'] = { id: 'srv-0000abcd', owner: A.user.id, parcelKey: '1', title: 'Ancienne', html: site.html, htmlHash: site.htmlHash, mode: 'modele' };
  writeFileSync(file, JSON.stringify(d));
  s = await fresh({ dir });
  try {
    const A2 = await signIn(s, 'proprietaire');
    const g = await req(s.url, 'GET', '/vitrines/srv-0000abcd', { token: A2.token });
    assert.deepEqual([g.status, g.json.htmlHash], [200, site.htmlHash], 'toujours lisible');
    assert.equal((await req(s.url, 'PUT', '/vitrines/by-parcel/1', { token: A2.token, body: site })).status, 403, 'mais plus de nouvelle écriture sur le décor');
    assert.equal((await req(s.url, 'GET', '/vitrines/srv-0000abcd', { token: A2.token })).json.title, 'Ancienne', 'intacte');
  } finally { s.server.close(); }
});
