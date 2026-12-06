// AGORA · reprise de projet entre deux Wonqs (logique pure, navigateur et Node).
// Trois objets versionnés : le point de reprise (checkpoint), le profil de Wonq, la tentative.
// Rien ici ne parle au réseau : GitHub et la base passent par des adaptateurs.

import { scrub, sha256 } from '../amis/amis-core.js';

export const CHECKPOINT_FORMAT = 'agora.relay-checkpoint';
export const PROFILE_FORMAT = 'agora.wonq-profile';
const SHA_RE = /^[0-9a-f]{40}$/;
const REPO_RE = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;
const BRANCH_RE = /^(?!.*\.\.)(?!\/)[A-Za-z0-9._\/-]{1,100}(?<!\/)$/;
const RAW_HISTORY = /^(history|historique|log|logs|transcript|messages|conversation|conversations|chat|memory|memoire|works|env|secrets?|tokens?|keys?|apikey|credentials?|cookies?|session)$/i;
const INSTALL = [/\bnpx\s/i, /\bnpm\s+(i|install|add)\b/i, /\bpip3?\s+install\b/i, /\bclaude\s+mcp\s+add\b/i, /\|\s*(ba)?sh\b/i, /\bbrew\s+install\b/i, /\bcurl\b/i, /\bwget\b/i];
// Commandes de test autorisées dans un profil ou un point de reprise : exécution seulement, jamais d'installation.
const TEST_CMD = /^(node --test( [\w./*-]+)*|npm test|npm run [\w:-]+|python3 -m (unittest|pytest)( [\w./-]+)*|git diff --check)$/;
const TEST_STATUS = ['passed', 'failed', 'not_run'];

function fail(code, msg) { const e = new Error(msg); e.code = code; throw e; }
function walk(o, path, fn) { if (o && typeof o === 'object') for (const k of Object.keys(o)) { fn(k, o[k], path + k); walk(o[k], path + k + '.', fn); } }
function strings(o, out = []) { if (typeof o === 'string') out.push(o); else if (o && typeof o === 'object') Object.values(o).forEach((v) => strings(v, out)); return out; }
function noSecrets(obj, errors) {
  for (const s of strings(obj)) if (scrub(s).found.length) { errors.push('Secret ou e-mail détecté.'); return; }
}
const str = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const list = (a, max, itemMax) => Array.isArray(a) && a.length <= max && a.every((x) => str(x, itemMax));

// ---------------- Point de reprise ----------------
// Champs : repo { fullName, private, branch, sha }, brief { project, version, sha256 } (+ extrait si approuvé),
// constraints[], design.keep[], lastVerifiedStep { label, evidence }, nextAction, files { allowed[], touched[] },
// tests[{ name, command, status }], profile { id, version }, mode.
export const CHECKPOINT_FIELDS = ['repo', 'brief', 'constraints', 'design', 'lastVerifiedStep', 'nextAction', 'files', 'tests', 'profile', 'mode'];
const REQUIRED = ['repo', 'brief', 'lastVerifiedStep', 'nextAction', 'tests', 'profile', 'mode'];

export function validateCheckpoint(c) {
  const errors = [];
  if (!c || typeof c !== 'object') return { ok: false, errors: ['Point de reprise illisible.'] };
  if (c.format !== CHECKPOINT_FORMAT || c.version !== 1) errors.push('Format inconnu.');
  for (const k of Object.keys(c)) if (!['format', 'version', 'approval', ...CHECKPOINT_FIELDS].includes(k)) errors.push('Champ non autorisé : ' + k);
  walk(c, '', (k, _v, p) => { if (RAW_HISTORY.test(k)) errors.push('Champ interdit (historique brut ou secret) : ' + p); });
  for (const k of REQUIRED) if (!(k in c)) errors.push('Champ requis absent : ' + k);
  const r = c.repo || {};
  if (!REPO_RE.test(r.fullName || '')) errors.push('Dépôt invalide.');
  if (r.private !== true) errors.push('Le dépôt de reprise doit être privé.');
  if (!SHA_RE.test(r.sha || '')) errors.push('SHA exact (40 caractères) requis.');
  if (!BRANCH_RE.test(r.branch || '')) errors.push('Branche invalide.');
  const b = c.brief || {};
  if (!str(b.project, 80) || !Number.isInteger(b.version) || b.version < 1 || !/^[0-9a-f]{64}$/.test(b.sha256 || '')) errors.push('Brief : projet, version et empreinte requis.');
  if (b.extrait != null && !str(b.extrait, 2000)) errors.push('Extrait de brief trop long.');
  if (c.constraints != null && !list(c.constraints, 20, 240)) errors.push('Contraintes invalides.');
  if (c.design != null && !list(c.design.keep, 20, 240)) errors.push('DA à garder invalide.');
  const v = c.lastVerifiedStep || {};
  if (!str(v.label, 200) || !str(v.evidence, 200)) errors.push('Dernière étape vérifiée : libellé et preuve requis.');
  if (!str(c.nextAction, 400)) errors.push('Prochaine action requise.');
  if (c.files != null && (!list(c.files.allowed || [], 50, 200) || !list(c.files.touched || [], 200, 200))) errors.push('Fichiers invalides.');
  if (c.files && [...(c.files.allowed || []), ...(c.files.touched || [])].some((f) => /(^|\/)\.\.(\/|$)|^\//.test(f) || /(^|\/)\.env/.test(f))) errors.push('Chemin de fichier interdit.');
  if (!Array.isArray(c.tests) || !c.tests.length || !c.tests.every((t) => str(t.name, 100) && TEST_STATUS.includes(t.status) && (t.command == null || TEST_CMD.test(t.command)))) errors.push('Tests : nom, commande autorisée et statut passed/failed/not_run.');
  const p = c.profile || {};
  if (!/^[a-z0-9-]{2,40}$/.test(p.id || '') || !Number.isInteger(p.version)) errors.push('Profil : id et version requis.');
  if (!['claude-code', 'agora-api'].includes(c.mode)) errors.push('Mode : claude-code ou agora-api.');
  for (const s of strings(c)) if (INSTALL.some((re) => re.test(s))) { errors.push('Commande d’installation interdite.'); break; }
  noSecrets(c, errors);
  return { ok: errors.length === 0, errors };
}

// Le propriétaire coche ce qu'il partage. Les champs requis ne peuvent pas être retirés ;
// le reste (contraintes, DA, fichiers, extrait du brief) n'est transmis que s'il est approuvé.
export async function approveCheckpoint(draft, { ownerId, fields, shareBriefExcerpt = false, now }) {
  if (!ownerId) fail('invalid', 'Propriétaire requis.');
  const keep = new Set([...REQUIRED, ...(fields || []).filter((f) => CHECKPOINT_FIELDS.includes(f))]);
  const out = { format: CHECKPOINT_FORMAT, version: 1 };
  for (const k of CHECKPOINT_FIELDS) if (keep.has(k) && draft[k] != null) out[k] = JSON.parse(JSON.stringify(draft[k]));
  if (out.brief && !shareBriefExcerpt) delete out.brief.extrait;
  const v = validateCheckpoint(out);
  if (!v.ok) fail('invalid_checkpoint', v.errors.join(' '));
  const body = JSON.stringify(out);
  out.approval = { by: ownerId, at: now, fields: [...keep].filter((k) => k in out).sort(), sha256: await sha256(body) };
  return out;
}

export async function verifyApproval(c) {
  if (!c || !c.approval) return false;
  const { approval, ...rest } = c;
  return approval.sha256 === await sha256(JSON.stringify(rest));
}

// Fichier lu par Claude Code chez l'ami (déposé dans le dépôt PRIVÉ de test, jamais ici).
export function renderRelay(c, profile) {
  const L = [];
  L.push('# Reprise AGORA — ' + c.brief.project + ' (brief v' + c.brief.version + ')', '');
  L.push('Base exacte : `' + c.repo.fullName + '` @ `' + c.repo.sha + '` (branche `' + c.repo.branch + '`).');
  L.push('Pars de ce SHA, pas de la tête de branche : `git switch -c relais/<ton-login>/<tache> ' + c.repo.sha + '`.', '');
  if (c.brief.extrait) L.push('## Brief (extrait approuvé)', c.brief.extrait, '');
  L.push('## Dernière étape vérifiée', c.lastVerifiedStep.label + ' — preuve : ' + c.lastVerifiedStep.evidence, '');
  L.push('## Prochaine action', c.nextAction, '');
  if (c.constraints && c.constraints.length) L.push('## Contraintes', ...c.constraints.map((x) => '- ' + x), '');
  if (c.design && c.design.keep && c.design.keep.length) L.push('## DA à garder', ...c.design.keep.map((x) => '- ' + x), '');
  if (c.files) {
    if (c.files.allowed && c.files.allowed.length) L.push('## Fichiers que tu peux modifier', ...c.files.allowed.map((x) => '- `' + x + '`'), '');
    if (c.files.touched && c.files.touched.length) L.push('## Déjà modifiés avant toi', ...c.files.touched.map((x) => '- `' + x + '`'), '');
  }
  L.push('## Tests', ...c.tests.map((t) => '- ' + t.name + ' : ' + ({ passed: 'passé', failed: 'en échec', not_run: 'non lancé' })[t.status] + (t.command ? ' (`' + t.command + '`)' : '')), '');
  if (profile) {
    L.push('## Profil : ' + profile.name + ' v' + profile.version, '', 'Savoir-faire :', ...profile.savoirFaire.map((x) => '- ' + x), '', 'Règles :', ...profile.regles.map((x) => '- ' + x), '');
    L.push('Outils ouverts (tout le reste est fermé) : ' + profile.outils.ouverts.map((x) => '`' + x + '`').join(', '), '');
    L.push('Tests à passer avant la PR :', ...profile.tests.map((t) => '- `' + t.command + '` — ' + t.name), '');
  }
  L.push('## Remise', '1. Travaille dans **ton** Claude Code, avec **ton** compte. N’importe aucun jeton ni aucune session de quelqu’un d’autre.',
    '2. Pousse ta branche et ouvre une **PR vers `' + c.repo.branch + '`** dont la base contient exactement `' + c.repo.sha + '`.',
    '3. Mets à jour la section « Point de reprise » de la PR : dernière étape vérifiée, prochaine action, tests passés / non lancés.',
    '4. Aucun merge par toi : seul le propriétaire accepte, refuse ou demande une nouvelle version.');
  return L.join('\n');
}

// ---------------- Profils versionnés ----------------
export function validateProfile(p) {
  const errors = [];
  if (!p || p.format !== PROFILE_FORMAT) return { ok: false, errors: ['Format inconnu.'] };
  for (const k of Object.keys(p)) if (!['format', 'id', 'version', 'name', 'savoirFaire', 'exemplesAutorises', 'regles', 'outils', 'tests', 'livrable'].includes(k)) errors.push('Champ non autorisé : ' + k);
  walk(p, '', (k, _v, path) => { if (RAW_HISTORY.test(k) || /^(mcp|mcpservers|scripts|hooks|connectors|plugins)$/i.test(k)) errors.push('Champ interdit : ' + path); });
  if (!/^[a-z0-9-]{2,40}$/.test(p.id || '') || !Number.isInteger(p.version) || p.version < 1) errors.push('id/version invalides.');
  if (!str(p.name, 40)) errors.push('Nom invalide.');
  if (!list(p.savoirFaire, 15, 240) || !p.savoirFaire.length) errors.push('Savoir-faire requis.');
  if (!list(p.regles, 15, 240) || !p.regles.length) errors.push('Règles requises.');
  if (!Array.isArray(p.exemplesAutorises) || !p.exemplesAutorises.every((e) => e && e.fictif === true && str(e.titre, 80) && str(e.contenu, 1500))) errors.push('Exemples : fictifs et marqués comme tels.');
  const o = p.outils || {};
  if (!list(o.ouverts, 12, 40) || !o.ouverts.length || o.parDefaut !== 'ferme') errors.push('Outils : liste explicite, tout le reste fermé.');
  if (!Array.isArray(p.tests) || !p.tests.length || !p.tests.every((t) => str(t.name, 100) && TEST_CMD.test(t.command || ''))) errors.push('Tests : commandes autorisées uniquement.');
  if (!str(p.livrable, 300)) errors.push('Livrable requis.');
  for (const s of strings(p)) if (INSTALL.some((re) => re.test(s))) { errors.push('Commande d’installation interdite.'); break; }
  noSecrets(p, errors);
  return { ok: errors.length === 0, errors };
}
export async function profileHash(p) { return sha256(JSON.stringify(p)); }

// ---------------- Tentatives et décisions ----------------
// Une reprise = un point de reprise approuvé. Chaque tentative exige une autorisation explicite et nominative de l'ami.
// États : authorized → submitted → accepted | refused | superseded.  « Nouvelle version » = superseded + nouvelle autorisation.
export function newRelay({ id, ownerId, friendId, checkpoint, now }) {
  if (ownerId === friendId) fail('invalid', 'Reprise vers soi-même.');
  return { id, ownerId, friendId, checkpoint, status: 'open', attempts: [], createdAt: now };
}
export function authorizeAttempt(relay, { by, now }) {
  if (by !== relay.friendId) fail('not_friend', 'Seul l’ami désigné autorise une tentative.');
  if (relay.status !== 'open') fail('state', 'Reprise fermée (' + relay.status + ').');
  if (relay.attempts.some((a) => a.status === 'authorized' || a.status === 'submitted')) fail('state', 'Une tentative est déjà en cours.');
  const a = { n: relay.attempts.length + 1, status: 'authorized', authorizedAt: now, pr: null };
  relay.attempts.push(a); return a;
}
// pr : { number, url, baseRef, headSha, baseContainsCheckpoint (vérifié par l'adaptateur GitHub), repo }
export function submitAttempt(relay, { by, pr, now }) {
  const a = relay.attempts.at(-1);
  if (by !== relay.friendId) fail('not_friend', 'Seul l’ami désigné remet la PR.');
  if (!a || a.status !== 'authorized') fail('state', 'Aucune tentative autorisée.');
  if (pr.repo !== relay.checkpoint.repo.fullName) fail('repo', 'PR sur un autre dépôt.');
  if (pr.baseRef !== relay.checkpoint.repo.branch) fail('base', 'La PR doit viser ' + relay.checkpoint.repo.branch + '.');
  if (pr.baseContainsCheckpoint !== true) fail('sha', 'La PR ne part pas du SHA exact ' + relay.checkpoint.repo.sha + '.');
  if (!SHA_RE.test(pr.headSha || '')) fail('sha', 'SHA de tête invalide.');
  a.status = 'submitted'; a.pr = { number: pr.number, url: pr.url, headSha: pr.headSha }; a.submittedAt = now; return a;
}
// Décisions du propriétaire. merge(prNumber, headSha) n'est appelé que pour « accepter », sur clic explicite.
export async function decide(relay, { by, decision, now, merge }) {
  if (by !== relay.ownerId) fail('forbidden', 'Seul le propriétaire décide.');
  const a = relay.attempts.at(-1);
  if (!a) fail('state', 'Aucune tentative.');
  const final = { accept: 'accepted', refuse: 'refused', revise: 'superseded' }[decision];
  if (!final) fail('invalid', 'Décision inconnue.');
  if (a.status === final) return a; // idempotent
  if (a.status !== 'submitted') fail('state', 'Décision impossible : tentative ' + a.status + '.');
  if (decision === 'accept') {
    if (typeof merge !== 'function') fail('merge', 'Merge explicite requis.');
    a.merge = await merge(a.pr.number, a.pr.headSha); // échoue si la tête a changé depuis la remise
    relay.status = 'accepted';
  }
  if (decision === 'refuse') relay.status = 'refused';
  // revise : la reprise reste ouverte ; une NOUVELLE autorisation de l'ami est nécessaire.
  a.status = final; a.decidedAt = now; return a;
}
