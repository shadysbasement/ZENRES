#!/usr/bin/env bash
# Start (or reuse) a partner agent for a team task. Run by the lead (Claude) from inside herdr.
#
#   scripts/team/agent-up.sh <codex|agy> <slug>
#
# Creates the git worktree ../ZENRES-team/<slug>-<agent> on branch team/<slug>-<agent> (from
# team/<slug>, which the lead creates first), installs npm dependencies there, and starts the agent
# with the model, effort and sandbox settings in lib.sh. It uses the agent's own pane from the team
# layout (scripts/team/start.sh) when there is one, otherwise it splits a new pane.
#
# Exit codes: 0 ready, 1 error, 3 the agent is showing a one-time "trust this folder" screen that
# the user must answer, 4 the agent did not finish starting, 5 its configured model is not available
# on this account.
# Env: TEAM_SKIP_INSTALL=1 skips `npm ci`; TEAM_SPLIT=right|down when a pane must be split.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; source "$here/lib.sh"

name="${1:-}"; slug="${2:-}"
kind="$(team_kind "$name")" || { echo "usage: $0 <codex|agy> <slug>" >&2; exit 2; }
[[ "$slug" =~ ^[a-z0-9][a-z0-9-]{0,40}$ ]] || { echo "error: slug must be lowercase letters, digits, dashes" >&2; exit 2; }
team_need_herdr

repo="$(team_repo)"
branch="team/$slug"; agent_branch="team/$slug-$name"
wt="$(dirname "$repo")/ZENRES-team/$slug-$name"
board="$repo/.team/$slug"

git -C "$repo" rev-parse --verify --quiet "refs/heads/$branch" >/dev/null \
  || { echo "error: branch $branch does not exist; create it first" >&2; exit 1; }
mkdir -p "$board"

# Reuse a live agent that is already in this task's worktree.
read -r status _ <<<"$(team_agent_state "$name")"
if [[ "$status" != none ]]; then
  cwd="$(herdr agent get "$name" | jq -r '.result.agent.cwd')"
  if [[ "$cwd" == "$wt" ]]; then echo "$name already running in $wt ($status)"; exit 0; fi
  echo "error: $name is already running in $cwd; finish that task first (agent-down.sh)" >&2; exit 1
fi

if [[ -d "$wt" ]]; then :
elif git -C "$repo" rev-parse --verify --quiet "refs/heads/$agent_branch" >/dev/null; then git -C "$repo" worktree add -q "$wt" "$agent_branch"
else git -C "$repo" worktree add -q -b "$agent_branch" "$wt" "$branch"; fi
if [[ "${TEAM_SKIP_INSTALL:-}" != 1 && ! -d "$wt/node_modules" ]]; then
  echo "installing npm dependencies in $wt ..."
  (cd "$wt" && npm ci --no-audit --no-fund --loglevel=error)
fi

pane="$(team_pane_by_label "$(team_label "$name")")"
if [[ -n "$pane" ]]; then
  team_shell_idle "$pane" || { echo "error: $name's pane ($pane) is busy; stop what's running there first" >&2; exit 1; }
  herdr pane run "$pane" "cd '$wt' && clear" >/dev/null
  sleep 1
else
  pane="$(herdr pane split --current --direction "${TEAM_SPLIT:-right}" --cwd "$wt" --no-focus | jq -r '.result.pane.pane_id')"
  herdr pane rename "$pane" "$(team_label "$name") (temp)" >/dev/null || true
fi

mapfile -d '' args < <(team_args "$board" "$name")
set +e
out="$(herdr agent start "$name" --kind "$kind" --pane "$pane" --timeout 90000 -- "${args[@]}" 2>&1)"
set -e
echo "$out" | jq -c '.result.agent | {name, agent_status, cwd} // .' 2>/dev/null || echo "$out"

# herdr can report an agent "ready" while a start-up dialog is open or it is still loading,
# so watch the screen too.
ready_re="$(team_ready_regex "$name")"; ready=0
for _ in $(seq 1 60); do
  screen="$(team_screen "$pane")"
  if grep -qiE "$TEAM_TRUST_REGEX" <<<"$screen"; then
    echo "BLOCKED: $name is asking whether to trust $repo. This is a one-time decision for the user."
    echo "Ask the user to answer it (in the input box, or in $name's pane $pane), then rerun: scripts/team/agent-up.sh $name $slug"
    exit 3
  fi
  read -r status _ <<<"$(team_agent_state "$name")"
  if [[ "$status" == idle || "$status" == done ]] && { [[ -z "$ready_re" ]] || grep -qE "$ready_re" <<<"$screen"; }; then ready=1; break; fi
  sleep 1
done
[[ $ready == 1 ]] || { echo "WARNING: $name did not become ready within 60s; check: herdr agent read $name --source visible"; exit 4; }
sleep 2   # let it finish loading tools before the first message

if ! team_model_available "$name"; then
  echo "MODEL UNAVAILABLE: $name is set to $(team_model "$name") (scripts/team/lib.sh), but this account's model list doesn't include it right now."
  echo "This has been seen as a temporary glitch: retry once with agent-down.sh + agent-up.sh. If it persists, tell the user; don't switch models yourself."
  exit 5
fi

printf 'agent:    %s\nworktree: %s\nbranch:   %s\nboard:    %s\npane:     %s\n' "$name" "$wt" "$agent_branch" "$board" "$pane"
