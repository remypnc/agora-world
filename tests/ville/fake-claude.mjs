#!/usr/bin/env node
// FAUX binaire « claude » pour tester la plomberie de scripts/scripteur.mjs. Ce n'est PAS une IA :
// sa sortie le dit en toutes lettres, pour qu'elle ne puisse jamais passer pour un vrai rendu.
let input = '';
process.stdin.on('data', (d) => (input += d));
process.stdin.on('end', () => {
  if (process.argv.includes('--fail')) { process.stderr.write('échec simulé'); process.exit(1); }
  const ok = /Boutique : « .+ »/.test(input) && /Demande : /.test(input);
  const text = ['## Accroche', 'SORTIE DE TEST — faux binaire claude, pas une IA.', '', '## Script', '1. 0–3 s · plan de test', '', '## Texte à l’écran', 'Test', '', '## Variante', 'Test', '', '## À vérifier', 'Ce rendu est une sortie de test.'].join('\n');
  process.stdout.write(JSON.stringify({ type: 'result', is_error: !ok, result: ok ? text : 'prompt incomplet' }));
});
