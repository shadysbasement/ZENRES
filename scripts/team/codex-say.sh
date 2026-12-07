#!/usr/bin/env bash
# Send a message to the Codex partner and confirm it was actually submitted.
#
#   scripts/team/codex-say.sh "<message>" [--wait [timeout_ms]]
#
# `herdr agent prompt` can report success while the text sits unsent in Codex's input box (seen when
# Codex is still finishing start-up). This checks that Codex starts working, presses Enter again if
# it doesn't, and fails loudly instead of letting the lead wait on an idle partner.
# Exit codes: 0 sent (and finished, with --wait), 1 error, 3 Codex is blocked on a question/approval,
# 4 could not get Codex to start working.
set -uo pipefail

msg="${1:-}"; [[ -n "$msg" ]] || { echo "usage: $0 \"<message>\" [--wait [timeout_ms]]" >&2; exit 2; }
want_wait=0; wait_ms=1800000
if [[ "${2:-}" == --wait ]]; then want_wait=1; [[ -n "${3:-}" ]] && wait_ms="$3"; fi
[[ "${HERDR_ENV:-}" == 1 ]] || { echo "error: not running inside herdr" >&2; exit 1; }

state() { herdr agent get codex 2>/dev/null | jq -r '.result.agent | "\(.agent_status) \(.state_change_seq)"'; }

read -r status seq0 <<<"$(state)"
[[ -n "${status:-}" && "$status" != null ]] || { echo "error: no live agent named codex" >&2; exit 1; }
[[ "$status" == blocked ]] && { echo "BLOCKED: codex is waiting on a question or approval; read it first" >&2; exit 3; }
[[ "$status" == working ]] && { echo "error: codex is still working; wait for it first (herdr agent wait codex)" >&2; exit 1; }

out="$(herdr agent prompt codex "$msg" 2>&1)" || { echo "$out" >&2; exit 1; }

started=0
for attempt in 1 2; do
  for _ in $(seq 1 10); do
    sleep 1
    read -r status seq <<<"$(state)"
    if [[ "$status" == working || "$status" == blocked || "$seq" != "$seq0" ]]; then started=1; break 2; fi
  done
  [[ $attempt == 1 ]] && { echo "codex did not start; pressing Enter again" >&2; herdr agent send-keys codex enter >/dev/null; }
done
if [[ $started != 1 ]]; then
  echo "FAILED: codex did not start working. Screen:" >&2
  herdr agent read codex --source visible --lines 25 >&2
  exit 4
fi
echo "sent"

if [[ $want_wait == 1 ]]; then
  herdr agent wait codex --timeout "$wait_ms" >/dev/null; rc=$?
  read -r status _ <<<"$(state)"
  echo "codex: $status"
  [[ "$status" == blocked ]] && exit 3
  exit $rc
fi
