// node --test tests/  — aucun réseau, aucun secret.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { preparePreview, simulatedAdapters, Ledger, buildBundle, connectionStatus, liveAdapters } from '../../src/preview/index.js';

const catalog = JSON.parse(readFileSync(new URL('../../public/ville/data/studio-roblox.json', import.meta.url)));
const parcel = () => ({ id: 7, name: 'Studio Roblox', brief: 'Brief de travail interne, à ne pas publier', spec: { v: 1, goal: 'Faire jouer', audience: 'Joueurs', cta: 'Jouer sur Roblox', catalog: 'studio-roblox' } });
const ledgerPath = () => join(mkdtempSync(join(tmpdir(), 'agora-ledger-')), 'ledger.json');

test('aperçu simulé : quatre étapes, aucune URL, jamais présenté comme déployé', async () => {
  const ad = simulatedAdapters();
  const r = await preparePreview({ ownerId: 'u1', parcel: parcel(), catalog, ledger: new Ledger(ledgerPath()), adapters: ad });
  assert.equal(r.mode, 'simulé'); assert.equal(r.deployed, false); assert.equal(r.url, null);
  assert.deepEqual(r.steps.map((s) => s.state), ['simulé', 'simulé', 'simulé', 'simulé']);
  assert.equal(ad.log.length, 4);
  assert.equal(ad.log[0].args.private, true);
  assert.equal(ad.log[1].args.protection, 'sso');
});

test('relance sans changement : rien n’est refait (pas de doublon)', async () => {
  const path = ledgerPath();
  await preparePreview({ ownerId: 'u1', parcel: parcel(), catalog, ledger: new Ledger(path), adapters: simulatedAdapters() });
  const ad = simulatedAdapters();
  const r = await preparePreview({ ownerId: 'u1', parcel: parcel(), catalog, ledger: new Ledger(path), adapters: ad });
  assert.equal(ad.log.length, 0);
  assert.ok(r.steps.every((s) => s.state === 'repris'));
});

test('coupure pendant l’envoi : la reprise continue sans recréer dépôt ni projet', async () => {
  const path = ledgerPath();
  const broken = simulatedAdapters();
  broken.github.pushFiles = () => Promise.reject(new Error('coupure réseau'));
  await assert.rejects(preparePreview({ ownerId: 'u1', parcel: parcel(), catalog, ledger: new Ledger(path), adapters: broken }), /coupure/);
  const ad = simulatedAdapters();
  await preparePreview({ ownerId: 'u1', parcel: parcel(), catalog, ledger: new Ledger(path), adapters: ad });
  assert.deepEqual(ad.log.map((c) => c.name), ['github.pushFiles', 'vercel.deployPreview']);
});

test('brief modifié : nouvel envoi et nouvel aperçu, même dépôt et même projet', async () => {
  const path = ledgerPath();
  await preparePreview({ ownerId: 'u1', parcel: parcel(), catalog, ledger: new Ledger(path), adapters: simulatedAdapters() });
  const p = parcel(); p.spec.goal = 'Autre objectif';
  const ad = simulatedAdapters();
  await preparePreview({ ownerId: 'u1', parcel: p, catalog, ledger: new Ledger(path), adapters: ad });
  assert.deepEqual(ad.log.map((c) => c.name), ['github.pushFiles', 'vercel.deployPreview']);
});

test('deux propriétaires : registres séparés par identité', async () => {
  const path = ledgerPath();
  await preparePreview({ ownerId: 'u1', parcel: parcel(), catalog, ledger: new Ledger(path), adapters: simulatedAdapters() });
  const ad = simulatedAdapters();
  await preparePreview({ ownerId: 'u2', parcel: parcel(), catalog, ledger: new Ledger(path), adapters: ad });
  assert.equal(ad.log.length, 4);
});

test('contenu publié : brief de travail et secrets exclus', () => {
  const files = buildBundle(parcel(), catalog);
  const all = Object.values(files).join('\n');
  assert.ok(!all.includes('Brief de travail interne'));
  const p = parcel(); p.spec.goal = 'sk_live_abcdef';
  assert.throws(() => buildBundle(p, catalog), /secret/);
});

test('ville sans identité ou sans brief : refus', async () => {
  await assert.rejects(preparePreview({ ownerId: '', parcel: parcel(), catalog, ledger: new Ledger(ledgerPath()), adapters: simulatedAdapters() }), /identité/);
  await assert.rejects(preparePreview({ ownerId: 'u1', parcel: { id: 1, name: 'x' }, catalog, ledger: new Ledger(ledgerPath()), adapters: simulatedAdapters() }), /brief/);
});

test('connexions : non connecté par défaut, adaptateurs réels refusés', () => {
  const s = connectionStatus({});
  assert.equal(s.github, 'non connecté'); assert.equal(s.vercel, 'non connecté'); assert.equal(s.missing.length, 2);
  assert.throws(() => liveAdapters(), /désactivés/);
});
