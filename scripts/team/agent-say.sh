#!/usr/bin/env bash
# Send a message to a herdr agent (lead, codex or agy) and confirm it was submitted.
#
#   scripts/team/agent-say.sh <agent> "<message>" [--wait [timeout_ms]]
#
# `herdr agent prompt` can report success while the text sits unsent in the agent's input box (seen
# while an agent is still starting). This checks that the agent starts working, presses Enter again
# if it doesn't, and fails loudly instead of leaving anyone waiting on an idle agent. A message to an
# agent that is already working is queued by that agent and not checked.
# Exit codes: 0 sent (and finished, with --wait), 1 error, 3 the agent is blocked on a question or
# approval, 4 the agent would not start working.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; source "$here/lib.sh"

name="${1:-}"; msg="${2:-}"
[[ -n "$name" && -n "$msg" ]] || { echo "usage: $0 <agent> \"<message>\" [--wait [timeout_ms]]" >&2; exit 2; }
want_wait=0; wait_ms=1800000
if [[ "${3:-}" == --wait ]]; then want_wait=1; [[ -n "${4:-}" ]] && wait_ms="$4"; fi
team_need_herdr

read -r status seq0 <<<"$(team_agent_state "$name")"
[[ "$status" == none ]] && { echo "error: no live agent named $name" >&2; exit 1; }
[[ "$status" == blocked ]] && { echo "BLOCKED: $name is waiting on a question or approval" >&2; exit 3; }

out="$(herdr agent prompt "$name" "$msg" 2>&1)" || { echo "$out" >&2; exit 1; }

if [[ "$status" == working ]]; then
  echo "queued (the agent was working)"
else
  started=0
  for attempt in 1 2; do
    for _ in $(seq 1 10); do
      sleep 1
      read -r status seq <<<"$(team_agent_state "$name")"
      if [[ "$status" == working || "$status" == blocked || "$seq" != "$seq0" ]]; then started=1; break 2; fi
    done
    [[ $attempt == 1 ]] && { echo "$name did not start; pressing Enter again" >&2; herdr agent send-keys "$name" enter >/dev/null; }
  done
  if [[ $started != 1 ]]; then
    echo "FAILED: $name did not start working. Screen:" >&2; team_screen "$name" 25 >&2; exit 4
  fi
  echo "sent"
fi

if [[ $want_wait == 1 ]]; then
  herdr agent wait "$name" --timeout "$wait_ms" >/dev/null; rc=$?
  read -r status _ <<<"$(team_agent_state "$name")"
  echo "$name: $status"
  [[ "$status" == blocked ]] && exit 3
  exit $rc
fi
