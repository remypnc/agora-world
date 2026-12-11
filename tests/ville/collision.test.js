// Garde-fou statique : deux fonctions du même nom dans app.js s'écrasent en silence (c'est ce qui a mélangé
// « construire une parcelle » et « construire le site »). Idem pour deux branches du même data-act.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../../public/ville/app.js', import.meta.url), 'utf8');
const dups = (re) => { const seen = {}, d = []; for (const m of src.matchAll(re)) { if (seen[m[1]]) d.push(m[1]); seen[m[1]] = 1; } return [...new Set(d)]; };

test('app.js : aucun nom de fonction déclaré deux fois', () => {
  assert.deepEqual(dups(/function ([A-Za-z_$][\w$]*)\s*\(/g), []);
});
test('app.js : aucune action data-act traitée deux fois', () => {
  assert.deepEqual(dups(/act === '([\w-]+)'/g), []);
});
test('construire une parcelle et construire le site ont des actions distinctes', () => {
  assert.match(src, /data-act="buildSite"/);
  assert.doesNotMatch(src, /Construire le site'\)[^\n]*data-act="build"/);
  assert.match(src, /act === 'buildSiteGo'\) buildSite\(\)/, 'l’appel à l’IA ne part qu’après confirmation');
});
