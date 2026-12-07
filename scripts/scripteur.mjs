#!/usr/bin/env node
// AGORA · exécute UNE commande du Wonq Scripteur avec le Claude Code du propriétaire, sur sa machine.
//
//   node scripts/scripteur.mjs commande-cmd-xxxx.json --apercu        # montre ce qui serait envoyé, n'envoie rien
//   node scripts/scripteur.mjs commande-cmd-xxxx.json --claude-code   # vrai rendu → rendu-cmd-xxxx.json
//
// Pourquoi Claude Code : c'est un accès déjà autorisé (abonnement du propriétaire), sans facturation en plus.
// Le script refuse de tourner si ANTHROPIC_API_KEY ou ANTHROPIC_AUTH_TOKEN est défini : Claude Code
// basculerait alors sur une facturation API. Claude Code tourne dans un dossier temporaire vide :
// il ne voit aucun fichier du projet. Rien n'est publié, aucun compte AGORA n'est touché.
// Le fichier de rendu s'importe ensuite dans la ville (bouton « Importer le rendu »).
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import '../public/ville/scripteur.js';

const SC = globalThis.AgoraScripteur;
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export function loadOrder(path) {
  const o = JSON.parse(readFileSync(path, 'utf8'));
  if (o.format !== 'agora.scripteur-commande' || o.v !== 1) throw new Error('Fichier de commande inconnu.');
  if (SC.hash(o.shop + '\n' + o.brief + '\n' + o.request) !== o.briefHash) throw new Error('Commande modifiée après export : refusée.');
  const found = SC.scrub(o.brief).found.concat(SC.scrub(o.request).found);
  if (found.length) throw new Error('La commande contient ' + found[0] + ' : rien n’est envoyé.');
  return o;
}

export function prompt(order, card) {
  const { system, user } = SC.buildPrompt(card, order);
  return system + '\n\n---\n\n' + user;
}

export function billingGuard(env = process.env) {
  if (env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN) return 'ANTHROPIC_API_KEY ou ANTHROPIC_AUTH_TOKEN est défini : Claude Code facturerait l’API. Retirez-le pour cette commande. Rien n’a été envoyé.';
  return null;
}

export function runClaudeCode(text, { bin = 'claude', env = process.env } = {}) {
  const cwd = mkdtempSync(join(tmpdir(), 'agora-scripteur-'));
  try {
    const r = spawnSync(bin, ['-p', '--output-format', 'json'], { input: text, cwd, env, encoding: 'utf8', timeout: 180000, maxBuffer: 4 * 1024 * 1024 });
    if (r.error && r.error.code === 'ENOENT') throw new Error('Claude Code introuvable (commande « claude »). Installez-le et connectez-vous avec votre abonnement.');
    if (r.error) throw new Error('Claude Code : ' + r.error.message);
    if (r.status !== 0) throw new Error('Claude Code a échoué (code ' + r.status + ') : ' + String(r.stderr || '').slice(0, 300));
    let j; try { j = JSON.parse(r.stdout); } catch { throw new Error('Réponse de Claude Code illisible.'); }
    if (j.is_error) throw new Error('Claude Code : ' + String(j.result || 'erreur').slice(0, 300));
    const out = String(j.result || '').trim();
    if (!out) throw new Error('Rendu vide : rien n’est conservé.');
    return out;
  } finally { rmSync(cwd, { recursive: true, force: true }); }
}

export function resultFile(order, text, now = new Date()) {
  return { format: 'agora.scripteur-rendu', v: 1, jobId: order.jobId, briefHash: order.briefHash, source: 'claude-code-local', provider: 'Claude Code (abonnement)', at: now.toISOString(), text };
}

function main() {
  const args = process.argv.slice(2), file = args.find((a) => !a.startsWith('--'));
  if (!file) { console.log('Usage : node scripts/scripteur.mjs <commande.json> --apercu | --claude-code'); process.exit(2); }
  const order = loadOrder(file);
  const card = JSON.parse(readFileSync(join(ROOT, 'public/ville/wonqs/scripteur.json'), 'utf8'));
  const text = prompt(order, card);
  if (args.includes('--apercu')) { console.log(text); return; }
  if (!args.includes('--claude-code')) { console.log('Ajoutez --apercu (rien n’est envoyé) ou --claude-code (vrai rendu).'); process.exit(2); }
  const guard = billingGuard(); if (guard) { console.error(guard); process.exit(3); }
  const out = runClaudeCode(text, { bin: process.env.AGORA_CLAUDE_BIN || 'claude' });
  const res = resultFile(order, out);
  const dest = join(dirname(file), basename(file).replace(/^commande-/, 'rendu-'));
  writeFileSync(dest, JSON.stringify(res, null, 2));
  const s = SC.checkSections(card, out);
  console.log(out + '\n\nSections : ' + (s.ok ? 'complètes' : 'manquantes → ' + s.missing.join(', ')) + '\nRendu écrit dans ' + dest + ' : importez-le dans la ville.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try { main(); } catch (e) { console.error(e.message); process.exit(1); }
}
