-- AGORA · relais entre deux Wonqs. Fichier de migration NON appliqué en production.
-- Trois autorisations séparées :
--   1. identité AGORA       = auth.users (connexion normale) ;
--   2. liaison GitHub       = auth.identities provider 'github' (écran officiel GitHub via linkIdentity) ;
--   3. accès à UN dépôt     = agora_relay.grants : proposé par le propriétaire, consenti par l'ami,
--                             invitation GitHub envoyée ensuite par le serveur, sur clic explicite du propriétaire.
-- Mode claude-code : l'ami travaille dans son propre Claude Code et remet une PR (nécessite un accès dépôt).
-- Mode agora-api   : un job de don (agora_gift) avec plafonds ; le donateur n'obtient AUCUN accès dépôt.
-- Aucun lien avec agora_loans.

create schema if not exists agora_relay;
revoke all on schema agora_relay from public;

create table agora_relay.grants (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null,
  friend uuid not null,
  repo_full_name text not null check (repo_full_name ~ '^[A-Za-z0-9-]+/[A-Za-z0-9._-]+$'),
  friend_github_login text not null,
  status text not null default 'proposed' check (status in ('proposed', 'consented', 'invited', 'revoked')),
  owner_invite_clicked_at timestamptz, friend_consented_at timestamptz, invited_at timestamptz, revoked_at timestamptz,
  created_at timestamptz not null default now(),
  check (owner <> friend)
);
create unique index grants_one_active on agora_relay.grants(owner, friend, repo_full_name) where status <> 'revoked';

create table agora_relay.relays (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null,
  friend uuid not null,
  mode text not null check (mode in ('claude-code', 'agora-api')),
  grant_id uuid references agora_relay.grants(id),
  gift_job_id uuid,
  checkpoint jsonb not null,
  checkpoint_sha256 text not null,
  base_sha text not null check (base_sha ~ '^[0-9a-f]{40}$'),
  status text not null default 'open' check (status in ('open', 'accepted', 'refused', 'revoked')),
  created_at timestamptz not null default now(),
  check ((mode = 'claude-code' and grant_id is not null and gift_job_id is null) or (mode = 'agora-api' and grant_id is null and gift_job_id is not null))
);

create table agora_relay.attempts (
  id uuid primary key default gen_random_uuid(),
  relay_id uuid not null references agora_relay.relays(id),
  n int not null,
  status text not null default 'authorized' check (status in ('authorized', 'submitted', 'accepted', 'refused', 'superseded')),
  authorized_at timestamptz not null default now(),
  pr_number int, head_sha text, base_verified boolean, submitted_at timestamptz,
  merge_requested_at timestamptz, merged_sha text, decided_at timestamptz,
  unique (relay_id, n)
);

alter table agora_relay.grants enable row level security;
alter table agora_relay.relays enable row level security;
alter table agora_relay.attempts enable row level security;
revoke all on all tables in schema agora_relay from public;

create or replace function agora_relay.github_login(u uuid) returns text language sql stable security definer set search_path = auth, pg_temp as $$
  select coalesce(identity_data->>'user_name', identity_data->>'preferred_username') from auth.identities where user_id = u and provider = 'github' limit 1
$$;

-- ---------- 3. accès à un dépôt ----------
create or replace function public.agora_relay_propose_grant(p_friend_email text, p_repo text)
returns uuid language plpgsql security definer set search_path = agora_relay, pg_temp as $$
declare u uuid := auth.uid(); f uuid; gl text; gid uuid;
begin
  if u is null then raise exception 'connexion requise' using errcode = '28000'; end if;
  if agora_relay.github_login(u) is null then raise exception 'reliez d''abord votre GitHub'; end if;
  select id into f from auth.users where lower(email) = lower(trim(p_friend_email));
  if f is null or f = u then raise exception 'invitation impossible'; end if;   -- même message que le compte existe ou non
  gl := agora_relay.github_login(f);
  if gl is null then raise exception 'invitation impossible'; end if;          -- l'ami n'a pas relié GitHub : pas d'accès dépôt
  insert into grants(owner, friend, repo_full_name, friend_github_login) values (u, f, p_repo, gl) returning id into gid;
  return gid;
end $$;

create or replace function public.agora_relay_consent_grant(p_grant uuid)
returns void language plpgsql security definer set search_path = agora_relay, pg_temp as $$
begin
  update grants set status = 'consented', friend_consented_at = now()
   where id = p_grant and friend = auth.uid() and status = 'proposed' and friend_github_login = agora_relay.github_login(auth.uid());
  if not found then raise exception 'consentement impossible' using errcode = '42501'; end if;
end $$;

-- Clic explicite du propriétaire ; l'appel GitHub est fait ensuite par le serveur avec le jeton du propriétaire.
create or replace function public.agora_relay_request_invite(p_grant uuid)
returns text language plpgsql security definer set search_path = agora_relay, pg_temp as $$
declare g grants%rowtype;
begin
  update grants set owner_invite_clicked_at = now() where id = p_grant and owner = auth.uid() and status = 'consented' returning * into g;
  if not found then raise exception 'invitation impossible : l''ami doit d''abord consentir' using errcode = '42501'; end if;
  return g.friend_github_login;
end $$;

create or replace function agora_relay.mark_invited(p_grant uuid) returns void language plpgsql security definer set search_path = agora_relay, pg_temp as $$
begin
  update grants set status = 'invited', invited_at = now() where id = p_grant and status = 'consented' and owner_invite_clicked_at is not null;
  if not found then raise exception 'état invalide'; end if;
end $$;

create or replace function public.agora_relay_revoke_grant(p_grant uuid)
returns void language plpgsql security definer set search_path = agora_relay, pg_temp as $$
begin
  update grants set status = 'revoked', revoked_at = now() where id = p_grant and (owner = auth.uid() or friend = auth.uid()) and status <> 'revoked';
  if not found then raise exception 'révocation impossible' using errcode = '42501'; end if;
  update relays set status = 'revoked' where grant_id = p_grant and status = 'open';
end $$;

-- ---------- reprise ----------
create or replace function public.agora_relay_create(p_mode text, p_ref uuid, p_checkpoint jsonb)
returns uuid language plpgsql security definer set search_path = agora_relay, pg_temp as $$
declare u uuid := auth.uid(); g grants%rowtype; f uuid; rid uuid; sha text;
begin
  if p_checkpoint->>'format' <> 'agora.relay-checkpoint' or p_checkpoint->'approval' is null
     or exists (select 1 from jsonb_object_keys(p_checkpoint) k where k not in ('format','version','approval','repo','brief','constraints','design','lastVerifiedStep','nextAction','files','tests','profile','mode'))
     or agora_gift.has_secret(p_checkpoint::text) then raise exception 'point de reprise refusé'; end if;
  sha := p_checkpoint->'repo'->>'sha';
  if p_mode = 'claude-code' then
    select * into g from grants where id = p_ref and owner = u and status = 'invited';
    if not found then raise exception 'accès dépôt non établi' using errcode = '42501'; end if;
    if p_checkpoint->'repo'->>'fullName' <> g.repo_full_name or (p_checkpoint->'repo'->>'private')::boolean is not true then raise exception 'dépôt du point de reprise différent ou public'; end if;
    insert into relays(owner, friend, mode, grant_id, checkpoint, checkpoint_sha256, base_sha)
      values (u, g.friend, p_mode, g.id, p_checkpoint, encode(sha256(convert_to(p_checkpoint::text, 'UTF8')), 'hex'), sha) returning id into rid;
  elsif p_mode = 'agora-api' then
    select donor into f from agora_gift.jobs where id = p_ref and owner = u and donor is not null;
    if f is null then raise exception 'job de don introuvable' using errcode = '42501'; end if;
    insert into relays(owner, friend, mode, gift_job_id, checkpoint, checkpoint_sha256, base_sha)
      values (u, f, p_mode, p_ref, p_checkpoint, encode(sha256(convert_to(p_checkpoint::text, 'UTF8')), 'hex'), sha) returning id into rid;
  else raise exception 'mode inconnu'; end if;
  return rid;
end $$;

-- Ce que voit l'ami : le point de reprise approuvé, pas le brief ni l'historique (qui ne sont pas en base ici).
create or replace function public.agora_relay_for_friend()
returns table(id uuid, mode text, status text, checkpoint jsonb, attempts int)
language sql security definer set search_path = agora_relay, pg_temp as $$
  select r.id, r.mode, r.status, case when r.mode = 'claude-code' then r.checkpoint else null end,
         (select count(*)::int from attempts a where a.relay_id = r.id)
    from relays r where r.friend = auth.uid() and r.status = 'open'
$$;

-- Chaque tentative exige une nouvelle autorisation nominative de l'ami.
create or replace function public.agora_relay_authorize_attempt(p_relay uuid)
returns int language plpgsql security definer set search_path = agora_relay, pg_temp as $$
declare r relays%rowtype; n int;
begin
  select * into r from relays where id = p_relay and friend = auth.uid() and status = 'open' and mode = 'claude-code' for update;
  if not found then raise exception 'autorisation impossible' using errcode = '42501'; end if;
  if exists (select 1 from attempts where relay_id = r.id and status in ('authorized', 'submitted')) then raise exception 'une tentative est déjà en cours'; end if;
  if not exists (select 1 from grants where id = r.grant_id and status = 'invited') then raise exception 'accès dépôt révoqué'; end if;
  select coalesce(max(a.n), 0) + 1 into n from attempts a where a.relay_id = r.id;
  insert into attempts(relay_id, n) values (r.id, n);
  return n;
end $$;

-- Remise : appelée par le serveur APRÈS vérification GitHub (auteur = login relié de l'ami, base = SHA exact).
create or replace function agora_relay.record_submission(p_relay uuid, p_n int, p_pr int, p_head text, p_author text, p_base_verified boolean)
returns void language plpgsql security definer set search_path = agora_relay, pg_temp as $$
declare r relays%rowtype;
begin
  select * into r from relays where id = p_relay;
  if not p_base_verified then raise exception 'la PR ne part pas du SHA exact'; end if;
  if lower(p_author) <> lower(agora_relay.github_login(r.friend)) then raise exception 'auteur de la PR différent de l''ami autorisé'; end if;
  update attempts set status = 'submitted', pr_number = p_pr, head_sha = p_head, base_verified = true, submitted_at = now()
   where relay_id = p_relay and n = p_n and status = 'authorized';
  if not found then raise exception 'aucune tentative autorisée'; end if;
end $$;

-- Décisions du propriétaire. Accepter demande un merge explicite (exécuté ensuite par le serveur, verrouillé sur head_sha).
create or replace function public.agora_relay_decide(p_relay uuid, p_decision text)
returns text language plpgsql security definer set search_path = agora_relay, pg_temp as $$
declare r relays%rowtype; a attempts%rowtype; target text;
begin
  target := case p_decision when 'accept' then 'accepted' when 'refuse' then 'refused' when 'revise' then 'superseded' end;
  if target is null then raise exception 'décision inconnue'; end if;
  select * into r from relays where id = p_relay and owner = auth.uid() for update;
  if not found then raise exception 'décision impossible' using errcode = '42501'; end if;
  select * into a from attempts where relay_id = r.id order by n desc limit 1 for update;
  if not found then raise exception 'aucune tentative'; end if;
  if a.status = target then return a.head_sha; end if;                -- idempotent
  if a.status <> 'submitted' then raise exception 'tentative %', a.status; end if;
  update attempts set status = target, decided_at = now(), merge_requested_at = case when target = 'accepted' then now() end where id = a.id;
  if target = 'accepted' then update relays set status = 'accepted' where id = r.id; end if;
  if target = 'refused' then update relays set status = 'refused' where id = r.id; end if;
  return a.head_sha;
end $$;

create or replace function agora_relay.record_merge(p_relay uuid, p_merged_sha text) returns void language plpgsql security definer set search_path = agora_relay, pg_temp as $$
begin
  update attempts set merged_sha = p_merged_sha where relay_id = p_relay and status = 'accepted' and merged_sha is null;
end $$;

revoke all on all functions in schema agora_relay from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage on schema agora_relay to service_role;
    grant execute on function agora_relay.mark_invited(uuid), agora_relay.record_submission(uuid,int,int,text,text,boolean), agora_relay.record_merge(uuid,text), agora_relay.github_login(uuid) to service_role;
  end if;
end $$;
revoke execute on function public.agora_relay_propose_grant(text,text), public.agora_relay_consent_grant(uuid), public.agora_relay_request_invite(uuid),
  public.agora_relay_revoke_grant(uuid), public.agora_relay_create(text,uuid,jsonb), public.agora_relay_for_friend(), public.agora_relay_authorize_attempt(uuid),
  public.agora_relay_decide(uuid,text) from public, anon;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant execute on function public.agora_relay_propose_grant(text,text), public.agora_relay_consent_grant(uuid), public.agora_relay_request_invite(uuid),
      public.agora_relay_revoke_grant(uuid), public.agora_relay_create(text,uuid,jsonb), public.agora_relay_for_friend(), public.agora_relay_authorize_attempt(uuid),
      public.agora_relay_decide(uuid,text) to authenticated;
  end if;
end $$;
