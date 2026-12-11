// Modèle de vitrine sans IA : déterministe, n'invente rien, s'échappe proprement, stockage par compte.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../public/ville/vitrine-modele.js';
const M = globalThis.AgoraVitrineModele;
const city = { parcels: [{ id: 1, name: 'Ma boutique' }, { id: 2, name: 'Atelier Minute', brief: 'Location d’outils entre voisins.', links: [1], spec: { goal: 'Faire emprunter', audience: 'Voisins', cta: 'Emprunter' } }] };
const mem = () => { const d = {}; return { getItem: (k) => d[k] ?? null, setItem: (k, v) => { d[k] = v; } }; };

test('mêmes entrées → même page', () => {
  const a = M.build(city.parcels[1], city), b = M.build(structuredClone(city.parcels[1]), structuredClone(city));
  assert.equal(a.html, b.html); assert.equal(a.htmlHash, b.htmlHash);
  assert.notEqual(M.build({ ...city.parcels[1], brief: 'Autre brief.' }, city).htmlHash, a.htmlHash);
});
test('n’invente rien : pas de lien sans URL fournie, mention « sans IA », aucun script', () => {
  const { html } = M.build(city.parcels[1], city);
  assert.doesNotMatch(html, /<script|<a class="cta"|€|\$\d|avis/i);
  assert.match(html, /cta-text">Emprunter/); assert.match(html, /sans IA/); assert.match(html, /Ma boutique/);
  assert.match(M.build({ ...city.parcels[1], url: 'https://exemple.org' }, city).html, /<a class="cta" href="https:\/\/exemple\.org"/);
});
test('texte échappé', () => {
  assert.doesNotMatch(M.build({ id: 3, name: '<img src=x onerror=alert(1)>', brief: '"><script>x</script>' }, city).html, /<img src=x|<script>x/);
});
test('stockage : par compte, identifiant stable par parcelle', () => {
  const s = mem(), site = M.build(city.parcels[1], city);
  const r1 = M.save(s, 'agora-test:', 'u1', 2, site, 't1'), r2 = M.save(s, 'agora-test:', 'u1', 2, site, 't2');
  assert.equal(r1.id, r2.id);
  assert.equal(M.load(s, 'agora-test:', 'u1', r1.id).builtAt, 't2');
  assert.equal(M.load(s, 'agora-test:', 'u2', r1.id), null);
  assert.equal(M.load(s, 'agora-test:', 'u1', '../../x'), null);
  assert.throws(() => M.save(s, 'agora-test:', '', 2, site), /Connectez-vous/);
});
