// Règles du brief, du contrôle et de la Banque (public/ville/projet.js), sans navigateur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {}; vm.createContext(ctx);
vm.runInContext(readFileSync(new URL('../../public/ville/projet.js', import.meta.url), 'utf8'), ctx);
const PJ = ctx.AgoraProjet;
const catalog = JSON.parse(readFileSync(new URL('../../public/ville/data/studio-roblox.json', import.meta.url)));

test('catalogue : 9 jeux publiés, tous avec un lien Roblox valide ; les autres sans lien', () => {
  const live = catalog.games.filter((g) => g.status === 'publie');
  assert.equal(live.length, 9);
  assert.ok(live.every((g) => PJ.robloxLinkOk(g.url)));
  assert.ok(catalog.games.filter((g) => g.status !== 'publie').every((g) => g.url === null));
});
test('lien Roblox : refuse les adresses douteuses', () => {
  for (const u of ['http://www.roblox.com/games/123456', 'https://roblox.com.evil.io/games/123456', 'https://www.roblox.com/games/abc', 'javascript:alert(1)']) assert.equal(PJ.robloxLinkOk(u), false, u);
});
test('brief : complet seulement avec objectif, public et action', () => {
  assert.equal(PJ.specComplete({ goal: 'a', audience: 'b', cta: '' }), false);
  assert.equal(PJ.specComplete(PJ.templateFor({ name: 'Studio Roblox' })), true);
  assert.equal(PJ.templateFor({ name: 'Boutique' }), null);
});
test('contrôle : catalogue absent = Non connecté, jamais vérifié', () => {
  const c = PJ.controls({ spec: { goal: 'a', audience: 'b', cta: 'c', catalog: 'studio-roblox' } }, null);
  assert.equal(c.find((x) => x.id === 'catalog').state, 'off');
});
test('Banque : aucune source inventée, Robux « Non relevé » tant que la base est vide', () => {
  const b = PJ.bank({ 'studio-roblox': catalog });
  assert.equal(b.find((r) => r.id === 'roblox').state, 'empty');
  assert.ok(b.every((r) => r.amount === null));
  assert.ok(b.filter((r) => r.id !== 'roblox').every((r) => r.state === 'off'));
});
