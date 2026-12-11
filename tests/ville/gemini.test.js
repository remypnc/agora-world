// Essai Gemini unique : garde-fous testés avec un faux fetch. Aucun appel réseau, aucune clé réelle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import '../../public/ville/scripteur.js';
import { runOnce, buildRequest, explain, LOCK, MAX_TOKENS } from '../../scripts/essai-gemini-unique.mjs';

const SC = globalThis.AgoraScripteur;
const card = JSON.parse(readFileSync(new URL('../../public/ville/wonqs/scripteur.json', import.meta.url)));
const brief = JSON.parse(readFileSync(new URL('./fixtures/okeysho-brief.json', import.meta.url)));
const job = SC.createJob({ owner: 'u', parcelId: 2, shop: brief.shop, brief: brief.brief, request: brief.request, now: 1 });
const order = SC.exportJob(job, card);
const KEY = 'cle-factice-de-test';
const full = ['Accroche', 'Script', 'Texte à l’écran', 'Variante', 'À vérifier'].map((s) => '## ' + s + '\nx').join('\n\n');
const fake = (status, body, calls) => async (url, init) => { calls.push({ url, init }); return { ok: status < 400, status, json: async () => body }; };
const dir = () => mkdtempSync(join(tmpdir(), 'gemini-'));

test('requête : modèle explicite, sortie plafonnée, brief Okeysho, clé seulement dans l’en-tête', async () => {
  const calls = [], cwd = dir();
  const r = await runOnce({ order, card, key: KEY, model: 'modele-test', cwd, fetchImpl: fake(200, { candidates: [{ content: { parts: [{ text: full }] } }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 20 } }, calls) });
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /models\/modele-test:generateContent$/);
  assert.equal(calls[0].init.headers['x-goog-api-key'], KEY);
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.generationConfig.maxOutputTokens, MAX_TOKENS);
  assert.match(body.contents[0].parts[0].text, /Atelier Reels/);
  assert.doesNotMatch(calls[0].init.body + JSON.stringify(r), new RegExp(KEY));
  assert.equal(r.source, 'api-google-essai');
  const j = SC.createJob({ owner: 'u', parcelId: 2, shop: brief.shop, brief: brief.brief, request: brief.request, now: 1 });
  SC.importResult(j, card, r, 'u');
  assert.equal(j.output.channel, 'automatisé'); assert.equal(j.output.sectionsOk, true);
});
test('un seul appel : verrou écrit avant l’appel, second essai refusé même après un échec', async () => {
  const calls = [], cwd = dir();
  await assert.rejects(runOnce({ order, card, key: KEY, model: 'm', cwd, fetchImpl: fake(403, { error: { status: 'PERMISSION_DENIED', message: 'Generative Language API has not been used in project 1 before or it is disabled' } }, calls) }), /403 PERMISSION_DENIED[\s\S]*n’est pas activée[\s\S]*Aucun rendu écrit/);
  assert.ok(existsSync(join(cwd, LOCK)));
  await assert.rejects(runOnce({ order, card, key: KEY, model: 'm', cwd, fetchImpl: fake(200, {}, calls) }), /déjà consommé/);
  assert.equal(calls.length, 1);
});
test('sans clé ou sans modèle : rien n’est envoyé, aucun verrou', async () => {
  const calls = [], cwd = dir();
  await assert.rejects(runOnce({ order, card, key: '', model: 'm', cwd, fetchImpl: fake(200, {}, calls) }), /GEMINI_API_KEY/);
  await assert.rejects(runOnce({ order, card, key: KEY, model: '', cwd, fetchImpl: fake(200, {}, calls) }), /GEMINI_MODEL/);
  assert.equal(calls.length, 0); assert.ok(!existsSync(join(cwd, LOCK)));
});
test('réponse vide : aucun rendu', async () => {
  await assert.rejects(runOnce({ order, card, key: KEY, model: 'm', cwd: dir(), fetchImpl: fake(200, { candidates: [] }, []) }), /vide/);
});
test('pistes de refus : localisation, API non activée, clé restreinte, quota', () => {
  assert.match(explain(400, 'FAILED_PRECONDITION', 'User location is not supported for the API use.'), /pays/);
  assert.match(explain(403, 'PERMISSION_DENIED', 'SERVICE_DISABLED'), /pas activée/);
  assert.match(explain(403, 'PERMISSION_DENIED', 'Requests from referer <empty> are blocked.'), /clé limitée/);
  assert.match(explain(429, 'RESOURCE_EXHAUSTED', ''), /Quota/);
});
test('aperçu de la requête : identique au format d’agora-build (Gemini v1beta generateContent)', () => {
  const r = buildRequest(order, card, 'm');
  assert.match(r.url, /^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/m:generateContent$/);
  assert.ok(r.body.systemInstruction.parts[0].text.length > 0);
});
