#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
athena=${ATHENA_BIN:-"$HOME/Projects/athena/.venv/bin/athena"}
tmp=$(mktemp -d)
cleanup() {
 if [[ -n ${server:-} ]]; then kill "$server" 2>/dev/null || true; fi
 rm -f "$tmp/index"
 rmdir "$tmp"
}
trap cleanup EXIT
gate(){
 (
  export GIT_INDEX_FILE="$tmp/index"
  git read-tree HEAD || exit 1
  git add -- package.json ../../package-lock.json src/lib/nav.ts src/lib/aspn 'src/routes/(app)/aspn' scripts/aspn-batch.cjs scripts/aspn-usd.cjs scripts/aspn-check.sh scripts/aspn-serve.sh src/lib/server/analysis-store*.ts src/lib/server/aspn-pdf*.ts src/routes/api/aspn/{analyses,extract,rate,search} ../../scripts/aspn-{local,vision,shopping}.mjs ../../scripts/aspn-paperclip ../../scripts/aspn-verify || exit 1
  "$athena" check "$(git rev-parse --show-toplevel)" --staged >&2 || exit 1
  git write-tree
 )
}
echo "DEV · ASPN impact and type checks"
baseline=$(gate)
node ../../scripts/check-palette.mjs
npm run check
node --test ../../scripts/aspn-shopping.test.mjs ../../scripts/aspn-paperclip/policy.test.mjs ../../scripts/aspn-verify/*.test.mjs
npm test
ASPN_LOCAL=1 npm run build
umask 077
for stage in dev test staging; do
 echo "Verifying $stage"
 [[ "$(gate)" == "$baseline" ]]
 root=".aspn-local/$stage"
 mkdir -p "$root"
 release=$(mktemp -d "$root/release.XXXXXX")
 cp -R build/. "$release/"
 ORIGIN=http://127.0.0.1:4184 HOST=127.0.0.1 PORT=4184 ASPN_LOCAL=1 ASPN_STAGE="$stage" ASPN_ANALYSIS_DB="$PWD/$release/check.sqlite" BODY_SIZE_LIMIT=12582912 node "$release" &
 server=$!
 for attempt in {1..30}; do
  sleep 0.3
  kill -0 "$server"
  if curl -fsS -o /dev/null http://127.0.0.1:4184/aspn 2>/dev/null; then break; fi
 done
 node scripts/aspn-batch.cjs
 if [[ -n ${ASPN_TEST_PDF:-} ]]; then
  ASPN_URL=http://127.0.0.1:4184 node scripts/aspn-usd.cjs
 fi
 kill "$server"
 wait "$server" || true
 server=''
 ln -sfnT "${release##*/}" "$root/app"
done
[[ "$(gate)" == "$baseline" ]]
