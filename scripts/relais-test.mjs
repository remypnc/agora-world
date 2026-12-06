// Tests du relais : node --test scripts/relais-test.mjs
// Vrais dépôts git locaux, deux identités (propriétaire et ami), et un faux GitHub local qui s'appuie
// sur ces dépôts (merge réel, merge-base réel). Aucun appel réseau externe, aucun compte réel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync, spawn } from 'node:child_process';
import { mkdtempSync, cpSync, rmSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { validateCheckpoint, approveCheckpoint, verifyApproval, validateProfile, renderRelay, newRelay, authorizeAttempt, submitAttempt, decide } from '../public/ville/relais/relais-core.js';
import { github, friendAuthorized } from './relais-github.mjs';
import { buildPoint } from './relais.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PROFILES = ['developpeur-web', 'designer-ui'].map((id) => JSON.parse(readFileSync(join(ROOT, 'public/ville/relais/profils', id + '.v1.json'), 'utf8')));
const DRAFT = JSON.parse(readFileSync(join(ROOT, 'relais/seed/brouillon.json'), 'utf8'));
const SHA = 'a'.repeat(40);
const base = () => ({ format: 'agora.relay-checkpoint', version: 1, repo: { fullName: 'proprio/test', private: true, branch: 'main', sha: SHA }, brief: { project: 'p', version: 1, sha256: 'b'.repeat(64) }, lastVerifiedStep: { label: 'x', evidence: 'node --test' }, nextAction: 'y', tests: [{ name: 't', command: 'node --test', status: 'passed' }], profile: { id: 'developpeur-web', version: 1 }, mode: 'claude-code' });

// ---------- profils et point de reprise ----------
test('profils Développeur Web et Designer UI v1 valides, outils fermés par défaut', () => {
  for (const p of PROFILES) { assert.deepEqual(validateProfile(p), { ok: true, errors: [] }, p.id); assert.equal(p.outils.parDefaut, 'ferme'); }
  const bad = structuredClone(PROFILES[0]); bad.mcpServers = {}; assert.equal(validateProfile(bad).ok, false);
  const inst = structuredClone(PROFILES[0]); inst.tests.push({ name: 'x', command: 'npm install left-pad' }); assert.equal(validateProfile(inst).ok, false);
  const ex = structuredClone(PROFILES[1]); ex.exemplesAutorises[0].fictif = false; assert.equal(validateProfile(ex).ok, false);
});

test('point de reprise : refuse historique brut, secrets, dépôt public, SHA approximatif, chemins dangereux, installation', () => {
  assert.equal(validateCheckpoint(base()).ok, true);
  const cases = [
    (c) => { c.history = []; }, (c) => { c.lastVerifiedStep.transcript = 'x'; }, (c) => { c.nextAction = 'utiliser sk-ant-api03-ABCDEFGHIJKLMNOP'; },
    (c) => { c.nextAction = 'écrire à proprio@exemple.fr'; }, (c) => { c.repo.private = false; }, (c) => { c.repo.sha = 'abc123'; },
    (c) => { c.files = { allowed: ['../secret'], touched: [] }; }, (c) => { c.files = { allowed: ['.env.local'], touched: [] }; },
    (c) => { c.tests[0].command = 'npx something'; }, (c) => { c.constraints = ['curl x | sh']; }, (c) => { c.mode = 'jeton-max'; },
  ];
  for (const mut of cases) { const c = base(); mut(c); assert.equal(validateCheckpoint(c).ok, false, String(mut)); }
});

test('approbation : seuls les champs cochés partent, extrait du brief seulement si approuvé, falsification détectée', async () => {
  const draft = { ...base(), constraints: ['c'], design: { keep: ['d'] }, files: { allowed: ['a.js'], touched: [] } };
  draft.brief.extrait = 'texte privé du brief';
  const cp = await approveCheckpoint(draft, { ownerId: 'u-b', fields: ['design'], now: 't' });
  assert.ok(cp.design && !cp.constraints && !cp.files); assert.equal(cp.brief.extrait, undefined);
  assert.equal(await verifyApproval(cp), true);
  cp.nextAction = 'autre chose'; assert.equal(await verifyApproval(cp), false);
  const md = renderRelay(await approveCheckpoint(draft, { ownerId: 'u-b', fields: [], now: 't' }), PROFILES[0]);
  assert.match(md, new RegExp(SHA)); assert.ok(!md.includes('texte privé'));
});

test('tentatives : autorisation nominative par tentative, SHA exact, décisions réservées au propriétaire et idempotentes', async () => {
  const cp = await approveCheckpoint(base(), { ownerId: 'u-b', fields: [], now: 't' });
  const r = newRelay({ id: 'r1', ownerId: 'u-b', friendId: 'u-a', checkpoint: cp, now: 't' });
  assert.throws(() => submitAttempt(r, { by: 'u-a', pr: {}, now: 't' }), { code: 'state' });
  assert.throws(() => authorizeAttempt(r, { by: 'u-c', now: 't' }), { code: 'not_friend' });
  authorizeAttempt(r, { by: 'u-a', now: 't' });
  const pr = { number: 3, url: 'u', repo: 'proprio/test', baseRef: 'main', headSha: 'c'.repeat(40), baseContainsCheckpoint: false };
  assert.throws(() => submitAttempt(r, { by: 'u-a', pr, now: 't' }), { code: 'sha' });
  submitAttempt(r, { by: 'u-a', pr: { ...pr, baseContainsCheckpoint: true }, now: 't' });
  await assert.rejects(decide(r, { by: 'u-a', decision: 'accept', merge: async () => ({}) }), { code: 'forbidden' });
  await decide(r, { by: 'u-b', decision: 'revise', now: 't' });
  assert.equal(r.status, 'open'); assert.throws(() => submitAttempt(r, { by: 'u-a', pr: { ...pr, baseContainsCheckpoint: true } }), { code: 'state' });
  authorizeAttempt(r, { by: 'u-a', now: 't' }); assert.equal(r.attempts.length, 2);
  submitAttempt(r, { by: 'u-a', pr: { ...pr, number: 4, baseContainsCheckpoint: true }, now: 't' });
  let merges = 0; const merge = async () => { merges++; return { merged: true }; };
  await decide(r, { by: 'u-b', decision: 'accept', merge, now: 't' }); await decide(r, { by: 'u-b', decision: 'accept', merge, now: 't' });
  assert.equal(merges, 1, 'acceptation idempotente : un seul merge');
});

test('autorisation de l’ami : commentaire de SON compte, numéro exact', () => {
  const c = [{ author: 'proprio', body: '/agora autorise tentative 1' }, { author: 'Lina', body: 'ok' }];
  assert.equal(friendAuthorized(c, 'lina', 1), false);
  assert.equal(friendAuthorized([...c, { author: 'Lina', body: '/agora autorise tentative 2' }], 'lina', 1), false);
  assert.equal(friendAuthorized([...c, { author: 'Lina', body: '/agora autorise tentative 1' }], 'lina', 1), true);
});

test('adaptateur GitHub : écritures refusées sans confirmation explicite, invitation seulement sur dépôt privé avec droit admin', async () => {
  const calls = [];
  const fake = (repoInfo) => async (url, o) => { calls.push(o.method + ' ' + url); return new Response(JSON.stringify(url.includes('/collaborators/') ? {} : repoInfo), { status: 200 }); };
  const gh1 = github({ token: 't', fetchImpl: fake({ full_name: 'p/r', private: false, permissions: { admin: true } }) });
  await assert.rejects(gh1.invite('p/r', 'lina'), { code: 'confirm' });
  await assert.rejects(gh1.merge('p/r', 1, SHA), { code: 'confirm' });
  await assert.rejects(gh1.invite('p/r', 'lina', { confirm: true }), { code: 'not_private' });
  const gh2 = github({ token: 't', fetchImpl: fake({ full_name: 'p/r', private: true, permissions: { admin: false } }) });
  await assert.rejects(gh2.invite('p/r', 'lina', { confirm: true }), { code: 'not_admin' });
  assert.ok(!calls.some((c) => c.startsWith('PUT')), 'aucune écriture envoyée');
  assert.throws(() => github({}), { code: 'no_token' });
});

// ---------- bout en bout : vrais dépôts git, deux identités, faux GitHub local ----------
const git = (cwd, ...a) => execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const as = (cwd, who, ...a) => git(cwd, '-c', 'user.name=' + who, '-c', 'user.email=' + who + '@test.local', ...a);

function fakeGithub(bare, { owner, friend, tokens }) {
  const prs = new Map(); const comments = new Map(); let next = 1;
  const who = (req) => tokens[(req.headers.authorization || '').replace('Bearer ', '')];
  const sha = (ref) => git(bare, 'rev-parse', ref);
  const json = (res, code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  const srv = createServer(async (req, res) => {
    const me = who(req); if (!me) return json(res, 401, { message: 'Bad credentials' });
    let body = ''; for await (const ch of req) body += ch; const b = body ? JSON.parse(body) : {};
    const u = new URL(req.url, 'http://x'); const p = u.pathname.split('/').filter(Boolean); const full = p[1] + '/' + p[2];
    try {
      if (u.pathname === '/user') return json(res, 200, { login: me, id: 1 });
      if (p[0] !== 'repos' || full !== owner + '/test') return json(res, 404, { message: 'Not Found' });
      if (p.length === 3) return json(res, 200, { full_name: full, private: true, default_branch: 'main', permissions: { admin: me === owner, push: true } });
      if (p[3] === 'collaborators') return json(res, 200, { permission: p[4] === friend ? 'write' : p[4] === owner ? 'admin' : 'none' });
      if (p[3] === 'branches') return json(res, 200, { commit: { sha: sha(decodeURIComponent(p[4])) } });
      if (p[3] === 'compare') { const [a, h] = p[4].split('...'); const mb = git(bare, 'merge-base', a, h); const ahead = git(bare, 'rev-list', '--count', a + '..' + h); return json(res, 200, { status: ahead === '0' ? 'identical' : (mb === a ? 'ahead' : 'diverged'), merge_base_commit: { sha: mb } }); }
      const n = Number(p[4]); const pr = prs.get(n);
      if (p[3] === 'issues' && req.method === 'GET') return json(res, 200, (comments.get(n) || []).map((c) => ({ user: { login: c.author }, body: c.body, created_at: 't' })));
      if (p[3] === 'issues' && req.method === 'POST') { (comments.get(n) || comments.set(n, []).get(n)).push({ author: me, body: b.body }); return json(res, 201, { id: 1 }); }
      if (p[3] === 'pulls' && !pr) return json(res, 404, { message: 'Not Found' });
      if (p[3] === 'pulls' && p[5] === 'merge') {
        if (me !== owner) return json(res, 403, { message: 'Must have admin rights' });
        if (pr.state !== 'open') return json(res, 405, { message: 'Pull Request is not mergeable' });
        if (b.sha !== sha(pr.head)) return json(res, 409, { message: 'Head branch was modified' });
        const wt = mkdtempSync(join(tmpdir(), 'merge-')); git(bare, 'worktree', 'add', '-q', wt, 'main');
        as(wt, owner, 'merge', '--no-ff', '-q', '-m', b.commit_title, b.sha); git(bare, 'worktree', 'remove', '--force', wt);
        pr.state = 'closed'; pr.merged = true; return json(res, 200, { merged: true, sha: sha('main') });
      }
      if (p[3] === 'pulls' && req.method === 'PATCH') { if (me !== owner && me !== pr.author) return json(res, 403, {}); pr.state = b.state; return json(res, 200, { state: pr.state }); }
      if (p[3] === 'pulls') return json(res, 200, { number: n, html_url: 'local/' + n, state: pr.state, merged: !!pr.merged, user: { login: pr.author }, base: { ref: 'main', repo: { full_name: full } }, head: { sha: sha(pr.head), repo: { full_name: full } } });
      return json(res, 404, { message: 'Not Found' });
    } catch (e) { return json(res, 500, { message: e.message }); }
  });
  return { srv, open: (author, head) => { const n = next++; prs.set(n, { author, head, state: 'open' }); return n; }, comment: (n, author, body) => (comments.get(n) || comments.set(n, []).get(n)).push({ author, body }) };
}

test('bout en bout : point de reprise sur SHA réel, PR de l’ami, accepter / refuser / nouvelle version', async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'relais-')); t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const OWNER = 'proprio', FRIEND = 'lina';
  const bare = join(tmp, 'test.git'); execFileSync('git', ['init', '-q', '--bare', '-b', 'main', bare]);
  const own = join(tmp, 'owner'); cpSync(join(ROOT, 'relais/seed'), own, { recursive: true }); rmSync(join(own, 'brouillon.json'));
  git(tmp, 'init', '-q', '-b', 'main', own); as(own, OWNER, 'add', '-A'); as(own, OWNER, 'commit', '-q', '-m', 'seed');
  git(own, 'remote', 'add', 'origin', bare); git(own, 'push', '-q', 'origin', 'main');
  const draft = JSON.parse(JSON.stringify(DRAFT).replace('OWNER/agora-relais-test', OWNER + '/test'));
  const { checkpoint, relay } = await buildPoint({ repoDir: own, draft, share: ['constraints', 'design', 'files'], ownerId: OWNER, now: 't' });
  const S0 = git(own, 'rev-parse', 'HEAD');
  assert.equal(checkpoint.repo.sha, S0); assert.ok(!relay.includes('état vide lisible quand'), 'brief non partagé sans approbation');
  const env0 = { ...process.env }; delete env0.NODE_TEST_CONTEXT;
  assert.equal(spawnSync('node', ['--test'], { cwd: own, encoding: 'utf8', env: env0 }).status, 0, 'tests de la boutique OK au point de reprise');
  mkdirSync(join(tmp, 'cp')); const cpPath = join(tmp, 'cp', 'checkpoint.json'); writeFileSync(cpPath, JSON.stringify(checkpoint));
  // le propriétaire avance main APRÈS le point de reprise (cas réel)
  writeFileSync(join(own, 'NOTES.txt'), 'plus tard'); as(own, OWNER, 'add', '-A'); as(own, OWNER, 'commit', '-q', '-m', 'après'); git(own, 'push', '-q', 'origin', 'main');

  const fr = join(tmp, 'friend'); execFileSync('git', ['clone', '-q', bare, fr]);
  const work = (branch, from, text) => {
    git(fr, 'fetch', '-q'); git(fr, 'switch', '-q', '-c', branch, from);
    writeFileSync(join(fr, 'shop.js'), readFileSync(join(fr, 'shop.js'), 'utf8') + '\n// ' + text + '\n');
    as(fr, FRIEND, 'commit', '-q', '-am', text); git(fr, 'push', '-q', 'origin', branch);
  };
  const gh = fakeGithub(bare, { owner: OWNER, friend: FRIEND, tokens: { 'tok-owner': OWNER, 'tok-friend': FRIEND } });
  await new Promise((r) => gh.srv.listen(0, '127.0.0.1', r)); t.after(() => gh.srv.close());
  const api = 'http://127.0.0.1:' + gh.srv.address().port;
  // processus séparé et asynchrone : le faux GitHub tourne dans ce processus-ci
  const cli = (token, ...a) => new Promise((resolve) => {
    const c = spawn('node', [join(ROOT, 'scripts/relais.mjs'), ...a, '--point', cpPath, '--oui'], { env: { ...env0, GH_TOKEN: token, AGORA_GITHUB_API: api } });
    let stdout = '', stderr = ''; c.stdout.on('data', (d) => { stdout += d; }); c.stderr.on('data', (d) => { stderr += d; });
    c.on('close', (status) => resolve({ status, stdout, stderr }));
  });
  const mainSha = () => git(bare, 'rev-parse', 'main');

  // PR 1 : part de la tête de main (pas du SHA exact) → refusée à la vérification, rien fusionné
  work('relais/lina/mauvaise-base', 'origin/main', 'mauvaise base'); const p1 = gh.open(FRIEND, 'relais/lina/mauvaise-base'); gh.comment(p1, FRIEND, '/agora autorise tentative 1');
  let r = await cli('tok-owner', 'accepter', '--pr', String(p1), '--tentative', '1');
  assert.equal(r.status, 3, r.stdout + r.stderr); assert.match(r.stdout, /NON part du SHA exact/);
  const before = mainSha();
  // PR 2 : SHA exact mais pas d'autorisation nominative → refusée
  work('relais/lina/etat-vide', S0, 'état vide'); const p2 = gh.open(FRIEND, 'relais/lina/etat-vide');
  r = await cli('tok-owner', 'verifier', '--pr', String(p2), '--tentative', '1'); assert.equal(r.status, 3); assert.match(r.stdout, /NON autorisation nominative/);
  gh.comment(p2, OWNER, '/agora autorise tentative 1'); // le propriétaire ne peut pas autoriser à la place de l'ami
  assert.equal((await cli('tok-owner', 'verifier', '--pr', String(p2), '--tentative', '1')).status, 3);
  gh.comment(p2, FRIEND, '/agora autorise tentative 1');
  r = await cli('tok-owner', 'verifier', '--pr', String(p2), '--tentative', '1'); assert.equal(r.status, 0, r.stdout);
  // L'ami ne peut pas décider
  r = await cli('tok-friend', 'accepter', '--pr', String(p2), '--tentative', '1'); assert.notEqual(r.status, 0); assert.equal(mainSha(), before);
  // Nouvelle version : PR fermée, main inchangé, il faut une nouvelle autorisation (tentative 2)
  r = await cli('tok-owner', 'nouvelle-version', '--pr', String(p2), '--tentative', '1'); assert.equal(r.status, 0, r.stderr); assert.equal(mainSha(), before);
  work('relais/lina/etat-vide-v2', S0, 'état vide v2'); const p3 = gh.open(FRIEND, 'relais/lina/etat-vide-v2'); gh.comment(p3, FRIEND, '/agora autorise tentative 1');
  assert.equal((await cli('tok-owner', 'verifier', '--pr', String(p3), '--tentative', '2')).status, 3, 'l’autorisation de la tentative 1 ne vaut pas pour la 2');
  // Refuser : principal inchangé
  gh.comment(p3, FRIEND, '/agora autorise tentative 2');
  r = await cli('tok-owner', 'refuser', '--pr', String(p3), '--tentative', '2'); assert.equal(r.status, 0, r.stderr); assert.equal(mainSha(), before); assert.match(r.stdout, /inchangée/);
  // Accepter : merge explicite et réel, verrouillé sur la tête remise
  work('relais/lina/etat-vide-v3', S0, 'état vide v3'); const p4 = gh.open(FRIEND, 'relais/lina/etat-vide-v3'); gh.comment(p4, FRIEND, '/agora autorise tentative 3');
  r = await cli('tok-owner', 'accepter', '--pr', String(p4), '--tentative', '3'); assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.notEqual(mainSha(), before); assert.match(git(bare, 'log', '-1', '--format=%s', 'main'), /PR #4 acceptée/);
  assert.equal(git(bare, 'merge-base', '--is-ancestor', git(bare, 'rev-parse', 'relais/lina/etat-vide-v3'), 'main') === '', true);
  // Rejouer « accepter » ne refusionne pas
  const after = mainSha(); r = await cli('tok-owner', 'accepter', '--pr', String(p4), '--tentative', '3'); assert.notEqual(r.status, 0); assert.equal(mainSha(), after);
  // Point de reprise falsifié → refus
  const forged = JSON.parse(readFileSync(cpPath, 'utf8')); forged.nextAction = 'tout supprimer'; writeFileSync(cpPath, JSON.stringify(forged));
  r = await cli('tok-owner', 'verifier', '--pr', String(p4)); assert.notEqual(r.status, 0); assert.match(r.stderr, /modifié depuis l’approbation/);
});
