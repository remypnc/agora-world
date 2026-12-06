#!/usr/bin/env node
// AGORA · relais entre deux Wonqs — outil du propriétaire et de l'ami (mode Claude Code).
//
//   node scripts/relais.mjs point --repo <dossier> --brouillon <draft.json> [--partager contraintes,design,files] [--extrait]
//        → écrit le point de reprise approuvé + RELAIS.md dans <dossier>/.agora/ (dépôt PRIVÉ de test)
//   node scripts/relais.mjs verifier  --pr <n> [--tentative <n>]       (propriétaire ou ami, lecture seule)
//   node scripts/relais.mjs accepter  --pr <n> --tentative <n>         (propriétaire : merge explicite)
//   node scripts/relais.mjs refuser   --pr <n> --tentative <n>         (propriétaire : principal inchangé, PR fermée)
//   node scripts/relais.mjs nouvelle-version --pr <n> --tentative <n>  (propriétaire : PR fermée, nouvelle autorisation requise)
//
// Jeton : GH_TOKEN="$(gh auth token)" après `gh auth login --web` (écran officiel GitHub). Jamais écrit sur disque.
// Le point de reprise est lu depuis .agora/checkpoint.json du dépôt privé (branche du point de reprise).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';
import { approveCheckpoint, verifyApproval, validateCheckpoint, validateProfile, renderRelay, profileHash } from '../public/ville/relais/relais-core.js';
import { sha256 } from '../public/ville/amis/amis-core.js';
import { github, friendAuthorized } from './relais-github.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2); const cmd = argv[0];
const opt = (k) => { const i = argv.indexOf('--' + k); return i > 0 ? argv[i + 1] : undefined; };
const flag = (k) => argv.includes('--' + k);
const die = (m, c = 1) => { console.error(m); process.exit(c); };

async function confirm(question) {
  if (flag('oui')) return true;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const a = await rl.question(question + ' Tapez OUI pour confirmer : '); rl.close();
  return a.trim() === 'OUI';
}
async function loadProfile(id, version) {
  const p = JSON.parse(await readFile(join(ROOT, 'public/ville/relais/profils', id + '.v' + version + '.json'), 'utf8'));
  const v = validateProfile(p); if (!v.ok) die('Profil invalide : ' + v.errors.join(' '));
  return p;
}

export async function buildPoint({ repoDir, draft, share = [], excerpt = false, ownerId, now = new Date().toISOString() }) {
  const git = (...a) => execFileSync('git', ['-C', repoDir, ...a], { encoding: 'utf8' }).trim();
  if (git('status', '--porcelain')) throw Object.assign(new Error('Arbre de travail non propre : committez avant de créer le point de reprise.'), { code: 'dirty' });
  const full = { ...draft, repo: { ...draft.repo, sha: git('rev-parse', 'HEAD'), branch: git('rev-parse', '--abbrev-ref', 'HEAD') } };
  if (draft.briefText) { full.brief = { ...full.brief, sha256: await sha256(draft.briefText) }; if (excerpt) full.brief.extrait = draft.briefText.slice(0, 2000); }
  delete full.briefText;
  const cp = await approveCheckpoint(full, { ownerId, fields: share, shareBriefExcerpt: excerpt, now });
  const profile = await loadProfile(cp.profile.id, cp.profile.version);
  cp.profile.sha256 = await profileHash(profile);
  // l'empreinte du profil fait partie de ce qui est approuvé
  const again = await approveCheckpoint({ ...cp, approval: undefined }, { ownerId, fields: cp.approval.fields, shareBriefExcerpt: excerpt, now });
  return { checkpoint: again, relay: renderRelay(again, profile) };
}

async function checkPr(gh, cp, n, attempt) {
  const pr = await gh.pull(cp.repo.fullName, n);
  const me = await gh.whoami();
  const friend = pr.author;
  const fromExact = pr.headRepo === cp.repo.fullName && await gh.startsFrom(cp.repo.fullName, cp.repo.sha, pr.headSha, cp.repo.branch);
  const perm = await gh.permission(cp.repo.fullName, friend);
  const comments = await gh.comments(cp.repo.fullName, n);
  const authorized = friendAuthorized(comments, friend, attempt);
  const checks = [
    ['PR ouverte', pr.state === 'open' && !pr.merged],
    ['vise ' + cp.repo.branch, pr.baseRef === cp.repo.branch && pr.baseRepo === cp.repo.fullName],
    ['part du SHA exact ' + cp.repo.sha.slice(0, 12), fromExact],
    ['auteur ≠ propriétaire (' + friend + ')', friend.toLowerCase() !== me.login.toLowerCase()],
    ['accès dépôt de l’ami : push, pas admin (' + perm + ')', perm === 'write'],
    ['autorisation nominative « /agora autorise tentative ' + attempt + ' » de ' + friend, authorized],
  ];
  return { pr, me, friend, checks, ok: checks.every((c) => c[1]) };
}

async function main() {
  if (cmd === 'point') {
    const repoDir = opt('repo'), draftPath = opt('brouillon');
    if (!repoDir || !draftPath) die('Usage : point --repo <dossier> --brouillon <draft.json>');
    const draft = JSON.parse(await readFile(draftPath, 'utf8'));
    const { checkpoint, relay } = await buildPoint({ repoDir, draft, share: (opt('partager') || '').split(',').filter(Boolean), excerpt: flag('extrait'), ownerId: opt('proprietaire') || 'proprietaire' });
    await mkdir(join(repoDir, '.agora'), { recursive: true });
    await writeFile(join(repoDir, '.agora', 'checkpoint.json'), JSON.stringify(checkpoint, null, 2) + '\n');
    await writeFile(join(repoDir, 'RELAIS.md'), relay + '\n');
    console.log('Point de reprise approuvé pour ' + checkpoint.repo.fullName + ' @ ' + checkpoint.repo.sha + '\nChamps partagés : ' + checkpoint.approval.fields.join(', ') + '\nÀ committer dans le dépôt privé : .agora/checkpoint.json et RELAIS.md');
    return;
  }
  const n = Number(opt('pr')), attempt = Number(opt('tentative') || 1);
  if (!n) die('--pr <numéro> requis.');
  const testApi = /^http:\/\/127\.0\.0\.1:\d+$/.test(process.env.AGORA_GITHUB_API || '') ? process.env.AGORA_GITHUB_API : undefined; // tests locaux uniquement
  const gh = github({ token: process.env.GH_TOKEN, ...(testApi ? { api: testApi } : {}) });
  const cpPath = opt('point') || '.agora/checkpoint.json';
  const cp = JSON.parse(await readFile(cpPath, 'utf8'));
  const v = validateCheckpoint(cp); if (!v.ok || !(await verifyApproval(cp))) die('Point de reprise invalide ou modifié depuis l’approbation.');
  const r = await checkPr(gh, cp, n, attempt);
  for (const [label, okc] of r.checks) console.log((okc ? '  OK  ' : '  NON ') + label);
  if (cmd === 'verifier') process.exit(r.ok ? 0 : 3);
  if (r.me.login.toLowerCase() !== cp.repo.fullName.split('/')[0].toLowerCase() && !(await gh.repo(cp.repo.fullName)).admin) die('Seul le propriétaire du dépôt décide.');
  const mainBefore = await gh.branchSha(cp.repo.fullName, cp.repo.branch);
  if (cmd === 'accepter') {
    if (!r.ok) die('Acceptation impossible : une vérification a échoué. Rien n’a été fusionné.', 3);
    if (!(await confirm('Fusionner la PR #' + n + ' (tête ' + r.pr.headSha.slice(0, 12) + ') dans ' + cp.repo.branch + ' ?'))) die('Annulé. Rien n’a été fusionné.', 4);
    const m = await gh.merge(cp.repo.fullName, n, r.pr.headSha, { confirm: true });
    console.log('Fusionnée : ' + m.sha);
  } else if (cmd === 'refuser' || cmd === 'nouvelle-version') {
    const label = cmd === 'refuser' ? 'Refuser' : 'Demander une nouvelle version de';
    if (!(await confirm(label + ' la PR #' + n + ' ? ' + cp.repo.branch + ' ne sera pas modifiée.'))) die('Annulé.', 4);
    const msg = cmd === 'refuser' ? 'Refusée par le propriétaire. La branche principale est inchangée.'
      : 'Nouvelle version demandée. Ouvre une nouvelle PR depuis le SHA ' + cp.repo.sha + ' et autorise-la par le commentaire « /agora autorise tentative ' + (attempt + 1) + ' ».';
    await gh.comment(cp.repo.fullName, n, msg, { confirm: true });
    await gh.close(cp.repo.fullName, n, { confirm: true });
    const after = await gh.branchSha(cp.repo.fullName, cp.repo.branch);
    if (after !== mainBefore) die('ALERTE : ' + cp.repo.branch + ' a changé pendant l’opération.', 5);
    console.log('PR #' + n + ' fermée. ' + cp.repo.branch + ' inchangée (' + after.slice(0, 12) + ').');
  } else die('Commande inconnue.');
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => die(e.message));
