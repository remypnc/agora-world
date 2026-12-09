// Choix de l'environnement : un aperçu Vercel ne peut jamais parler à la production.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

function load() {
  const store = {};
  const ctx = { location: { hostname: 'localhost', search: '' }, URLSearchParams, sessionStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => (store[k] = v), removeItem: (k) => delete store[k] }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, CustomEvent: class {}, dispatchEvent() {} };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL('../../public/ville/env.js', import.meta.url), 'utf8'), ctx);
  return ctx.AgoraEnv.decide;
}
const decide = load();

test('production : comportement inchangé', () => {
  assert.equal(decide('agora-world-live.vercel.app', '', null).test, false);
  assert.equal(decide('agora-world-live.vercel.app', '?env=test', null).test, true);
});
test('aperçu Vercel : test imposé, ?env=prod sans effet', () => {
  for (const h of ['agora-world-live-git-claude-apercu-remypncs-projects.vercel.app', 'agora-world-abc123-remypncs-projects.vercel.app', 'autre-projet.vercel.app']) {
    const d = decide(h, '?env=prod', null);
    assert.equal(d.test, true, h); assert.equal(d.preview, true, h);
  }
});
test('local : test seulement si demandé', () => {
  assert.equal(decide('127.0.0.1', '', null).test, false);
  assert.equal(decide('127.0.0.1', '?env=test', null).test, true);
  assert.equal(decide('127.0.0.1', '', 'test').test, true);
  assert.equal(decide('127.0.0.1', '?env=prod', 'test').test, false);
});
