#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
export ASPN_STAGE=${1:?Choose dev, test or staging}
case "$ASPN_STAGE" in
 dev) PORT=5181 ;;
 test) PORT=5182 ;;
 staging) PORT=5174 ;;
 *) exit 2 ;;
esac
export PORT HOST=127.0.0.1 ASPN_LOCAL=1 BODY_SIZE_LIMIT=12582912
export ORIGIN="http://$HOST:$PORT"
root="$PWD/.aspn-local/$ASPN_STAGE"
export ASPN_ANALYSIS_DB="$root/analyses.sqlite" ASPN_DB="$root/ledger.sqlite"
export AUTH_API_URL="http://127.0.0.1:$((PORT+1000))"
cd "$root"
exec node app
