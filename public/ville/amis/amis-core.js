// AGORA · lot Amis — logique pure (prototype, données fictives).
// Aucun appel réseau ici : GitHub et Vercel passent par des adaptateurs injectés,
// en lecture seule. Ce module ne crée, ne modifie ni ne retire aucun droit réel.

export const INVITE_TTL_DAYS = 7;
export const BRANCH_PREFIX = 'amis/';
export const API_CREDENTIALS = ['anthropic-api-key', 'openai-api-key', 'google-api-key', 'mistral-api-key', 'openrouter-api-key'];
export const FORBIDDEN_CREDENTIALS = ['claude-ai-session', 'claude-subscription-oauth', 'chatgpt-session', 'shared-account'];
const DAY = 86400000;

// ---------- utilitaires ----------
export function emptyState() { return { invitations: [], tasks: [], log: [] }; }

export async function sha256(text) {
  const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function slug(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'tache';
}

const sameLogin = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();

function fail(code, message) { const e = new Error(message); e.code = code; throw e; }

function log(state, now, type, data) { state.log.push({ at: now, type, ...data }); }

function getInv(state, id) { return state.invitations.find((x) => x.id === id) || fail('not_found', 'Invitation introuvable.'); }

function refreshExpiry(inv, now) {
  if (inv.status === 'pending' && now >= inv.expiresAt) inv.status = 'expired';
  return inv;
}

// ---------- 1. invitation nominative ----------
// code : secret à usage unique remis hors Agora (seul son empreinte est gardée).
export async function createInvitation(state, { now, id, code, ownerId, toAgoraId, toGithubLogin, projectId, repo, ttlDays = INVITE_TTL_DAYS }) {
  if (!ownerId || !toAgoraId || !toGithubLogin || !projectId || !repo) fail('invalid', 'Champs manquants.');
  if (ownerId === toAgoraId) fail('invalid', 'On ne s’invite pas soi-même.');
  if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(repo)) fail('invalid', 'Dépôt invalide (owner/nom).');
  if (!code || String(code).length < 16) fail('invalid', 'Code d’invitation trop court.');
  const inv = {
    id, ownerId, projectId, repo,
    to: { agoraId: toAgoraId, githubLogin: toGithubLogin },
    status: 'pending', createdAt: now, expiresAt: now + ttlDays * DAY,
    codeHash: await sha256(code), github: { status: 'unchecked' }, revocation: null,
  };
  state.invitations.push(inv);
  log(state, now, 'invite.created', { inv: id, to: toAgoraId });
  return inv;
}

export async function acceptInvitation(state, { now, invId, agoraId, code }) {
  const inv = refreshExpiry(getInv(state, invId), now);
  if (inv.status === 'expired') fail('expired', 'Invitation expirée.');
  if (inv.status !== 'pending') fail('state', 'Invitation déjà traitée (' + inv.status + ').');
  if (agoraId !== inv.to.agoraId) { log(state, now, 'invite.wrong_account', { inv: invId }); fail('not_invitee', 'Cette invitation est nominative.'); }
  if ((await sha256(code)) !== inv.codeHash) { log(state, now, 'invite.bad_code', { inv: invId }); fail('bad_code', 'Code incorrect.'); }
  inv.status = 'accepted'; inv.acceptedAt = now; inv.codeHash = null; // usage unique
  log(state, now, 'invite.accepted', { inv: invId, by: agoraId });
  return inv;
}

export function declineInvitation(state, { now, invId, agoraId }) {
  const inv = getInv(state, invId);
  if (agoraId !== inv.to.agoraId) fail('not_invitee', 'Cette invitation est nominative.');
  if (inv.status !== 'pending') fail('state', 'Invitation déjà traitée.');
  inv.status = 'declined'; log(state, now, 'invite.declined', { inv: invId });
  return inv;
}

// ---------- 2. statut GitHub, vérifié à part et en lecture seule ----------
// adapter.getPermission(repo, login) -> { login, repo, permission: 'none'|'read'|'triage'|'write'|'maintain'|'admin' }
// Accepter dans Agora ne donne aucun accès GitHub : c'est le propriétaire du dépôt
// qui ajoute (ou non) l'ami comme collaborateur, en dehors d'Agora.
export function classifyGithub(inv, r) {
  if (!r || !sameLogin(r.login, inv.to.githubLogin)) return 'login_mismatch';
  if (r.repo !== inv.repo) return 'repo_mismatch';
  if (r.permission === 'write') return 'verified';
  if (r.permission === 'maintain' || r.permission === 'admin') return 'excessive';
  return 'no_access';
}

export async function checkGithub(state, { now, invId, adapter }) {
  const inv = getInv(state, invId);
  if (inv.status !== 'accepted') fail('state', 'Vérification GitHub possible seulement après acceptation.');
  const r = await adapter.getPermission(inv.repo, inv.to.githubLogin);
  inv.github = { status: classifyGithub(inv, r), permission: r && r.permission, checkedAt: now };
  log(state, now, 'github.checked', { inv: invId, status: inv.github.status });
  return inv.github;
}

// ---------- 3. tâche assignée ----------
export function assignTask(state, { now, id, invId, ownerId, title, goal, criteria = [] }) {
  const inv = refreshExpiry(getInv(state, invId), now);
  if (ownerId !== inv.ownerId) fail('forbidden', 'Seul le propriétaire assigne.');
  if (inv.status !== 'accepted') fail('state', 'Invitation non acceptée.');
  if (inv.github.status !== 'verified') fail('github', 'Statut GitHub non vérifié : ' + inv.github.status + '.');
  if (!title || !goal) fail('invalid', 'Titre et objectif requis.');
  const task = {
    id, invId, projectId: inv.projectId, repo: inv.repo, assignee: inv.to.agoraId,
    title, goal, criteria, status: 'assigned', createdAt: now,
    branch: BRANCH_PREFIX + slug(inv.to.githubLogin) + '/' + slug(title), pr: null, briefValid: true,
  };
  state.tasks.push(task);
  log(state, now, 'task.assigned', { task: id, to: task.assignee });
  return task;
}

// ---------- 4. brief filtré ----------
// Liste blanche de champs + nettoyage des secrets dans le texte libre.
const SECRET_PATTERNS = [
  [/sk-ant-[A-Za-z0-9_-]{8,}/g, 'clé Anthropic'],
  [/sk-(?:proj-|live_|test_)?[A-Za-z0-9_-]{16,}/g, 'clé API'],
  [/(?:rk|pk|sk)_(?:live|test)_[A-Za-z0-9]{8,}/g, 'clé Stripe'],
  [/whsec_[A-Za-z0-9]{8,}/g, 'secret webhook'],
  [/gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/g, 'jeton GitHub'],
  [/sb_(?:secret|publishable)_[A-Za-z0-9_-]{8,}/g, 'clé Supabase'],
  [/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, 'jeton JWT'],
  [/AKIA[0-9A-Z]{16}/g, 'clé AWS'],
  [/AIza[0-9A-Za-z_-]{30,}/g, 'clé Google'],
  [/hf_[A-Za-z0-9]{20,}/g, 'jeton Hugging Face'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, 'clé privée'],
  [/\b[A-Z0-9_]*(?:SECRET|TOKEN|PASSWORD|API_KEY|SERVICE_ROLE)[A-Z0-9_]*\s*[=:]\s*\S+/gi, 'variable secrète'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, 'e-mail'],
];

export function scrub(text) {
  let out = String(text == null ? '' : text); const found = [];
  for (const [re, label] of SECRET_PATTERNS) out = out.replace(re, () => { found.push(label); return '[retiré : ' + label + ']'; });
  return { text: out, found };
}

export const BRIEF_FIELDS = ['name', 'summary', 'stack', 'paths'];
export const EXCLUDED_FIELDS = ['notes', 'serverPrompt', 'env', 'payments', 'ownerEmail', 'revenue', 'customers', 'secrets'];

export function buildBrief(state, { taskId, project }) {
  const task = state.tasks.find((t) => t.id === taskId) || fail('not_found', 'Tâche introuvable.');
  if (!task.briefValid || task.status === 'revoked') fail('revoked', 'Brief révoqué.');
  const found = []; const s = (v) => { const r = scrub(v); found.push(...r.found); return r.text; };
  const p = {}; BRIEF_FIELDS.forEach((k) => { if (project[k] != null) p[k] = project[k]; });
  const lines = [
    '# Brief AGORA · ' + s(p.name),
    '',
    '> Brief filtré : aucun secret, aucune consigne serveur de Wonq, aucune donnée client ni de paiement.',
    '',
    '## Projet', s(p.summary || ''), p.stack ? '\nTechnique : ' + s(p.stack) : '',
    '',
    '## Tâche', '**' + s(task.title) + '**', '', s(task.goal),
    task.criteria.length ? '\n## Critères d’acceptation\n' + task.criteria.map((c) => '- ' + s(c)).join('\n') : '',
    p.paths && p.paths.length ? '\n## Fichiers concernés\n' + p.paths.map((x) => '- `' + s(x) + '`').join('\n') : '',
    '',
    '## Comment travailler',
    '1. Ouvre ton propre Claude Code, avec ton compte et ton forfait (Agora ne lance aucune IA pour toi).',
    '2. `git clone https://github.com/' + task.repo + '.git && cd ' + task.repo.split('/')[1] + '`',
    '3. `git switch -c ' + task.branch + '`',
    '4. Donne ce brief à Claude Code, relis le résultat, puis `git push -u origin ' + task.branch + '`.',
    '5. Ouvre une PR en brouillon vers `main` et colle son lien dans Agora. L’aperçu Vercel reste protégé ; ne touche pas à la production.',
    '',
    'Règles : pas de clé, pas de jeton, pas de fichier `.env` dans le dépôt ; ne partage pas ton compte Claude.',
  ];
  return { markdown: lines.filter((l) => l !== null).join('\n').replace(/\n{3,}/g, '\n\n'), redactions: found, excluded: EXCLUDED_FIELDS.filter((k) => k in project) };
}

// ---------- 5. où tourne l'IA ----------
// where : 'friend-claude-code' (Claude Code natif de l'ami, hors Agora) ou 'agora' (agent lancé dans Agora).
export function checkInference({ where, launchedBy, credential }) {
  if (where === 'friend-claude-code') return { ok: true, agoraInference: false, reason: 'L’ami utilise son propre Claude Code ; Agora ne consomme rien.' };
  if (where !== 'agora') return { ok: false, reason: 'Contexte inconnu.' };
  if (!credential) return { ok: false, reason: 'Aucune clé API autorisée.' };
  if (FORBIDDEN_CREDENTIALS.includes(credential.kind)) return { ok: false, reason: 'Session ou abonnement grand public interdit (pas de jeton Pro/Max ni de connexion Claude.ai).' };
  if (!API_CREDENTIALS.includes(credential.kind)) return { ok: false, reason: 'Type d’accès non autorisé.' };
  if (credential.ownerId !== launchedBy) return { ok: false, reason: 'La clé doit appartenir à celui qui lance l’agent (pas de partage de crédit).' };
  if (!credential.billingAccount || credential.billingAccount !== launchedBy) return { ok: false, reason: 'Facturation distincte requise, au nom de celui qui lance.' };
  return { ok: true, agoraInference: true, reason: 'API autorisée, facturée à ' + launchedBy + '.' };
}

// ---------- 6. branche, PR, aperçu protégé ----------
export function submitWork(state, { now, taskId, by, branch, prUrl, preview, productionHosts = [] }) {
  const task = state.tasks.find((t) => t.id === taskId) || fail('not_found', 'Tâche introuvable.');
  if (task.status === 'revoked') fail('revoked', 'Tâche révoquée.');
  if (by !== task.assignee) fail('forbidden', 'Seul l’ami assigné rend la tâche.');
  if (branch !== task.branch) fail('branch', 'Branche attendue : ' + task.branch);
  const m = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/pull\/(\d+)$/.exec(prUrl || '');
  if (!m || m[1] !== task.repo) fail('pr', 'La PR doit viser ' + task.repo + '.');
  if (preview) {
    let host = ''; try { host = new URL(preview.url).host; } catch (e) { fail('preview', 'URL d’aperçu invalide.'); }
    if (preview.target === 'production' || productionHosts.includes(host)) fail('production', 'Aperçu de production refusé.');
    if (!preview.protected) fail('unprotected', 'L’aperçu doit être protégé.');
  }
  task.pr = { url: prUrl, number: Number(m[2]), preview: preview ? { url: preview.url, protected: true } : null };
  task.status = 'in_review';
  log(state, now, 'task.submitted', { task: taskId, pr: task.pr.number });
  return task;
}

// ---------- 7. révocation (Agora, puis GitHub confirmé à part) ----------
export function revokeInvitation(state, { now, invId, ownerId }) {
  const inv = getInv(state, invId);
  if (ownerId !== inv.ownerId) fail('forbidden', 'Seul le propriétaire révoque.');
  inv.status = 'revoked';
  state.tasks.filter((t) => t.invId === invId).forEach((t) => { t.status = 'revoked'; t.briefValid = false; });
  inv.revocation = { agoraAt: now, github: 'à retirer par le propriétaire du dépôt, hors Agora' };
  log(state, now, 'invite.revoked', { inv: invId });
  return inv.revocation;
}

export async function confirmGithubRevocation(state, { now, invId, adapter }) {
  const inv = getInv(state, invId);
  if (inv.status !== 'revoked') fail('state', 'Révoquer d’abord dans Agora.');
  const r = await adapter.getPermission(inv.repo, inv.to.githubLogin);
  const gone = !r || r.permission === 'none' || r.permission === 'read';
  inv.revocation.github = gone ? 'confirmée' : 'toujours active (' + r.permission + ')';
  inv.revocation.githubCheckedAt = now;
  log(state, now, 'github.revocation_checked', { inv: invId, ok: gone });
  return gone;
}

// Adaptateur factice pour la démo et les tests : simule GitHub sans réseau.
export function fakeGithub(table) {
  return { async getPermission(repo, login) { const p = (table[repo] || {})[String(login).toLowerCase()]; return { repo, login, permission: p || 'none' }; } };
}
