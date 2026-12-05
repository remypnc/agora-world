// Tests hors ligne du lot Amis : node --test scripts/amis-offline-test.mjs
// Données fictives uniquement, aucun appel réseau.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../public/ville/amis/amis-core.js';

const T0 = Date.UTC(2026, 11, 5, 12);
const CODE = 'demo-code-0123456789abcdef';
const REPO = 'agora-demo/sandbox';
const gh = (perm) => A.fakeGithub({ [REPO]: { 'lina-test': perm } });

async function invited() {
  const s = A.emptyState();
  await A.createInvitation(s, { now: T0, id: 'inv1', code: CODE, ownerId: 'u-proprio', toAgoraId: 'u-lina', toGithubLogin: 'Lina-Test', projectId: 'p-shop', repo: REPO });
  return s;
}
async function ready(perm = 'write') {
  const s = await invited();
  await A.acceptInvitation(s, { now: T0 + 1, invId: 'inv1', agoraId: 'u-lina', code: CODE });
  await A.checkGithub(s, { now: T0 + 2, invId: 'inv1', adapter: gh(perm) });
  return s;
}
const assign = (s) => A.assignTask(s, { now: T0 + 3, id: 't1', invId: 'inv1', ownerId: 'u-proprio', title: 'Page FAQ du shop', goal: 'Ajouter une FAQ lisible sur mobile.', criteria: ['Lisible à 360 px'] });

test('invitation : le code n’est pas stocké en clair', async () => {
  const s = await invited();
  assert.ok(!JSON.stringify(s).includes(CODE));
});

test('acceptation nominative : un autre compte est refusé', async () => {
  const s = await invited();
  await assert.rejects(A.acceptInvitation(s, { now: T0 + 1, invId: 'inv1', agoraId: 'u-sam', code: CODE }), { code: 'not_invitee' });
  assert.equal(s.invitations[0].status, 'pending');
});

test('acceptation : mauvais code refusé, bon code accepté une seule fois', async () => {
  const s = await invited();
  await assert.rejects(A.acceptInvitation(s, { now: T0 + 1, invId: 'inv1', agoraId: 'u-lina', code: 'faux-code-xxxxxxxxxxxx' }), { code: 'bad_code' });
  await A.acceptInvitation(s, { now: T0 + 2, invId: 'inv1', agoraId: 'u-lina', code: CODE });
  await assert.rejects(A.acceptInvitation(s, { now: T0 + 3, invId: 'inv1', agoraId: 'u-lina', code: CODE }), { code: 'state' });
});

test('invitation expirée après 7 jours', async () => {
  const s = await invited();
  await assert.rejects(A.acceptInvitation(s, { now: T0 + 8 * 86400000, invId: 'inv1', agoraId: 'u-lina', code: CODE }), { code: 'expired' });
});

test('GitHub vérifié séparément : pas de tâche avant vérification', async () => {
  const s = await invited();
  await A.acceptInvitation(s, { now: T0 + 1, invId: 'inv1', agoraId: 'u-lina', code: CODE });
  assert.throws(() => assign(s), { code: 'github' });
});

test('GitHub : accès absent, trop large ou mauvais login bloquent la tâche', async () => {
  for (const [perm, status] of [['none', 'no_access'], ['read', 'no_access'], ['admin', 'excessive'], ['maintain', 'excessive']]) {
    const s = await ready(perm);
    assert.equal(s.invitations[0].github.status, status);
    assert.throws(() => assign(s), { code: 'github' });
  }
  const inv = { repo: REPO, to: { githubLogin: 'lina-test' } };
  assert.equal(A.classifyGithub(inv, { login: 'autre', repo: REPO, permission: 'write' }), 'login_mismatch');
  assert.equal(A.classifyGithub(inv, { login: 'LINA-TEST', repo: 'x/y', permission: 'write' }), 'repo_mismatch');
});

test('tâche : seul le propriétaire assigne, branche dérivée', async () => {
  const s = await ready();
  assert.throws(() => A.assignTask(s, { now: T0, id: 't9', invId: 'inv1', ownerId: 'u-lina', title: 'x', goal: 'y' }), { code: 'forbidden' });
  const t = assign(s);
  assert.equal(t.branch, 'amis/lina-test/page-faq-du-shop');
});

test('brief filtré : secrets et champs privés retirés', async () => {
  const s = await ready(); assign(s);
  const project = {
    name: 'Shop démo', summary: 'Boutique fictive. Contact proprio@example.com, clé sk-ant-api03-ABCDEFGHIJKLMNOP',
    stack: 'HTML statique', paths: ['public/ville/index.html'],
    notes: 'NOTE PRIVÉE', serverPrompt: 'CONSIGNE SECRÈTE DU WONQ', env: { STRIPE_SECRET_KEY: 'sk_live_123456789abc' }, payments: [{ amount: 5 }], ownerEmail: 'proprio@example.com',
  };
  const b = A.buildBrief(s, { taskId: 't1', project });
  for (const bad of ['NOTE PRIVÉE', 'CONSIGNE SECRÈTE', 'sk-ant-', 'sk_live', 'proprio@example.com']) assert.ok(!b.markdown.includes(bad), bad);
  assert.ok(b.redactions.includes('e-mail') && b.redactions.includes('clé Anthropic'));
  assert.deepEqual(b.excluded.sort(), ['env', 'notes', 'ownerEmail', 'payments', 'serverPrompt']);
  assert.match(b.markdown, /git switch -c amis\/lina-test\/page-faq-du-shop/);
});

test('scrub : formats de secrets courants', () => {
  const samples = ['ghp_abcdefghijklmnopqrstuvwxyz0123', 'github_pat_11ABCDEFG0123456789_abcdefghij', 'whsec_abcdef123456', 'rk_live_abcdef123456', 'eyJhbGciOiJIUzI1.eyJzdWIiOiIxMjM0.c2lnbmF0dXJlMTIz', 'AKIAABCDEFGHIJKLMNOP', 'SUPABASE_SERVICE_ROLE=xyz', 'hf_abcdefghijklmnopqrstuvwx'];
  for (const x of samples) assert.ok(!A.scrub('avant ' + x + ' après').text.includes(x), x);
});

test('inférence : Claude Code natif de l’ami, aucune inférence Agora', () => {
  const r = A.checkInference({ where: 'friend-claude-code', launchedBy: 'u-lina' });
  assert.equal(r.ok, true); assert.equal(r.agoraInference, false);
});

test('inférence Agora : jetons Pro/Max, session Claude.ai et crédit d’autrui refusés', () => {
  for (const kind of ['claude-ai-session', 'claude-subscription-oauth', 'shared-account']) assert.equal(A.checkInference({ where: 'agora', launchedBy: 'u-lina', credential: { kind, ownerId: 'u-lina', billingAccount: 'u-lina' } }).ok, false, kind);
  assert.equal(A.checkInference({ where: 'agora', launchedBy: 'u-lina', credential: { kind: 'anthropic-api-key', ownerId: 'u-proprio', billingAccount: 'u-proprio' } }).ok, false);
  assert.equal(A.checkInference({ where: 'agora', launchedBy: 'u-lina', credential: { kind: 'anthropic-api-key', ownerId: 'u-lina', billingAccount: null } }).ok, false);
  assert.equal(A.checkInference({ where: 'agora', launchedBy: 'u-lina', credential: { kind: 'anthropic-api-key', ownerId: 'u-lina', billingAccount: 'u-lina' } }).ok, true);
});

test('rendu : branche, PR du bon dépôt, aperçu protégé hors production', async () => {
  const s = await ready(); assign(s);
  const base = { now: T0 + 4, taskId: 't1', by: 'u-lina', branch: 'amis/lina-test/page-faq-du-shop', prUrl: 'https://github.com/' + REPO + '/pull/7', productionHosts: ['agora-world-live.vercel.app'] };
  assert.throws(() => A.submitWork(s, { ...base, by: 'u-sam' }), { code: 'forbidden' });
  assert.throws(() => A.submitWork(s, { ...base, branch: 'main' }), { code: 'branch' });
  assert.throws(() => A.submitWork(s, { ...base, prUrl: 'https://github.com/autre/depot/pull/7' }), { code: 'pr' });
  assert.throws(() => A.submitWork(s, { ...base, preview: { url: 'https://agora-world-live.vercel.app', protected: true } }), { code: 'production' });
  assert.throws(() => A.submitWork(s, { ...base, preview: { url: 'https://x-git-amis.vercel.app', protected: false } }), { code: 'unprotected' });
  const t = A.submitWork(s, { ...base, preview: { url: 'https://sandbox-git-amis-lina.vercel.app', protected: true, target: 'preview' } });
  assert.equal(t.status, 'in_review'); assert.equal(t.pr.number, 7);
});

test('révocation : Agora d’abord, GitHub confirmé à part', async () => {
  const s = await ready(); assign(s);
  assert.throws(() => A.revokeInvitation(s, { now: T0 + 5, invId: 'inv1', ownerId: 'u-lina' }), { code: 'forbidden' });
  A.revokeInvitation(s, { now: T0 + 5, invId: 'inv1', ownerId: 'u-proprio' });
  assert.throws(() => A.buildBrief(s, { taskId: 't1', project: { name: 'x' } }), { code: 'revoked' });
  assert.throws(() => A.submitWork(s, { now: T0 + 6, taskId: 't1', by: 'u-lina', branch: 'x', prUrl: 'x' }), { code: 'revoked' });
  assert.equal(await A.confirmGithubRevocation(s, { now: T0 + 6, invId: 'inv1', adapter: gh('write') }), false);
  assert.match(s.invitations[0].revocation.github, /toujours active/);
  assert.equal(await A.confirmGithubRevocation(s, { now: T0 + 7, invId: 'inv1', adapter: gh('none') }), true);
});

test('journal : aucune donnée secrète', async () => {
  const s = await ready(); assign(s);
  const j = JSON.stringify(s.log);
  assert.ok(!j.includes(CODE)); assert.ok(!/sk-|ghp_|@/.test(j));
});
