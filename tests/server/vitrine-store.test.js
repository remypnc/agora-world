// Contrat de persistance des vitrines sur le serveur éphémère LOCAL (aucun service réel).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from '../../server/vitrine-store/server.mjs';
import '../../public/ville/vitrine-modele.js';

const M = globalThis.AgoraVitrineModele;
const ORIGIN = 'http://127.0.0.1:8765';
const site = M.build({ id: 2, name: 'Atelier Minute', brief: 'Projet inventé. Location d’outils entre voisins.' }, { parcels: [] });
async function req(base, method, path, { token, body, origin = ORIGIN } = {}) {
  const r = await fetch(base + path, { method, headers: { origin, 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: r.status === 204 ? null : await r.json() };
}
const login = async (base, email) => (await req(base, 'POST', '/sessions', { body: { email } })).json.token;

test('comptes de test seulement, origine locale seulement, jeton obligatoire', async () => {
  const { server, url } = await startServer({ origin: ORIGIN });
  try {
    assert.equal((await req(url, 'POST', '/sessions', { body: { email: 'remy@gmail.com' } })).status, 403);
    assert.equal((await req(url, 'POST', '/sessions', { body: { email: 'a@agora.test' }, origin: 'https://exemple.org' })).status, 403);
    assert.equal((await req(url, 'GET', '/vitrines')).status, 401);
    assert.throws(() => startServer({ origin: 'https://agora-world-live.vercel.app' }), /origine locale/);
  } finally { server.close(); }
});
test('propriétaire : même compte = même vitrine, autre compte = 404', async () => {
  const { server, url } = await startServer({ origin: ORIGIN });
  try {
    const a1 = await login(url, 'a@agora.test'), a2 = await login(url, 'a@agora.test'), b = await login(url, 'b@agora.test');
    const put = await req(url, 'PUT', '/vitrines/by-parcel/2', { token: a1, body: site });
    assert.equal(put.status, 200);
    const got = await req(url, 'GET', '/vitrines/' + put.json.id, { token: a2 });
    assert.equal(got.status, 200); assert.equal(got.json.htmlHash, site.htmlHash);
    assert.equal((await req(url, 'GET', '/vitrines/' + put.json.id, { token: b })).status, 404);
    assert.deepEqual((await req(url, 'GET', '/vitrines', { token: b })).json, []);
    // réécrire la même parcelle garde le même identifiant
    assert.equal((await req(url, 'PUT', '/vitrines/by-parcel/2', { token: a2, body: site })).json.id, put.json.id);
  } finally { server.close(); }
});
test('refus : script, empreinte fausse, page vide', async () => {
  const { server, url } = await startServer({ origin: ORIGIN });
  try {
    const t = await login(url, 'a@agora.test');
    assert.equal((await req(url, 'PUT', '/vitrines/by-parcel/1', { token: t, body: { ...site, html: site.html + '<script>x</script>', htmlHash: M.hash(site.html + '<script>x</script>') } })).status, 400);
    assert.equal((await req(url, 'PUT', '/vitrines/by-parcel/1', { token: t, body: { ...site, htmlHash: 'deadbeef' } })).status, 400);
    assert.equal((await req(url, 'PUT', '/vitrines/by-parcel/1', { token: t, body: { title: 'x', html: '', htmlHash: '' } })).status, 400);
  } finally { server.close(); }
});
test('persistance : les vitrines survivent au redémarrage, pas les sessions', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'vitrines-'));
  let s = await startServer({ origin: ORIGIN, dir });
  const t = await login(s.url, 'a@agora.test');
  const id = (await req(s.url, 'PUT', '/vitrines/by-parcel/2', { token: t, body: site })).json.id;
  s.server.close();
  s = await startServer({ origin: ORIGIN, dir });
  try {
    assert.equal((await req(s.url, 'GET', '/vitrines/' + id, { token: t })).status, 401, 'ancienne session perdue');
    const t2 = await login(s.url, 'a@agora.test');
    assert.equal((await req(s.url, 'GET', '/vitrines/' + id, { token: t2 })).json.htmlHash, site.htmlHash);
  } finally { s.server.close(); }
});
