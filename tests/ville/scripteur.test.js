// Commande au Wonq Scripteur : règles de la commande, de la décision et du script local. Aucun réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import '../../public/ville/scripteur.js';
import { loadOrder, prompt, billingGuard, runClaudeCode, resultFile } from '../../scripts/scripteur.mjs';

const SC = globalThis.AgoraScripteur;
const card = JSON.parse(readFileSync(new URL('../../public/ville/wonqs/scripteur.json', import.meta.url)));
const brief = JSON.parse(readFileSync(new URL('./fixtures/okeysho-brief.json', import.meta.url)));
const FAKE = new URL('./fake-claude.mjs', import.meta.url).pathname;
const job = () => SC.createJob({ owner: 'u-a', parcelId: 4, shop: brief.shop, brief: brief.brief, request: brief.request, now: 1796600000000 });
const full = ['Accroche', 'Script', 'Texte à l’écran', 'Variante', 'À vérifier'].map((s) => '## ' + s + '\nx').join('\n\n');

test('commande : liée à un compte, brief et demande obligatoires', () => {
  assert.throws(() => SC.createJob({ parcelId: 1, shop: 'a', brief: 'b', request: 'c' }), /Connectez-vous/);
  assert.throws(() => SC.createJob({ owner: 'u', parcelId: 1, shop: 'a', brief: '', request: 'c' }), /brief/);
  const j = job();
  assert.equal(j.status, 'bloque'); assert.equal(j.output, null); assert.equal(j.owner, 'u-a');
});
test('commande : un secret ou un e-mail dans le brief bloque tout envoi', () => {
  assert.throws(() => SC.createJob({ owner: 'u', parcelId: 1, shop: 'a', brief: 'écrire à remy@exemple.fr', request: 'c' }), /e-mail/);
  assert.throws(() => SC.createJob({ owner: 'u', parcelId: 1, shop: 'a', brief: 'b', request: 'clé sk-ant-abcdefghijkl' }), /clé Anthropic/);
});
test('prompt : fiche + boutique + brief + demande, rien du compte', () => {
  const p = SC.buildPrompt(card, job());
  assert.match(p.user, /Okeysho · Atelier Reels/); assert.match(p.user, /Reel vertical de 30 s/);
  assert.doesNotMatch(p.system + p.user, /u-a|@/);
  assert.match(p.system, /## \) : Accroche, Script, Texte à l’écran, Variante, À vérifier/);
});
test('rendu : source obligatoire et visible ; une fixture n’est jamais marquée IA', () => {
  assert.throws(() => SC.deliver(job(), card, { text: full, source: 'inconnue' }), /Source/);
  assert.throws(() => SC.deliver(job(), card, { text: '  ', source: 'fixture-test' }), /vide/);
  const j = SC.deliver(job(), card, { text: full, source: 'fixture-test' });
  assert.equal(j.output.ai, false); assert.equal(j.status, 'rendu'); assert.equal(j.output.sectionsOk, true);
  assert.equal(SC.deliver(job(), card, { text: full, source: 'claude-code-local' }).output.ai, true);
});
test('rendu : sections manquantes signalées, secret refusé', () => {
  assert.deepEqual(SC.deliver(job(), card, { text: '## Accroche\nx', source: 'fixture-test' }).output.missing.length, 4);
  assert.throws(() => SC.deliver(job(), card, { text: full + '\nghp_abcdefghijklmnopqrstuvwxyz', source: 'fixture-test' }), /secret/);
});
test('décision : explicite, par le propriétaire seul, définitive', () => {
  const j = SC.deliver(job(), card, { text: full, source: 'fixture-test' });
  assert.throws(() => SC.decide(j, 'accepte', 'u-b'), /propriétaire/);
  assert.throws(() => SC.decide(j, 'peut-être', 'u-a'), /explicitement/);
  SC.decide(j, 'refuse', 'u-a', 'Accroche trop longue', 1796600100000);
  assert.equal(j.status, 'refuse'); assert.equal(j.decision.note, 'Accroche trop longue');
  assert.throws(() => SC.decide(j, 'accepte', 'u-a'), /déjà prise/);
  assert.throws(() => SC.decide(job(), 'accepte', 'u-a'), /Rien à relire/);
});
test('import : un rendu ne s’attache qu’à SA commande et seulement depuis le script local', () => {
  const j = job(), order = SC.exportJob(j);
  const good = resultFile(order, full);
  assert.throws(() => SC.importResult(job(), card, { ...good, briefHash: 'deadbeef' }), /ne correspond pas/);
  assert.throws(() => SC.importResult(job(), card, { ...good, source: 'fixture-test' }), /scripts\/scripteur\.mjs/);
  assert.equal(SC.importResult(j, card, good).output.source, 'claude-code-local');
});
test('script local : commande modifiée après export refusée', () => {
  const dir = mkdtempSync(join(tmpdir(), 'scr-')), f = join(dir, 'commande.json');
  writeFileSync(f, JSON.stringify({ ...SC.exportJob(job()), brief: 'autre brief' }));
  assert.throws(() => loadOrder(f), /modifiée/);
});
test('script local : refuse si une clé API ferait facturer l’API', () => {
  assert.match(billingGuard({ ANTHROPIC_API_KEY: 'x' }), /facturerait/);
  assert.equal(billingGuard({}), null);
});
test('script local : plomberie Claude Code (faux binaire, sortie marquée test) puis import', () => {
  const order = SC.exportJob(job());
  const out = runClaudeCode(prompt(order, card), { bin: FAKE, env: { PATH: process.env.PATH } });
  assert.match(out, /SORTIE DE TEST/);
  const j = job(); SC.importResult(j, card, resultFile(order, out));
  assert.equal(j.status, 'rendu'); assert.equal(j.output.sectionsOk, true);
  assert.throws(() => runClaudeCode('x', { bin: join(tmpdir(), 'absent-' + Date.now()) }), /introuvable/);
  assert.throws(() => runClaudeCode('incomplet', { bin: FAKE, env: { PATH: process.env.PATH } }), /prompt incomplet/);
});

test('passation manuelle : réponse collée depuis Claude, provenance explicite et distincte', () => {
  const j = job();
  const md = full.replace('Texte à l’écran', "Texte à l'écran");
  assert.throws(() => SC.importPasted(j, card, md, 'u-b'), /propriétaire/);
  SC.importPasted(j, card, '```markdown\n' + md + '\n```', 'u-a');
  assert.equal(j.output.source, 'claude-ai-manuel'); assert.equal(j.output.channel, 'manuel'); assert.equal(j.output.declaredBy, 'u-a');
  assert.equal(j.output.sectionsOk, true, 'apostrophe droite acceptée');
  assert.notEqual(SC.SOURCES['claude-ai-manuel'].channel, SC.SOURCES['claude-code-local'].channel);
});
test('passation manuelle : JSON collé lié à SA commande, jamais une fixture', () => {
  const j = job(), exp = SC.exportJob(j, card);
  assert.match(exp.pourClaude, new RegExp(j.id)); assert.equal(exp.reponseAttendue.source, 'claude-ai-manuel');
  assert.throws(() => SC.importPasted(job(), card, JSON.stringify({ ...exp.reponseAttendue, text: full, briefHash: 'x' }), 'u-a'), /ne correspond pas/);
  SC.importPasted(j, card, JSON.stringify({ ...exp.reponseAttendue, source: 'fixture-test', text: full }), 'u-a');
  assert.equal(j.output.source, 'claude-ai-manuel', 'une source « fixture » collée est requalifiée en passation manuelle déclarée');
  assert.throws(() => SC.importPasted(job(), card, '   ', 'u-a'), /Collez/);
});
