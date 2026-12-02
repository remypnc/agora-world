#!/usr/bin/env bash
# Disposable local PostgreSQL cluster; never uses DATABASE_URL or a remote server.
set -euo pipefail
for cmd in initdb pg_ctl psql; do
  command -v "$cmd" >/dev/null || { echo "Missing PostgreSQL binary: $cmd" >&2; exit 69; }
done
if [[ "$(id -u)" == 0 ]]; then echo "Run as an unprivileged user" >&2; exit 69; fi
root="$(mktemp -d)"
cleanup() { pg_ctl -D "$root/data" -m immediate -w stop >/dev/null 2>&1 || true; rm -rf -- "$root"; }
trap cleanup EXIT
mkdir "$root/socket"
initdb -D "$root/data" --auth=trust --no-locale >/dev/null
pg_ctl -D "$root/data" -l "$root/server.log" -o "-c listen_addresses='' -c unix_socket_directories='$root/socket' -p 55432" -w start >/dev/null
export PGHOST="$root/socket" PGPORT=55432 PGDATABASE=postgres PGUSER="$(id -un)"
unset PGSERVICE PGSERVICEFILE PGHOSTADDR PGOPTIONS
sql="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/freelance-delivery-postgres.sql"
psql -X -v ON_ERROR_STOP=1 -f "$sql"
psql -X -v ON_ERROR_STOP=1 <<'SQL'
DO $$
BEGIN
 IF EXISTS (SELECT 1 FROM agora_delivery.reservations) THEN RAISE EXCEPTION 'fixture rollback failed'; END IF;
 IF EXISTS (SELECT 1 FROM pg_namespace n CROSS JOIN LATERAL aclexplode(COALESCE(n.nspacl,acldefault('n',n.nspowner))) a WHERE n.nspname='agora_delivery' AND a.grantee=0) THEN RAISE EXCEPTION 'public schema access'; END IF;
 IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl,acldefault('f',p.proowner))) a WHERE n.nspname='agora_delivery' AND a.grantee=0) THEN RAISE EXCEPTION 'public function access'; END IF;
 IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN LATERAL aclexplode(COALESCE(c.relacl,acldefault('r',c.relowner))) a WHERE n.nspname='agora_delivery' AND c.relkind='r' AND a.grantee=0) THEN RAISE EXCEPTION 'public table access'; END IF;
END $$;
SQL
echo "PASS: PostgreSQL fixture and rollback"
