#!/bin/sh
set -e
PGBIN=$(ls -d /usr/lib/postgresql/*/bin | head -n 1)
PGDATA=${PGDATA_DIR:-/tmp/apkac-pg}
PGPORT_LOCAL=${PGPORT_LOCAL:-5433}

if [ ! -f "$PGDATA/PG_VERSION" ]; then
  "$PGBIN/initdb" -D "$PGDATA" -U apkac --auth=trust --no-sync -E UTF8 >/dev/null
fi
"$PGBIN/pg_ctl" -D "$PGDATA" -w -l /tmp/apkac-pg.log -o "-c listen_addresses=127.0.0.1 -c port=$PGPORT_LOCAL -c unix_socket_directories=/tmp -c shared_buffers=16MB -c max_connections=20 -c fsync=off" start

export DATABASE_URL="postgresql://apkac@127.0.0.1:$PGPORT_LOCAL/postgres"
# Keep memory use within a 512 MB instance.
export MALLOC_ARENA_MAX=2
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=256}"
exec node_modules/.bin/next start -H 0.0.0.0 -p "${PORT:-3000}"
