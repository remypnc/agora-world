// Worker contre le vrai Postgres local de run-local.sh (variables PGHOST/PGPORT déjà exportées).
// Fournisseurs simulés uniquement : aucun appel réseau, aucun coût.
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { runJob } from '../functions/_shared/gift-worker.js';

const A = 'a0000000-0000-0000-0000-000000000000', B = 'b0000000-0000-0000-0000-000000000000';
const q = (sql, user, role = 'authenticated') => execFileSync('psql', ['-X', '-q', '-tA', '-v', 'ON_ERROR_STOP=1', '-c',
  `select set_config('request.jwt.claim.sub', '${user || ''}', false); ${role === 'admin' ? 'reset role' : 'set role ' + role}; ${sql}`], { encoding: 'utf8' }).trim().split('\n').filter((l) => l !== '').pop() || '';
const lit = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const CARD = { format: 'agora.wonq-card', version: 1, name: 'Scripteur', role: 'Scénariste de vidéos courtes', baseRole: 'realisateur', mission: 'Script de vidéo verticale.', checklist: ['Accroche en 1,5 s'], output: { sections: ['Accroche', 'Script', 'À vérifier'] } };

const db = {
  claim: async (j) => { const r = q(`select row_to_json(t) from public.agora_gift_worker_claim(${lit(j)}) t`, '', 'service_role'); return r ? JSON.parse(r) : null; },
  reserve: async (j, t, c) => q(`select public.agora_gift_worker_reserve(${lit(j)}, ${t}, ${c})`, '', 'service_role'),
  settle: async (j, rt, rc, t, c, s) => { q(`select public.agora_gift_worker_settle(${lit(j)}, ${rt}, ${rc}, ${t}, ${c}, ${s})`, '', 'service_role'); },
  finish: async (j, k, txt) => q(`select public.agora_gift_worker_finish(${lit(j)}, ${lit(k)}, ${lit(txt)})`, '', 'service_role'),
  fail: async (j, code) => { q(`select public.agora_gift_worker_fail(${lit(j)}, ${lit(code)})`, '', 'service_role'); },
  status: async (j) => q(`select public.agora_gift_worker_status(${lit(j)})`, '', 'service_role'),
};

const brief = q(`select public.agora_gift_new_brief('boutique-worker', ${lit('Boutique fictive de bougies en argile. Ton calme.')}, 'texte')`, B);
function readyJob({ cost = 30000, seconds = 60, calls = 2, tokens = 4000 } = {}) {
  const j = q(`select public.agora_gift_invite(${lit(brief)}, 'a@test.local', 'Script 20 s')`, B);
  q(`select public.agora_gift_consent(${lit(j)}, ${lit(JSON.stringify(CARD))}::jsonb, ${cost}, ${seconds}, ${calls}, ${tokens}, 1)`, A);
  q(`select public.agora_gift_approve_payload(${lit(j)}, ${lit('Bougies fictives en argile, lancement du parfum thé fumé. Vidéo verticale de 20 s.')})`, B);
  return j;
}
const row = (j) => JSON.parse(q(`select row_to_json(t) from (select j.status, j.used_calls, j.used_tokens, j.reserved_tokens, j.used_cost_micro_usd, j.max_cost_micro_usd, j.error_code, (select count(*) from agora_gift.results r where r.job_id = j.id) as results from agora_gift.jobs j where j.id = ${lit(j)}) t`, '', 'admin'));
const mock = (over = {}) => ({ kind: 'simulé', calls: 0, price: (i, o) => i + 5 * o, async complete(a) { this.calls++; this.last = a; return { text: '## Accroche\nUne bougie qui fume avant d’être allumée.\n\n## Script\n1. 0–3 s · allumette\n\n## À vérifier\nDurée de combustion.', inputTokens: 420, outputTokens: 180 }; }, ...over });
const ok = (label) => console.log('  OK  ' + label);

// 1. Résultat véritable persisté, consommation réelle soldée
{
  const j = readyJob(); const p = mock();
  const r = await runJob({ db, jobId: j, providerFor: async (d) => (d === A ? p : null) });
  const s = row(j);
  assert.equal(r.status, 'done'); assert.equal(s.results, 1); assert.equal(s.used_tokens, 600); assert.equal(s.reserved_tokens, 0); assert.equal(s.used_cost_micro_usd, 420 + 900);
  assert.ok(!/Boutique fictive de bougies/.test(p.last.system + p.last.user), 'le brief complet n’est jamais envoyé, seulement les données approuvées');
  assert.equal(q(`select (content like '## Accroche%' and content like '%## À vérifier%')::text from public.agora_gift_result(${lit(r.resultId)})`, B), 'true'); assert.equal(q(`select count(*) from public.agora_gift_result(${lit(r.resultId)})`, A), '0');
  ok('worker : résultat persisté, lisible par B seul, consommation réelle 600 jetons / 1320 µ$');
  // tentative de relance du même job
  const again = await runJob({ db, jobId: j, providerFor: async () => p });
  assert.equal(again.status, 'non_lance'); assert.equal(p.calls, 1); ok('worker : un job terminé ne repart pas');
}
// 2. Sans fournisseur : arrêt, aucun appel, aucun résultat
{
  const j = readyJob();
  const r = await runJob({ db, jobId: j, providerFor: async () => null });
  const s = row(j); assert.equal(r.status, 'failed'); assert.equal(s.error_code, 'sans_fournisseur'); assert.equal(s.used_calls, 0); assert.equal(s.results, 0);
  ok('worker : sans fournisseur du donateur → échec propre, 0 appel, 0 résultat');
}
// 3. Erreur du fournisseur : pire cas compté, arrêt sans nouvel essai
{
  const j = readyJob(); const p = mock({ async complete() { this.calls++; throw new Error('anthropic 529'); } });
  const r = await runJob({ db, jobId: j, providerFor: async () => p });
  const s = row(j); assert.equal(r.status, 'failed'); assert.equal(s.error_code, 'fournisseur'); assert.equal(p.calls, 1); assert.equal(s.results, 0);
  assert.ok(s.used_cost_micro_usd <= s.max_cost_micro_usd);
  ok('worker : erreur fournisseur → 1 seul appel, pire cas compté sous le plafond, 0 résultat');
}
// 4. Révocation pendant l'appel : rien n'est écrit
{
  const j = readyJob(); const p = mock({ async complete(a) { q(`select public.agora_gift_revoke(${lit(j)})`, A); return { text: '## Accroche\nx', inputTokens: 10, outputTokens: 10 }; } });
  const r = await runJob({ db, jobId: j, providerFor: async () => p });
  const s = row(j); assert.equal(s.status, 'revoked'); assert.equal(s.results, 0); assert.equal(r.code, 'arrete_pendant_appel');
  ok('worker : révoqué par A pendant l’appel → aucun résultat écrit');
}
// 5. Temps dépassé : appel interrompu
{
  const j = readyJob({ seconds: 1 }); const p = mock({ complete: ({ signal }) => new Promise((_, rej) => signal.addEventListener('abort', () => rej(new Error('abort')))) });
  const r = await runJob({ db, jobId: j, providerFor: async () => p });
  assert.equal(r.code, 'temps'); assert.equal(row(j).status, 'failed'); ok('worker : plafond de temps → appel coupé, échec');
}
// 6. Plafond de jetons trop bas : aucun appel
{
  const j = readyJob({ tokens: 200 }); const p = mock();
  const r = await runJob({ db, jobId: j, providerFor: async () => p });
  assert.equal(p.calls, 0); assert.equal(r.code, 'plafond_jetons'); ok('worker : plafond de jetons insuffisant → aucun appel');
}
// 7. Plafond de coût trop bas : refus avant appel
{
  const j = readyJob({ cost: 100 }); const p = mock();
  const r = await runJob({ db, jobId: j, providerFor: async () => p });
  assert.equal(p.calls, 0); assert.equal(r.code, 'cout'); ok('worker : plafond de coût insuffisant → aucun appel');
}
console.log('PASS: worker');
