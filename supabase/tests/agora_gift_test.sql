-- Tests de la migration agora_gift sur un Postgres local jetable (aucun serveur distant).
-- Deux identités : B = propriétaire (b000...), A = donateur (a000...), C = tiers (c000...).
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;

create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(u, ''), false); end $$;
create or replace function pg_temp.expect_error(q text, label text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then raise notice 'OK  refus attendu : %', label; return; end;
  raise exception 'ÉCHEC : % aurait dû être refusé', label;
end $$;
create or replace function pg_temp.ok(c boolean, label text) returns void language plpgsql as $$
begin if not c then raise exception 'ÉCHEC : %', label; end if; raise notice 'OK  %', label; end $$;

-- ========== 1. Deux identités et brief immuable ==========
select pg_temp.as_user('b0000000-0000-0000-0000-000000000000');
set role authenticated;
select public.agora_gift_new_brief('boutique-test', 'Boutique fictive de céramiques. Ton direct. Cible : créateurs.', 'voix') as brief1 \gset
reset role;
select pg_temp.ok((select count(*) = 1 from agora_gift.briefs where id = :'brief1' and version = 1 and source = 'voix'), 'brief v1 créé par B (dictée éditée)');
select encode(sha256(convert_to(body, 'UTF8')), 'hex') as brief_hash from agora_gift.briefs where id = :'brief1' \gset

set role authenticated;
select pg_temp.expect_error('select * from agora_gift.briefs', 'lecture directe des tables');
select pg_temp.expect_error($q$select public.agora_gift_invite('$q$ || :'brief1' || $q$', 'b@test.local', 'x')$q$, 'B s''invite lui-même');
select public.agora_gift_invite(:'brief1', 'A@Test.local', 'Script vidéo 20 s pour la boutique') as job1 \gset
select public.agora_gift_invite(:'brief1', 'inconnu@test.local', 'Même réponse pour un compte inconnu') as job_ghost \gset
reset role;
select pg_temp.ok((select donor is null from agora_gift.jobs where id = :'job_ghost'), 'compte inconnu : job invisible, aucune fuite');

-- ========== 2. Ce que voit A : ni brief, ni données ==========
select pg_temp.as_user('a0000000-0000-0000-0000-000000000000');
set role authenticated;
select pg_temp.ok((select count(*) = 1 from public.agora_gift_donor_inbox()), 'A voit uniquement son invitation');
select pg_temp.ok((select row_to_json(t)::text !~ 'céramiques' from public.agora_gift_donor_inbox() t limit 1), 'A ne voit pas le brief');
select pg_temp.ok((select count(*) = 0 from public.agora_gift_owner_jobs()), 'A ne voit pas les jobs de B');
select pg_temp.expect_error($q$select public.agora_gift_approve_payload('$q$ || :'job1' || $q$', 'x')$q$, 'A approuve les données à la place de B');
select pg_temp.expect_error($q$select public.agora_gift_consent('$q$ || :'job1' || $q$', '{"format":"agora.wonq-card","name":"S","tools":["bash"]}', 100000, 60, 3, 3000)$q$, 'fiche avec outils');
select pg_temp.expect_error($q$select public.agora_gift_consent('$q$ || :'job1' || $q$', '{"format":"agora.wonq-card","name":"S"}', 99000000, 60, 3, 3000)$q$, 'plafond de coût au-delà du maximum');
select public.agora_gift_consent(:'job1', '{"format":"agora.wonq-card","version":1,"name":"Scripteur","role":"Scénariste","baseRole":"realisateur"}', 30000, 120, 3, 3000, 2);

-- C (tiers) : rien
select pg_temp.as_user('c0000000-0000-0000-0000-000000000000');
select pg_temp.ok((select count(*) = 0 from public.agora_gift_donor_inbox()) and (select count(*) = 0 from public.agora_gift_owner_jobs()), 'C ne voit rien');
select pg_temp.expect_error($q$select public.agora_gift_revoke('$q$ || :'job1' || $q$')$q$, 'C révoque');

-- ========== 3. Données minimales approuvées par B, secret absent ==========
select pg_temp.as_user('b0000000-0000-0000-0000-000000000000');
select pg_temp.expect_error($q$select public.agora_gift_approve_payload('$q$ || :'job1' || $q$', 'brief + clé sk-ant-api03-ABCDEFGHIJKLMNOP')$q$, 'données contenant une clé');
select pg_temp.expect_error($q$select public.agora_gift_approve_payload('$q$ || :'job1' || $q$', 'contact boss@exemple.fr')$q$, 'données contenant un e-mail');
select public.agora_gift_approve_payload(:'job1', 'Boutique fictive de céramiques. Ton direct. Vidéo verticale de 20 s.');
reset role;
select pg_temp.ok((select status = 'ready' and payload_sha256 is not null from agora_gift.jobs where id = :'job1'), 'job prêt après approbation de B');

-- ========== 4. Worker : seul service_role ==========
set role authenticated;
select pg_temp.expect_error($q$select * from agora_gift.claim('$q$ || :'job1' || $q$')$q$, 'utilisateur appelle le worker');
reset role;
set role service_role;
select pg_temp.ok((select count(*) = 1 from agora_gift.claim(:'job1')), 'claim : un seul worker');
select pg_temp.ok((select count(*) = 0 from agora_gift.claim(:'job1')), 'second claim refusé');
select pg_temp.ok(agora_gift.reserve(:'job1', 1000, 10000) = 'ok', 'réservation 1');
select agora_gift.settle(:'job1', 1000, 10000, 800, 7000, 1.2);
select pg_temp.ok(agora_gift.reserve(:'job1', 5000, 1000) = 'jetons', 'plafond de jetons');
select pg_temp.ok(agora_gift.reserve(:'job1', 1000, 99999) = 'cout', 'plafond de coût');
select agora_gift.finish(:'job1', 'texte', '## Accroche\nUne tasse qui fume...') as result1 \gset
reset role;
select pg_temp.ok((select status = 'done' and used_tokens = 800 and used_cost_micro_usd = 7000 and reserved_tokens = 0 from agora_gift.jobs where id = :'job1'), 'résultat persisté, consommation soldée');

-- A ne lit pas le résultat
select pg_temp.as_user('a0000000-0000-0000-0000-000000000000');
set role authenticated;
select pg_temp.ok((select count(*) = 0 from public.agora_gift_result(:'result1')), 'A ne lit pas le résultat');
select pg_temp.expect_error($q$select public.agora_gift_decide('$q$ || :'result1' || $q$', 'accepted')$q$, 'A décide à la place de B');
select pg_temp.ok((select count(*) = 0 from public.agora_gift_proposal(:'result1')), 'A ne voit aucune proposition');

-- ========== 5. Acceptation idempotente, brief intact, intégration par B seul ==========
select pg_temp.as_user('b0000000-0000-0000-0000-000000000000');
select pg_temp.ok((select count(*) = 1 from public.agora_gift_result(:'result1')), 'B lit son résultat privé');
select public.agora_gift_decide(:'result1', 'accepted') as prop1 \gset
select public.agora_gift_decide(:'result1', 'accepted') as prop1b \gset
select pg_temp.ok(:'prop1' = :'prop1b', 'acceptation idempotente : même proposition');
select pg_temp.expect_error($q$select public.agora_gift_decide('$q$ || :'result1' || $q$', 'refused')$q$, 'changer d''avis après acceptation');
select pg_temp.ok((select count(*) = 1 from public.agora_gift_proposal(:'result1')), 'B lit sa proposition');
select public.agora_gift_edit_proposal(:'prop1', 'Brief révisé sur la copie.');
select public.agora_gift_integrate(:'prop1') as brief2 \gset
select public.agora_gift_integrate(:'prop1') as brief2b \gset
reset role;
select pg_temp.ok(:'brief2' = :'brief2b', 'intégration idempotente');
select pg_temp.ok((select count(*) = 1 from agora_gift.proposals where result_id = :'result1'), 'une seule proposition');
select pg_temp.ok((select encode(sha256(convert_to(body, 'UTF8')), 'hex') = :'brief_hash' from agora_gift.briefs where id = :'brief1'), 'brief d''origine intact');
select pg_temp.ok((select version = 2 and source = 'proposition' from agora_gift.briefs where id = :'brief2'), 'v2 créée par B');
select pg_temp.expect_error($q$update agora_gift.briefs set body = 'x' where id = '$q$ || :'brief1' || $q$'$q$, 'modifier un brief, même en admin');

-- ========== 6. Refus sans mutation ==========
select pg_temp.as_user('b0000000-0000-0000-0000-000000000000');
set role authenticated;
select public.agora_gift_invite(:'brief1', 'a@test.local', 'Deuxième script') as job2 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000000');
select public.agora_gift_consent(:'job2', '{"format":"agora.wonq-card","name":"Scripteur"}', 30000, 120, 2, 3000, 1);
select pg_temp.as_user('b0000000-0000-0000-0000-000000000000');
select public.agora_gift_approve_payload(:'job2', 'Données minimales.');
reset role;
set role service_role;
select count(*) from agora_gift.claim(:'job2') \gset
select agora_gift.reserve(:'job2', 500, 5000) as r \gset
select agora_gift.finish(:'job2', 'patch', '--- a/x\n+++ b/x') as result2 \gset
reset role;
create temp table snap as select (select string_agg(id::text || version || md5(body), ',' order by id) from agora_gift.briefs) b,
  (select string_agg(id::text || status, ',' order by id) from agora_gift.proposals) p;
select pg_temp.as_user('b0000000-0000-0000-0000-000000000000');
set role authenticated;
select public.agora_gift_decide(:'result2', 'refused');
select public.agora_gift_decide(:'result2', 'refused');
reset role;
select pg_temp.ok((select b = (select string_agg(id::text || version || md5(body), ',' order by id) from agora_gift.briefs)
                       and p = (select string_agg(id::text || status, ',' order by id) from agora_gift.proposals) from snap), 'refus (deux fois) : briefs et propositions inchangés');

-- ========== 7. Révocation et expiration ==========
select pg_temp.as_user('b0000000-0000-0000-0000-000000000000');
set role authenticated;
select public.agora_gift_invite(:'brief1', 'a@test.local', 'Troisième') as job3 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000000');
select public.agora_gift_consent(:'job3', '{"format":"agora.wonq-card","name":"Scripteur"}', 30000, 120, 3, 3000, 1);
select pg_temp.as_user('b0000000-0000-0000-0000-000000000000');
select public.agora_gift_approve_payload(:'job3', 'Données minimales.');
reset role;
set role service_role;
select count(*) from agora_gift.claim(:'job3') \gset
select pg_temp.ok(agora_gift.reserve(:'job3', 500, 5000) = 'ok', 'job 3 en cours');
reset role;
select pg_temp.as_user('a0000000-0000-0000-0000-000000000000');
set role authenticated;
select public.agora_gift_revoke(:'job3');
reset role;
set role service_role;
select pg_temp.ok(agora_gift.reserve(:'job3', 500, 5000) = 'revoked', 'révoqué par A : plus aucun appel');
select pg_temp.expect_error($q$select agora_gift.finish('$q$ || :'job3' || $q$', 'texte', 'trop tard')$q$, 'écrire un résultat après révocation');
reset role;
select pg_temp.ok((select count(*) = 0 from agora_gift.results where job_id = :'job3'), 'aucun résultat pour le job révoqué');

update agora_gift.jobs set status = 'ready', revoked_at = null, expires_at = now() - interval '1 second' where id = :'job_ghost';
set role service_role;
select pg_temp.ok((select count(*) = 0 from agora_gift.claim(:'job_ghost')), 'job expiré non lancé');
reset role;
select pg_temp.ok((select status = 'expired' from agora_gift.jobs where id = :'job_ghost'), 'statut expired');

-- ========== 8. Arrêt en erreur ==========
select pg_temp.as_user('b0000000-0000-0000-0000-000000000000');
set role authenticated;
select public.agora_gift_invite(:'brief1', 'a@test.local', 'Quatrième') as job4 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000000');
select public.agora_gift_consent(:'job4', '{"format":"agora.wonq-card","name":"Scripteur"}', 30000, 120, 3, 3000, 1);
select pg_temp.as_user('b0000000-0000-0000-0000-000000000000');
select public.agora_gift_approve_payload(:'job4', 'Données minimales.');
reset role;
set role service_role;
select count(*) from agora_gift.claim(:'job4') \gset
select agora_gift.fail(:'job4', 'fournisseur_429');
select pg_temp.ok(agora_gift.reserve(:'job4', 100, 100) = 'failed', 'après erreur : arrêt, pas de nouvel essai');
reset role;

-- Préparation du test de concurrence : job5 prêt, 3 appels max, 3000 jetons, 30000 µ$.
select pg_temp.as_user('b0000000-0000-0000-0000-000000000000');
set role authenticated;
select public.agora_gift_invite(:'brief1', 'a@test.local', 'Concurrence') as job5 \gset
select pg_temp.as_user('a0000000-0000-0000-0000-000000000000');
select public.agora_gift_consent(:'job5', '{"format":"agora.wonq-card","name":"Scripteur"}', 30000, 120, 3, 3000, 1);
select pg_temp.as_user('b0000000-0000-0000-0000-000000000000');
select public.agora_gift_approve_payload(:'job5', 'Données minimales.');
reset role;
set role service_role;
select count(*) from agora_gift.claim(:'job5') \gset
reset role;
\pset tuples_only on
\pset format unaligned
\o /tmp/agora_gift_job5
select :'job5';
\o
