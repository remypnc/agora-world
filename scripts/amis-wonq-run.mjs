#!/usr/bin/env node
// Parcours Amis de bout en bout, en préproduction locale (aucune base Agora, aucun déploiement).
// Une personne partage la fiche Scripteur, l'ami la lit, l'importe comme son propre Wonq,
// puis lance une tâche sur une parcelle de test avec SON fournisseur.
//
//   node scripts/amis-wonq-run.mjs --sans-fournisseur   # doit refuser, rien n'est envoyé
//   node scripts/amis-wonq-run.mjs --simule             # fournisseur simulé, résultat conservé
//   AGORA_AMI_ANTHROPIC_KEY=... node scripts/amis-wonq-run.mjs --reel --je-paie
//        # appel réel avec la clé dédiée et plafonnée de l'ami (variable distincte de
//        # ANTHROPIC_API_KEY pour ne pas basculer son Claude Code en facturation API).
//
// Le résultat est conservé dans .agora-preprod/<ami>/ (ignoré par git).
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCard, importCard, runTask } from '../public/ville/amis/wonq-card.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const FRIEND = 'u-lina'; // fictif
const OUT = join(ROOT, '.agora-preprod', FRIEND);

export function mockProvider(ownerId) {
  return {
    ownerId, authorized: true, kind: 'simulé', calls: 0,
    async complete({ system, user }) {
      this.calls++; this.lastSystem = system; this.lastUser = user;
      return '## Accroche\nUn carnet qui se ferme tout seul, texte : « Tes idées méritent mieux qu’une note perdue. »\n\n## Script\n1. 0–3 s · carnet qui claque · son sec\n2. 3–12 s · pages qui défilent, croquis de bâtiments en argile · voix : « Chaque idée devient une parcelle. »\n3. 12–20 s · ville vue de haut · texte « Ta ville de projets »\n\n## Texte à l’écran\nTes idées méritent mieux / Une idée = une parcelle / Ta ville de projets\n\n## Variante\nOuvrir sur un écran couvert de post-it qui tombent un par un.\n\n## À vérifier\nRien de chiffré n’est affiché ; vérifier le nom définitif du produit.';
    },
  };
}

export function anthropicProvider(ownerId, key, model = process.env.AGORA_MODEL || 'claude-haiku-4-5') {
  return {
    ownerId, authorized: true, kind: 'anthropic:' + model,
    async complete({ system, user, maxTokens }) {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model, max_tokens: Math.min(maxTokens, 1200), system, messages: [{ role: 'user', content: user }] }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error('Anthropic ' + r.status + ' : ' + (j.error && j.error.message || 'erreur'));
      return (j.content || []).map((c) => c.text || '').join('');
    },
  };
}

export async function parcours({ provider, now = Date.now() }) {
  const card = JSON.parse(await readFile(join(ROOT, 'public/ville/amis/fiches/scripteur.json'), 'utf8'));
  const lu = readCard(card); // 1. l'ami lit
  if (!lu.ok) throw new Error(lu.errors.join(' '));
  const wonq = await importCard(card, { ownerId: FRIEND, id: 'w-scripteur-lina', now }); // 2. il importe
  const parcel = { id: 901, owner: FRIEND, test: true, name: 'Parcelle de test · Carnet', brief: 'Appli fictive de carnet d’idées qui range chaque idée comme une parcelle. Public : créateurs indépendants. Ton direct.' };
  const res = await runTask({ wonq, parcel, request: 'Script d’une vidéo verticale de 20 s pour présenter l’appli.', by: FRIEND, provider, now }); // 3. tâche
  return { lecture: lu.text, wonq: res.wonq, record: res.record };
}

async function main() {
  if (args.has('--sans-fournisseur')) {
    try { await parcours({ provider: null }); console.error('ÉCHEC : la tâche aurait dû être refusée.'); process.exit(1); }
    catch (e) { console.log('Refus attendu [' + e.code + '] : ' + e.message); return; }
  }
  let provider;
  if (args.has('--simule')) provider = mockProvider(FRIEND);
  else if (args.has('--reel')) {
    const key = process.env.AGORA_AMI_ANTHROPIC_KEY;
    if (!key) { console.error('AGORA_AMI_ANTHROPIC_KEY absente : rien n’a été envoyé.'); process.exit(2); }
    if (!args.has('--je-paie')) { console.error('Appel payant : ajoutez --je-paie pour confirmer. Rien n’a été envoyé.'); process.exit(2); }
    provider = anthropicProvider(FRIEND, key);
  } else { console.log('Choisir --sans-fournisseur, --simule ou --reel --je-paie.'); return; }
  const r = await parcours({ provider });
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, 'wonq-scripteur.json'), JSON.stringify(r.wonq, null, 2));
  await writeFile(join(OUT, 'resultat.md'), r.record.output);
  console.log(r.record.output + '\n\nSections conformes : ' + (r.record.sectionsOk ? 'oui' : 'non, manque ' + r.record.missing.join(', ')) + '\nConservé dans ' + OUT);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.message); process.exit(1); });
