#!/usr/bin/env node
// AGORA · essai réel UNIQUE du Wonq Scripteur avec Gemini (Google Cloud, crédits existants).
//
// Voie isolée : ce script tourne sur la machine de Rémy, hors de l'aperçu (qui impose le mock) et hors de la production.
// Il ne touche ni Supabase, ni Vercel, ni la ville : il lit une commande exportée de la boutique et écrit un fichier
// de rendu à importer à la main. Rien n'est publié.
//
//   node scripts/essai-gemini-unique.mjs commande-cmd-….json --apercu          # montre la requête, n'envoie rien
//   GEMINI_API_KEY=… GEMINI_MODEL=… node scripts/essai-gemini-unique.mjs commande-cmd-….json --un-seul-appel
//
// Garde-fous :
// - un seul appel, jamais deux : un verrou (.agora-essai-gemini.lock) est écrit AVANT l'appel ; s'il existe, refus,
//   même si l'appel précédent a échoué (pas de nouvel essai automatique) ;
// - modèle explicite obligatoire (GEMINI_MODEL), sortie plafonnée (maxOutputTokens 1200) ;
// - la clé n'est jamais affichée ni écrite ; elle part seulement dans l'en-tête x-goog-api-key ;
// - en cas d'erreur, aucun rendu n'est écrit et la réponse Google est résumée telle quelle (statut + message).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import '../public/ville/scripteur.js';
import { loadOrder } from './scripteur.mjs';

const SC = globalThis.AgoraScripteur;
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const LOCK = '.agora-essai-gemini.lock';
export const MAX_TOKENS = 1200;

export function buildRequest(order, card, model) {
  const { system, user } = SC.buildPrompt(card, order);
  return {
    url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    body: { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { maxOutputTokens: MAX_TOKENS } }
  };
}

// Pistes connues pour un refus Google : indications, pas un diagnostic.
export function explain(status, gStatus, message) {
  const m = String(message || '');
  if (/location is not supported/i.test(m)) return 'Google refuse depuis ce pays : l’API Gemini n’est pas ouverte à la localisation de la requête.';
  if (status === 403 && /has not been used|is disabled|SERVICE_DISABLED/i.test(m + gStatus)) return 'L’API « Generative Language » n’est pas activée sur le projet Google Cloud de cette clé.';
  if (status === 403) return 'Accès refusé : clé limitée à d’autres API ou à des sites précis, clé d’un autre projet, ou droits IAM manquants.';
  if (status === 429) return 'Quota atteint ou crédits non rattachés à ce projet (compte de facturation non lié).';
  if (status === 400) return 'Requête refusée : nom de modèle à vérifier (GEMINI_MODEL).';
  return '';
}

export async function runOnce({ order, card, key, model, cwd = process.cwd(), fetchImpl = fetch, now = () => new Date() }) {
  if (!key) throw new Error('GEMINI_API_KEY absent : rien n’a été envoyé.');
  if (!model) throw new Error('GEMINI_MODEL absent : choisissez le modèle explicitement. Rien n’a été envoyé.');
  const lock = join(cwd, LOCK);
  if (existsSync(lock)) throw new Error(`Essai déjà consommé (${LOCK} présent) : aucun second appel.`);
  writeFileSync(lock, JSON.stringify({ jobId: order.jobId, model, at: now().toISOString() }) + '\n'); // avant l'appel
  const req = buildRequest(order, card, model);
  const r = await fetchImpl(req.url, { method: 'POST', headers: { 'x-goog-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify(req.body) });
  let data = null; try { data = await r.json(); } catch { /* corps illisible */ }
  if (!r.ok) {
    const e = data && data.error ? data.error : {};
    const why = explain(r.status, e.status, e.message);
    throw new Error(`Google a répondu ${r.status}${e.status ? ' ' + e.status : ''} : ${String(e.message || 'sans message').slice(0, 300)}${why ? '\n→ ' + why : ''}\nAucun rendu écrit. Le verrou reste : pas de nouvel essai automatique.`);
  }
  const text = ((data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || []).map((p) => p.text || '').join('').trim();
  if (!text) throw new Error('Réponse Google vide : aucun rendu écrit.');
  const usage = data.usageMetadata || {};
  return { format: 'agora.scripteur-rendu', v: 1, jobId: order.jobId, briefHash: order.briefHash, source: 'api-google-essai', provider: `Gemini · ${model}`, at: now().toISOString(), usage: { prompt: usage.promptTokenCount ?? null, output: usage.candidatesTokenCount ?? null }, text };
}

async function main() {
  const args = process.argv.slice(2), file = args.find((a) => !a.startsWith('--'));
  if (!file) { console.log('Usage : node scripts/essai-gemini-unique.mjs <commande.json> --apercu | --un-seul-appel'); process.exit(2); }
  const order = loadOrder(file);
  const card = JSON.parse(readFileSync(join(ROOT, 'public/ville/wonqs/scripteur.json'), 'utf8'));
  const model = process.env.GEMINI_MODEL || '';
  if (args.includes('--apercu')) {
    const req = buildRequest(order, card, model || '<GEMINI_MODEL>');
    console.log('POST ' + req.url + '\nEn-tête x-goog-api-key : <clé, jamais affichée>\n' + JSON.stringify(req.body, null, 2));
    return;
  }
  if (!args.includes('--un-seul-appel')) { console.log('Ajoutez --apercu (rien n’est envoyé) ou --un-seul-appel (un appel réel, une seule fois).'); process.exit(2); }
  const res = await runOnce({ order, card, key: process.env.GEMINI_API_KEY, model });
  const dest = join(dirname(file), basename(file).replace(/^commande-/, 'rendu-gemini-'));
  writeFileSync(dest, JSON.stringify(res, null, 2));
  const s = SC.checkSections(card, res.text);
  console.log(`Rendu écrit : ${dest}\nJetons : entrée ${res.usage.prompt ?? '?'}, sortie ${res.usage.output ?? '?'}\nSections : ${s.ok ? 'complètes' : 'manquantes → ' + s.missing.join(', ')}\nImportez-le dans la boutique (« Importer un fichier »).`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => { console.error(e.message); process.exit(1); });
}
