#!/usr/bin/env bash
# Postgres local jetable : applique la migration agora_gift et lance les tests (aucun serveur distant).
# Usage : bash supabase/tests/run-local.sh   (si root : sudo -u <utilisateur> ou runuser)
set -euo pipefail
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1)}"; export PATH="$PGBIN:$PATH"
for c in initdb pg_ctl psql; do command -v "$c" >/dev/null || { echo "Binaire PostgreSQL manquant : $c" >&2; exit 69; }; done
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(mktemp -d)"; cleanup() { pg_ctl -D "$root/data" -m immediate -w stop >/dev/null 2>&1 || true; rm -rf -- "$root"; }; trap cleanup EXIT
initdb -D "$root/data" --auth=trust --no-locale -E UTF8 >/dev/null
pg_ctl -D "$root/data" -l "$root/log" -o "-c listen_addresses='' -c unix_socket_directories='$root' -p 55433" -w start >/dev/null
export PGHOST="$root" PGPORT=55433 PGDATABASE=postgres PGUSER="$(id -un)"
P() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }

# Bouchons minimaux de Supabase : rôles, auth.users, auth.uid().
P <<'SQL'
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
grant anon, authenticated, service_role to current_user;
create schema auth;
create table auth.users (id uuid primary key, email text);
insert into auth.users values ('a0000000-0000-0000-0000-000000000000', 'a@test.local'), ('b0000000-0000-0000-0000-000000000000', 'b@test.local'), ('c0000000-0000-0000-0000-000000000000', 'c@test.local');
create table auth.identities (user_id uuid not null, provider text not null, identity_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role; grant execute on function auth.uid() to anon, authenticated, service_role;
SQL
P -f "$here/../migrations/20261206120000_agora_gift.sql"
P -o /dev/null -f "$here/agora_gift_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'

# ========== Plafond sous concurrence : 40 réservations simultanées ==========
job="$(tr -d ' \n' < /tmp/agora_gift_job5)"
for n in $(seq 1 40); do
  ( P -tA -c "set role service_role; select agora_gift.reserve('$job', 900, 9000);" >> "$root/race" ) &
done; wait
oks=$(grep -c '^ok$' "$root/race" || true)
read -r calls tok cost <<<"$(P -tA -F' ' -c "select used_calls, used_tokens + reserved_tokens, used_cost_micro_usd + reserved_cost_micro_usd from agora_gift.jobs where id = '$job'")"
echo "  concurrence : $oks réservations acceptées sur 40 ; appels=$calls jetons=$tok coût=${cost}µ\$ (max 3 / 3000 / 30000)"
[[ "$oks" -eq 3 && "$calls" -eq 3 && "$tok" -le 3000 && "$cost" -le 30000 ]] || { echo "ÉCHEC : plafond dépassé sous concurrence" >&2; exit 1; }
echo "  OK  plafond atomique tenu sous concurrence"
echo "PASS: agora_gift"
node "$here/worker-db-test.mjs"
P -f "$here/../migrations/20261206200000_agora_relay.sql"
P -o /dev/null -f "$here/agora_relay_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
echo "PASS: agora_relay"
