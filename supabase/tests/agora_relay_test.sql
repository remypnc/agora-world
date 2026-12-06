-- Tests agora_relay (Postgres local, après agora_gift). B = propriétaire, A = ami, C = tiers sans GitHub.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;
create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$ begin perform set_config('request.jwt.claim.sub', coalesce(u, ''), false); end $$;
create or replace function pg_temp.expect_error(q text, label text) returns void language plpgsql as $$
begin begin execute q; exception when others then raise notice 'OK  refus attendu : %', label; return; end; raise exception 'ÉCHEC : % aurait dû être refusé', label; end $$;
create or replace function pg_temp.ok(c boolean, label text) returns void language plpgsql as $$
begin if not c then raise exception 'ÉCHEC : %', label; end if; raise notice 'OK  %', label; end $$;

\set B 'b0000000-0000-0000-0000-000000000000'
\set A 'a0000000-0000-0000-0000-000000000000'
\set C 'c0000000-0000-0000-0000-000000000000'
\set CP '{"format":"agora.relay-checkpoint","version":1,"approval":{"by":"b","sha256":"x"},"repo":{"fullName":"proprio/agora-relais-test","private":true,"branch":"main","sha":"1111111111111111111111111111111111111111"},"brief":{"project":"p","version":1,"sha256":"2222222222222222222222222222222222222222222222222222222222222222"},"lastVerifiedStep":{"label":"x","evidence":"node --test"},"nextAction":"y","tests":[{"name":"t","status":"passed"}],"profile":{"id":"developpeur-web","version":1},"mode":"claude-code"}'

-- 1. Identité AGORA sans GitHub : aucun accès dépôt possible
select pg_temp.as_user(:'B'); set role authenticated;
select pg_temp.expect_error($q$select public.agora_relay_propose_grant('a@test.local', 'proprio/agora-relais-test')$q$, 'propriétaire sans GitHub relié');
reset role;
insert into auth.identities(user_id, provider, identity_data) values (:'B', 'github', '{"user_name":"proprio"}');
select pg_temp.as_user(:'B'); set role authenticated;
select pg_temp.expect_error($q$select public.agora_relay_propose_grant('a@test.local', 'proprio/agora-relais-test')$q$, 'ami sans GitHub relié');
select pg_temp.expect_error($q$select public.agora_relay_propose_grant('c@test.local', 'proprio/agora-relais-test')$q$, 'tiers sans GitHub relié');
reset role;
insert into auth.identities(user_id, provider, identity_data) values (:'A', 'github', '{"user_name":"lina-test"}');

-- 2. Accès dépôt : proposé par B, consenti par A, invitation sur clic explicite de B
select pg_temp.as_user(:'B'); set role authenticated;
select public.agora_relay_propose_grant('A@test.local', 'proprio/agora-relais-test') as g1 \gset
select pg_temp.expect_error($q$select public.agora_relay_request_invite('$q$ || :'g1' || $q$')$q$, 'invitation avant consentement de l''ami');
select pg_temp.expect_error($q$select public.agora_relay_create('claude-code', '$q$ || :'g1' || $q$', '$q$ || :'CP' || $q$')$q$, 'reprise sans accès dépôt établi');
select pg_temp.as_user(:'C');
select pg_temp.expect_error($q$select public.agora_relay_consent_grant('$q$ || :'g1' || $q$')$q$, 'tiers consent à la place de l''ami');
select pg_temp.as_user(:'A');
select public.agora_relay_consent_grant(:'g1');
select pg_temp.as_user(:'B');
select pg_temp.ok(public.agora_relay_request_invite(:'g1') = 'lina-test', 'B clique Inviter : login GitHub nominatif');
reset role; set role service_role;
select agora_relay.mark_invited(:'g1');
reset role;

-- 3. Reprise en mode Claude Code
select pg_temp.as_user(:'B'); set role authenticated;
select pg_temp.expect_error($q$select public.agora_relay_create('claude-code', '$q$ || :'g1' || $q$', '$q$ || replace(:'CP', '"private":true', '"private":false') || $q$')$q$, 'point de reprise sur dépôt public');
select pg_temp.expect_error($q$select public.agora_relay_create('claude-code', '$q$ || :'g1' || $q$', '$q$ || replace(:'CP', '"nextAction":"y"', '"nextAction":"y","history":[]') || $q$')$q$, 'point de reprise avec historique');
select pg_temp.expect_error($q$select public.agora_relay_create('claude-code', '$q$ || :'g1' || $q$', '$q$ || replace(:'CP', '"y"', '"clé sk-ant-api03-ABCDEFGHIJKLMNOP"') || $q$')$q$, 'point de reprise avec secret');
select public.agora_relay_create('claude-code', :'g1', :'CP') as r1 \gset
select pg_temp.expect_error($q$select public.agora_relay_authorize_attempt('$q$ || :'r1' || $q$')$q$, 'B autorise à la place de A');
select pg_temp.as_user(:'A');
select pg_temp.ok((select count(*) = 1 and bool_and(checkpoint->'repo'->>'sha' = '1111111111111111111111111111111111111111') from public.agora_relay_for_friend()), 'A lit le point de reprise approuvé');
select pg_temp.ok(public.agora_relay_authorize_attempt(:'r1') = 1, 'A autorise la tentative 1');
select pg_temp.expect_error($q$select public.agora_relay_authorize_attempt('$q$ || :'r1' || $q$')$q$, 'deux tentatives en parallèle');
reset role; set role service_role;
select pg_temp.expect_error($q$select agora_relay.record_submission('$q$ || :'r1' || $q$', 1, 7, 'h1', 'lina-test', false)$q$, 'PR hors SHA exact');
select pg_temp.expect_error($q$select agora_relay.record_submission('$q$ || :'r1' || $q$', 1, 7, 'h1', 'quelquun', true)$q$, 'PR d''un autre compte GitHub');
select agora_relay.record_submission(:'r1', 1, 7, 'h1', 'Lina-Test', true);
reset role;

-- 4. Décisions : nouvelle version → nouvelle autorisation ; refuser ; accepter idempotent
select pg_temp.as_user(:'A'); set role authenticated;
select pg_temp.expect_error($q$select public.agora_relay_decide('$q$ || :'r1' || $q$', 'accept')$q$, 'A décide');
select pg_temp.as_user(:'B');
select public.agora_relay_decide(:'r1', 'revise');
select public.agora_relay_decide(:'r1', 'revise');
reset role; set role service_role;
select pg_temp.expect_error($q$select agora_relay.record_submission('$q$ || :'r1' || $q$', 1, 8, 'h2', 'lina-test', true)$q$, 'remise sans nouvelle autorisation');
reset role;
select pg_temp.as_user(:'A'); set role authenticated;
select pg_temp.ok(public.agora_relay_authorize_attempt(:'r1') = 2, 'nouvelle autorisation : tentative 2');
reset role; set role service_role;
select agora_relay.record_submission(:'r1', 2, 8, 'h2', 'lina-test', true);
reset role;
select pg_temp.as_user(:'B'); set role authenticated;
select pg_temp.ok(public.agora_relay_decide(:'r1', 'accept') = 'h2', 'accepter : merge demandé sur la tête remise');
select pg_temp.ok(public.agora_relay_decide(:'r1', 'accept') = 'h2', 'accepter deux fois : idempotent');
select pg_temp.expect_error($q$select public.agora_relay_decide('$q$ || :'r1' || $q$', 'refuse')$q$, 'refuser après acceptation');
reset role;
select pg_temp.ok((select count(*) = 1 from agora_relay.attempts where relay_id = :'r1' and status = 'accepted'), 'une seule tentative acceptée');

-- 5. Révocation de l'accès dépôt : la reprise se ferme, plus de tentative
select pg_temp.as_user(:'B'); set role authenticated;
select public.agora_relay_propose_grant('a@test.local', 'proprio/autre-depot') as g2 \gset
select pg_temp.as_user(:'A'); select public.agora_relay_consent_grant(:'g2');
select pg_temp.as_user(:'B'); select public.agora_relay_request_invite(:'g2');
reset role; set role service_role; select agora_relay.mark_invited(:'g2'); reset role;
select pg_temp.as_user(:'B'); set role authenticated;
select public.agora_relay_create('claude-code', :'g2', replace(:'CP', 'agora-relais-test', 'autre-depot')::jsonb) as r2 \gset
select pg_temp.as_user(:'A'); select public.agora_relay_revoke_grant(:'g2');
select pg_temp.expect_error($q$select public.agora_relay_authorize_attempt('$q$ || :'r2' || $q$')$q$, 'tentative après révocation');
reset role;
select pg_temp.ok((select status = 'revoked' from agora_relay.relays where id = :'r2'), 'reprise révoquée avec l''accès');

-- 6. Mode Agora : don plafonné, AUCUN accès dépôt pour le donateur
select pg_temp.as_user(:'B'); set role authenticated;
select public.agora_gift_new_brief('relais-api', 'Brief fictif.', 'texte') as rb \gset
select public.agora_gift_invite(:'rb', 'a@test.local', 'Reprise en mode Agora') as rj \gset
select public.agora_relay_create('agora-api', :'rj', replace(:'CP', '"mode":"claude-code"', '"mode":"agora-api"')::jsonb) as r3 \gset
reset role;
select pg_temp.ok((select grant_id is null and gift_job_id is not null from agora_relay.relays where id = :'r3'), 'mode Agora : aucun accès dépôt créé');
select pg_temp.ok((select count(*) = 0 from agora_relay.grants where friend = :'A' and repo_full_name like '%relais-api%'), 'mode Agora : aucun droit GitHub');
select pg_temp.as_user(:'A'); set role authenticated;
select pg_temp.ok((select checkpoint is null from public.agora_relay_for_friend() where id = :'r3'), 'mode Agora : le donateur ne lit pas le point de reprise');
select pg_temp.expect_error($q$select public.agora_relay_authorize_attempt('$q$ || :'r3' || $q$')$q$, 'mode Agora : pas de PR du donateur');
reset role;
select pg_temp.as_user(:'C'); set role authenticated;
select pg_temp.ok((select count(*) = 0 from public.agora_relay_for_friend()), 'C ne voit aucune reprise');
reset role;
