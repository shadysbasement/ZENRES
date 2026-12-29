#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ ! -e /state/db/PG_VERSION ]]; then
 initdb -D /state/db --locale=C --encoding=UTF8 --auth=trust --no-instructions > /state/init.log
fi
pg_ctl -D /state/db -o "-k /tmp -h 127.0.0.1 -p 55432" -l /state/pg.log start
trap 'pg_ctl -D /state/db stop -m fast' EXIT
export DATABASE_URL=postgres://aspn@127.0.0.1:55432/postgres
export PAPERCLIP_HOME=/state/clip HOST=127.0.0.1 PORT=3100 SERVE_UI=false PAPERCLIP_MIGRATION_AUTO_APPLY=true
node /app/node_modules/@paperclipai/server/dist/index.js > /state/server.log 2>&1 &
server=$!
for i in {1..150};do
 kill -0 "$server"
 if curl -fs http://127.0.0.1:3100/api/health > /dev/null;then break;fi
 sleep 1
done
node /app/policy/control.mjs
