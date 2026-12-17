#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
umask 077
mkdir -p .local
export PGDATA="$PWD/.local/pg"
if [ "${1:-}" = stop ]; then pg_ctl stop -m fast; exit; fi
if [ ! -f "$PGDATA/PG_VERSION" ]; then initdb -D "$PGDATA" -U shiguang --locale=C -E UTF8 --auth-local=trust --auth-host=reject >/dev/null
printf "\nlisten_addresses = ''\nunix_socket_directories = '%s'\nport = 55467\n" "$PGDATA" >> "$PGDATA/postgresql.conf"
fi
pg_ctl status >/dev/null || pg_ctl start -l "$PWD/.local/postgres.log"
node scripts/init.mjs
