-- AGORA · don de travail (V1, texte). Fichier de migration NON appliqué en production.
-- A (donateur) autorise son Wonq pour UNE tâche du projet de B, avec un budget strict.
-- Le projet, le brief versionné et le résultat appartiennent à B. A ne voit ni le brief,
-- ni les données envoyées, ni le résultat, ni l'historique : seulement l'état et la consommation.
-- Aucun lien avec agora_loans ni avec le mode prêt existant.
--
-- Accès : les tables vivent dans le schéma privé agora_gift (non exposé par l'API).
-- Les utilisateurs passent uniquement par les fonctions public.agora_gift_* (security definer),
-- le worker uniquement par les fonctions réservées à service_role.

create schema if not exists agora_gift;
revoke all on schema agora_gift from public;

-- Plafonds durs, quels que soient les choix du donateur.
create or replace function agora_gift.hard_caps() returns jsonb language sql immutable as
$$ select '{"cost_micro_usd":2000000,"seconds":300,"calls":5,"tokens":20000,"days":7}'::jsonb $$;

create table agora_gift.briefs (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null,
  project_ref text not null check (length(project_ref) between 1 and 80),
  version int not null check (version > 0),
  body text not null check (length(body) between 1 and 8000),
  source text not null default 'texte' check (source in ('texte', 'voix', 'proposition')),
  created_at timestamptz not null default now(),
  unique (owner, project_ref, version)
);

create table agora_gift.jobs (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null,                       -- B
  donor uuid,                                -- A (résolu à l'invitation ; null = compte inconnu, job invisible)
  brief_id uuid not null references agora_gift.briefs(id),
  title text not null check (length(title) between 1 and 120),   -- seul texte de B visible par A
  role_wanted text not null default 'scripteur' check (role_wanted in ('scripteur')),
  status text not null default 'invited' check (status in ('invited','declined','consented','ready','running','done','failed','revoked','expired')),
  card jsonb,                                -- fiche du Wonq de A (métier seulement)
  max_cost_micro_usd bigint, max_seconds int, max_calls int, max_tokens int,
  used_cost_micro_usd bigint not null default 0, used_seconds numeric not null default 0,
  used_calls int not null default 0, used_tokens int not null default 0,
  reserved_cost_micro_usd bigint not null default 0, reserved_tokens int not null default 0,
  payload text,                              -- données minimales approuvées par B
  payload_sha256 text,
  started_at timestamptz, expires_at timestamptz,
  consented_at timestamptz, approved_at timestamptz, finished_at timestamptz, revoked_at timestamptz,
  revoked_by uuid, error_code text,
  created_at timestamptz not null default now(),
  check (owner <> donor),
  check (used_calls <= coalesce(max_calls, 0) and used_tokens + reserved_tokens <= coalesce(max_tokens, 0)
         and used_cost_micro_usd + reserved_cost_micro_usd <= coalesce(max_cost_micro_usd, 0))
);

create table agora_gift.results (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null unique references agora_gift.jobs(id),
  owner uuid not null,                       -- B
  kind text not null check (kind in ('texte', 'patch')),
  content text not null check (length(content) between 1 and 60000),
  decision text check (decision in ('accepted', 'refused')),
  decided_at timestamptz,
  created_at timestamptz not null default now()
);

create table agora_gift.proposals (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null,
  result_id uuid not null unique references agora_gift.results(id),
  base_brief_id uuid not null references agora_gift.briefs(id),
  body text not null check (length(body) between 1 and 8000),   -- copie révisable, jamais le brief d'origine
  status text not null default 'draft' check (status in ('draft', 'integrated')),
  integrated_brief_id uuid references agora_gift.briefs(id),
  updated_at timestamptz not null default now()
);

alter table agora_gift.briefs enable row level security;
alter table agora_gift.jobs enable row level security;
alter table agora_gift.results enable row level security;
alter table agora_gift.proposals enable row level security;
revoke all on all tables in schema agora_gift from public;

-- Le brief d'origine reste intact : aucune modification ni suppression, même par le propriétaire.
create or replace function agora_gift.no_mutation() returns trigger language plpgsql as
$$ begin raise exception 'brief immuable' using errcode = '42501'; end $$;
create trigger briefs_immutable before update or delete on agora_gift.briefs
  for each row execute function agora_gift.no_mutation();

create or replace function agora_gift.me() returns uuid language sql stable as
$$ select auth.uid() $$;

create or replace function agora_gift.has_secret(t text) returns boolean language sql immutable as $$
  select t ~* '(sk-ant-[a-z0-9_-]{8,}|sk-[a-z0-9_-]{16,}|(rk|pk|sk)_(live|test)_[a-z0-9]{8,}|whsec_[a-z0-9]{8,}|gh[pousr]_[a-z0-9]{20,}|github_pat_|sb_secret_|eyJ[a-z0-9_-]{8,}\.[a-z0-9_-]{8,}\.|AKIA[0-9A-Z]{16}|AIza[0-9a-z_-]{30,}|hf_[a-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY|[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})'
$$;

-- ---------- côté B (propriétaire du projet) ----------
create or replace function public.agora_gift_new_brief(p_project text, p_body text, p_source text default 'texte')
returns uuid language plpgsql security definer set search_path = agora_gift, pg_temp as $$
declare v int; i uuid; u uuid := agora_gift.me();
begin
  if u is null then raise exception 'connexion requise' using errcode = '28000'; end if;
  if p_source not in ('texte', 'voix') then raise exception 'source invalide'; end if;
  perform pg_advisory_xact_lock(hashtext(u::text || p_project));
  select coalesce(max(version), 0) + 1 into v from briefs where owner = u and project_ref = p_project;
  insert into briefs(owner, project_ref, version, body, source) values (u, p_project, v, p_body, p_source) returning id into i;
  return i;
end $$;

-- Invitation nominative par e-mail. Réponse identique que le compte existe ou non. Aucun message n'est envoyé.
create or replace function public.agora_gift_invite(p_brief uuid, p_donor_email text, p_title text)
returns uuid language plpgsql security definer set search_path = agora_gift, pg_temp as $$
declare u uuid := agora_gift.me(); d uuid; j uuid;
begin
  if not exists (select 1 from briefs where id = p_brief and owner = u) then raise exception 'brief introuvable' using errcode = '42501'; end if;
  if has_secret(p_title) then raise exception 'titre : retirez les e-mails et secrets'; end if;
  select id into d from auth.users where lower(email) = lower(trim(p_donor_email)) limit 1;
  if d = u then raise exception 'on ne s''invite pas soi-même'; end if;
  insert into jobs(owner, donor, brief_id, title) values (u, d, p_brief, p_title) returning id into j;
  return j;
end $$;

-- B approuve explicitement les seules données remises au worker (copie, jamais le brief lui-même).
create or replace function public.agora_gift_approve_payload(p_job uuid, p_payload text)
returns void language plpgsql security definer set search_path = agora_gift, pg_temp as $$
declare u uuid := agora_gift.me();
begin
  if length(coalesce(p_payload, '')) not between 1 and 6000 then raise exception 'données : 1 à 6000 caractères'; end if;
  if has_secret(p_payload) then raise exception 'données : retirez les e-mails, clés et secrets'; end if;
  update jobs set payload = p_payload, payload_sha256 = encode(sha256(convert_to(p_payload, 'UTF8')), 'hex'), approved_at = now(), status = 'ready'
   where id = p_job and owner = u and status = 'consented' and expires_at > now();
  if not found then raise exception 'approbation impossible dans cet état' using errcode = '42501'; end if;
end $$;

create or replace function public.agora_gift_owner_jobs()
returns table(id uuid, title text, status text, donor_known boolean, brief_version int, max_cost_micro_usd bigint, used_cost_micro_usd bigint,
              used_calls int, max_calls int, used_tokens int, max_tokens int, expires_at timestamptz, error_code text, result_id uuid, decision text)
language sql security definer set search_path = agora_gift, pg_temp as $$
  select j.id, j.title, j.status, j.donor is not null, b.version, j.max_cost_micro_usd, j.used_cost_micro_usd,
         j.used_calls, j.max_calls, j.used_tokens, j.max_tokens, j.expires_at, j.error_code, r.id, r.decision
    from jobs j join briefs b on b.id = j.brief_id left join results r on r.job_id = j.id
   where j.owner = agora_gift.me() order by j.created_at desc
$$;

create or replace function public.agora_gift_result(p_result uuid)
returns table(id uuid, job_id uuid, kind text, content text, decision text, created_at timestamptz)
language sql security definer set search_path = agora_gift, pg_temp as $$
  select id, job_id, kind, content, decision, created_at from results where id = p_result and owner = agora_gift.me()
$$;

-- Accepter ou refuser, de façon idempotente. Refuser ne modifie rien d'autre.
-- Accepter crée UNE proposition (copie du brief + résultat), jamais une modification du brief.
create or replace function public.agora_gift_decide(p_result uuid, p_decision text)
returns uuid language plpgsql security definer set search_path = agora_gift, pg_temp as $$
declare u uuid := agora_gift.me(); r results%rowtype; b briefs%rowtype; pid uuid;
begin
  if p_decision not in ('accepted', 'refused') then raise exception 'décision invalide'; end if;
  select * into r from results where id = p_result and owner = u for update;
  if not found then raise exception 'résultat introuvable' using errcode = '42501'; end if;
  if r.decision is not null and r.decision <> p_decision then raise exception 'décision déjà prise : %', r.decision; end if;
  if r.decision is null then update results set decision = p_decision, decided_at = now() where id = r.id; end if;
  if p_decision = 'accepted' then
    select bb.* into b from briefs bb join jobs j on j.brief_id = bb.id where j.id = r.job_id;
    insert into proposals(owner, result_id, base_brief_id, body)
      values (u, r.id, b.id, left(b.body || E'\n\n--- Proposition (' || r.kind || ') ---\n' || r.content, 8000))
      on conflict (result_id) do nothing;
    select id into pid from proposals where result_id = r.id;
  end if;
  return pid;
end $$;

create or replace function public.agora_gift_proposal(p_result uuid)
returns table(id uuid, body text, status text, integrated_brief_id uuid)
language sql security definer set search_path = agora_gift, pg_temp as $$
  select id, body, status, integrated_brief_id from proposals where result_id = p_result and owner = agora_gift.me()
$$;

create or replace function public.agora_gift_edit_proposal(p_proposal uuid, p_body text)
returns void language plpgsql security definer set search_path = agora_gift, pg_temp as $$
begin
  update proposals set body = p_body, updated_at = now() where id = p_proposal and owner = agora_gift.me() and status = 'draft';
  if not found then raise exception 'proposition non modifiable' using errcode = '42501'; end if;
end $$;

-- Seul le propriétaire intègre : nouvelle version du brief, l'ancienne reste intacte. Idempotent.
create or replace function public.agora_gift_integrate(p_proposal uuid)
returns uuid language plpgsql security definer set search_path = agora_gift, pg_temp as $$
declare u uuid := agora_gift.me(); p proposals%rowtype; b briefs%rowtype; v int; nid uuid;
begin
  select * into p from proposals where id = p_proposal and owner = u for update;
  if not found then raise exception 'proposition introuvable' using errcode = '42501'; end if;
  if p.status = 'integrated' then return p.integrated_brief_id; end if;
  select * into b from briefs where id = p.base_brief_id;
  select max(version) + 1 into v from briefs where owner = u and project_ref = b.project_ref;
  insert into briefs(owner, project_ref, version, body, source) values (u, b.project_ref, v, p.body, 'proposition') returning id into nid;
  update proposals set status = 'integrated', integrated_brief_id = nid, updated_at = now() where id = p.id;
  return nid;
end $$;

-- ---------- côté A (donateur) ----------
create or replace function public.agora_gift_donor_inbox()
returns table(id uuid, title text, role_wanted text, status text, max_cost_micro_usd bigint, used_cost_micro_usd bigint,
              max_calls int, used_calls int, max_tokens int, used_tokens int, max_seconds int, expires_at timestamptz, error_code text)
language sql security definer set search_path = agora_gift, pg_temp as $$
  select id, title, role_wanted, status, max_cost_micro_usd, used_cost_micro_usd, max_calls, used_calls, max_tokens, used_tokens, max_seconds, expires_at, error_code
    from jobs where donor = agora_gift.me() and donor is not null order by created_at desc
$$;

create or replace function public.agora_gift_consent(p_job uuid, p_card jsonb, p_cost_micro_usd bigint, p_seconds int, p_calls int, p_tokens int, p_days int default 2)
returns void language plpgsql security definer set search_path = agora_gift, pg_temp as $$
declare u uuid := agora_gift.me(); h jsonb := hard_caps();
begin
  if p_cost_micro_usd not between 1 and (h->>'cost_micro_usd')::bigint or p_seconds not between 1 and (h->>'seconds')::int
     or p_calls not between 1 and (h->>'calls')::int or p_tokens not between 1 and (h->>'tokens')::int or p_days not between 1 and (h->>'days')::int
  then raise exception 'plafonds hors limites' using errcode = '22023'; end if;
  if p_card is null or jsonb_typeof(p_card) <> 'object' or p_card->>'format' <> 'agora.wonq-card'
     or exists (select 1 from jsonb_object_keys(p_card) k where k not in ('format','version','name','role','baseRole','language','mission','checklist','output','example'))
     or has_secret(p_card::text)
  then raise exception 'fiche refusée'; end if;
  update jobs set card = p_card, max_cost_micro_usd = p_cost_micro_usd, max_seconds = p_seconds, max_calls = p_calls, max_tokens = p_tokens,
                  expires_at = now() + make_interval(days => p_days), consented_at = now(), status = 'consented'
   where id = p_job and donor = u and status = 'invited';
  if not found then raise exception 'consentement impossible' using errcode = '42501'; end if;
end $$;

create or replace function public.agora_gift_decline(p_job uuid)
returns void language plpgsql security definer set search_path = agora_gift, pg_temp as $$
begin
  update jobs set status = 'declined' where id = p_job and donor = agora_gift.me() and status = 'invited';
  if not found then raise exception 'refus impossible' using errcode = '42501'; end if;
end $$;

-- A ou B peut révoquer à tout moment avant la fin. Le worker s'arrête au prochain contrôle.
create or replace function public.agora_gift_revoke(p_job uuid)
returns void language plpgsql security definer set search_path = agora_gift, pg_temp as $$
declare u uuid := agora_gift.me();
begin
  update jobs set status = 'revoked', revoked_at = now(), revoked_by = u, reserved_cost_micro_usd = 0, reserved_tokens = 0
   where id = p_job and (owner = u or donor = u) and status in ('invited','consented','ready','running');
  if not found then raise exception 'révocation impossible' using errcode = '42501'; end if;
end $$;

-- ---------- worker (service_role uniquement) ----------
create or replace function agora_gift.claim(p_job uuid)
returns table(job_id uuid, donor uuid, card jsonb, payload text, max_seconds int, max_tokens int)
language plpgsql security definer set search_path = agora_gift, pg_temp as $$
begin
  update jobs set status = 'expired' where id = p_job and status = 'ready' and expires_at <= now();
  return query update jobs j set status = 'running', started_at = now()
    where j.id = p_job and j.status = 'ready' and j.expires_at > now()
    returning j.id, j.donor, j.card, j.payload, j.max_seconds, j.max_tokens;
end $$;

-- Réserve atomiquement un appel : appel, jetons et coût au pire cas, temps et expiration.
create or replace function agora_gift.reserve(p_job uuid, p_tokens int, p_cost_micro_usd bigint)
returns text language plpgsql security definer set search_path = agora_gift, pg_temp as $$
declare j jobs%rowtype;
begin
  if p_tokens <= 0 or p_cost_micro_usd <= 0 then return 'invalide'; end if;
  select * into j from jobs where id = p_job for update;
  if not found then return 'introuvable'; end if;
  if j.status <> 'running' then return j.status; end if;
  if j.expires_at <= now() then update jobs set status = 'expired', reserved_cost_micro_usd = 0, reserved_tokens = 0 where id = p_job; return 'expired'; end if;
  if extract(epoch from now() - j.started_at) >= j.max_seconds then return 'temps'; end if;
  if j.used_calls + 1 > j.max_calls then return 'appels'; end if;
  if j.used_tokens + j.reserved_tokens + p_tokens > j.max_tokens then return 'jetons'; end if;
  if j.used_cost_micro_usd + j.reserved_cost_micro_usd + p_cost_micro_usd > j.max_cost_micro_usd then return 'cout'; end if;
  update jobs set used_calls = used_calls + 1, reserved_tokens = reserved_tokens + p_tokens, reserved_cost_micro_usd = reserved_cost_micro_usd + p_cost_micro_usd where id = p_job;
  return 'ok';
end $$;

-- Solde la réservation avec la consommation réelle (jamais au-delà de ce qui était réservé).
create or replace function agora_gift.settle(p_job uuid, p_reserved_tokens int, p_reserved_cost bigint, p_tokens int, p_cost bigint, p_seconds numeric)
returns void language plpgsql security definer set search_path = agora_gift, pg_temp as $$
begin
  update jobs set reserved_tokens = greatest(reserved_tokens - p_reserved_tokens, 0),
                  reserved_cost_micro_usd = greatest(reserved_cost_micro_usd - p_reserved_cost, 0),
                  used_tokens = used_tokens + least(p_tokens, p_reserved_tokens),
                  used_cost_micro_usd = used_cost_micro_usd + least(p_cost, p_reserved_cost),
                  used_seconds = used_seconds + p_seconds
   where id = p_job;
end $$;

create or replace function agora_gift.finish(p_job uuid, p_kind text, p_content text)
returns uuid language plpgsql security definer set search_path = agora_gift, pg_temp as $$
declare j jobs%rowtype; rid uuid;
begin
  select * into j from jobs where id = p_job for update;
  if j.status <> 'running' then raise exception 'job non actif : %', j.status; end if;
  insert into results(job_id, owner, kind, content) values (j.id, j.owner, p_kind, p_content) returning id into rid;
  update jobs set status = 'done', finished_at = now(), reserved_tokens = 0, reserved_cost_micro_usd = 0 where id = j.id;
  return rid;
end $$;

-- Arrêt en erreur : pas de nouvel essai, aucun résultat écrit.
create or replace function agora_gift.fail(p_job uuid, p_code text)
returns void language plpgsql security definer set search_path = agora_gift, pg_temp as $$
begin
  update jobs set status = 'failed', error_code = left(p_code, 60), finished_at = now(), reserved_tokens = 0, reserved_cost_micro_usd = 0
   where id = p_job and status = 'running';
end $$;

-- Droits : les utilisateurs n'ont que les fonctions public.agora_gift_* ; le worker que agora_gift.*.
revoke all on all functions in schema agora_gift from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage on schema agora_gift to service_role;
    grant execute on function agora_gift.claim(uuid), agora_gift.reserve(uuid,int,bigint), agora_gift.settle(uuid,int,bigint,int,bigint,numeric),
      agora_gift.finish(uuid,text,text), agora_gift.fail(uuid,text) to service_role;
  end if;
end $$;
revoke execute on function public.agora_gift_new_brief(text,text,text), public.agora_gift_invite(uuid,text,text), public.agora_gift_approve_payload(uuid,text),
  public.agora_gift_owner_jobs(), public.agora_gift_result(uuid), public.agora_gift_decide(uuid,text), public.agora_gift_edit_proposal(uuid,text),
  public.agora_gift_integrate(uuid), public.agora_gift_donor_inbox(), public.agora_gift_consent(uuid,jsonb,bigint,int,int,int,int),
  public.agora_gift_decline(uuid), public.agora_gift_revoke(uuid), public.agora_gift_proposal(uuid) from public, anon;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    grant execute on function public.agora_gift_new_brief(text,text,text), public.agora_gift_invite(uuid,text,text), public.agora_gift_approve_payload(uuid,text),
      public.agora_gift_owner_jobs(), public.agora_gift_result(uuid), public.agora_gift_decide(uuid,text), public.agora_gift_edit_proposal(uuid,text),
      public.agora_gift_integrate(uuid), public.agora_gift_donor_inbox(), public.agora_gift_consent(uuid,jsonb,bigint,int,int,int,int),
      public.agora_gift_decline(uuid), public.agora_gift_revoke(uuid), public.agora_gift_proposal(uuid) to authenticated;
  end if;
end $$;

-- Points d'entrée du worker exposables par l'API (schéma public), réservés à service_role.
create or replace function public.agora_gift_worker_claim(p_job uuid) returns table(job_id uuid, donor uuid, card jsonb, payload text, max_seconds int, max_tokens int)
  language sql security definer set search_path = agora_gift, pg_temp as $$ select * from agora_gift.claim(p_job) $$;
create or replace function public.agora_gift_worker_reserve(p_job uuid, p_tokens int, p_cost bigint) returns text
  language sql security definer set search_path = agora_gift, pg_temp as $$ select agora_gift.reserve(p_job, p_tokens, p_cost) $$;
create or replace function public.agora_gift_worker_settle(p_job uuid, p_rt int, p_rc bigint, p_t int, p_c bigint, p_s numeric) returns void
  language sql security definer set search_path = agora_gift, pg_temp as $$ select agora_gift.settle(p_job, p_rt, p_rc, p_t, p_c, p_s) $$;
create or replace function public.agora_gift_worker_finish(p_job uuid, p_kind text, p_content text) returns uuid
  language sql security definer set search_path = agora_gift, pg_temp as $$ select agora_gift.finish(p_job, p_kind, p_content) $$;
create or replace function public.agora_gift_worker_fail(p_job uuid, p_code text) returns void
  language sql security definer set search_path = agora_gift, pg_temp as $$ select agora_gift.fail(p_job, p_code) $$;
create or replace function public.agora_gift_worker_status(p_job uuid) returns text
  language sql security definer set search_path = agora_gift, pg_temp as $$ select status from agora_gift.jobs where id = p_job $$;
revoke execute on function public.agora_gift_worker_claim(uuid), public.agora_gift_worker_reserve(uuid,int,bigint), public.agora_gift_worker_settle(uuid,int,bigint,int,bigint,numeric),
  public.agora_gift_worker_finish(uuid,text,text), public.agora_gift_worker_fail(uuid,text), public.agora_gift_worker_status(uuid) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.agora_gift_worker_claim(uuid), public.agora_gift_worker_reserve(uuid,int,bigint), public.agora_gift_worker_settle(uuid,int,bigint,int,bigint,numeric),
      public.agora_gift_worker_finish(uuid,text,text), public.agora_gift_worker_fail(uuid,text), public.agora_gift_worker_status(uuid) to service_role;
  end if;
end $$;
