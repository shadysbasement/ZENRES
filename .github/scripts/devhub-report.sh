#!/usr/bin/env bash
# Reports a dev-deploy stage to the ZENRES Development Hub so every teammate sees it live.
#   devhub-report.sh <checks|deploy|promote> <running|passed|failed> [message] [urls-json]
# Signs the body with HMAC-SHA256(DEVHUB_DEPLOY_SECRET). Never fails the workflow, but warns visibly.
set -u
stage=$1 status=$2 message=${3:-} urls=${4:-null}
if [ -z "${DEVHUB_DEPLOY_SECRET:-}" ]; then
  echo "::warning::DEVHUB_DEPLOY_SECRET is not set, so the Development Hub will not show this deploy"; exit 0
fi
body=$(jq -cn --arg stage "$stage" --arg status "$status" --arg message "$message" --argjson urls "$urls" \
  --arg sha "$GITHUB_SHA" --arg branch "$GITHUB_REF_NAME" --arg by "$GITHUB_ACTOR" \
  --arg runUrl "$GITHUB_SERVER_URL/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID" \
  '{project:"zenres",branch:$branch,sha:$sha,stage:$stage,status:$status,message:$message,runUrl:$runUrl,by:$by}
   + (if $urls then {urls:$urls} else {} end)')
sig=$(printf '%s' "$body" | openssl dgst -sha256 -hmac "$DEVHUB_DEPLOY_SECRET" -hex | awk '{print $NF}')
code=$(curl -sS -m 10 -o /dev/null -w '%{http_code}' -X POST "$HUB_URL" -H 'content-type: application/json' \
  -H "x-devhub-signature: sha256=$sig" --data "$body" || echo 000)
[ "$code" = 200 ] || echo "::warning::Development Hub did not accept the $stage/$status report (HTTP $code)"
