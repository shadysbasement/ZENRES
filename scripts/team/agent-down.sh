#!/usr/bin/env bash
# Stop a partner agent and remove its worktree once its work is merged into team/<slug>.
#
#   scripts/team/agent-down.sh <codex|agy> <slug>
#
# Refuses if the worktree has uncommitted changes or team/<slug>-<agent> has commits not in
# team/<slug>. In the team layout the agent's pane is kept (back at a shell in the repo) for the
# next task; a pane that was split just for this task is closed. The board (.team/<slug>) is kept.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; source "$here/lib.sh"

name="${1:-}"; slug="${2:-}"
team_kind "$name" >/dev/null || { echo "usage: $0 <codex|agy> <slug>" >&2; exit 2; }
[[ "$slug" =~ ^[a-z0-9][a-z0-9-]{0,40}$ ]] || { echo "error: bad slug" >&2; exit 2; }

repo="$(team_repo)"
wt="$(dirname "$repo")/ZENRES-team/$slug-$name"
agent_branch="team/$slug-$name"

if [[ -d "$wt" && -n "$(git -C "$wt" status --porcelain)" ]]; then
  echo "error: $wt has uncommitted changes; commit or discard them first" >&2; exit 1
fi
if git -C "$repo" rev-parse --verify --quiet "refs/heads/$agent_branch" >/dev/null; then
  unmerged="$(git -C "$repo" log --oneline "team/$slug..$agent_branch")"
  [[ -z "$unmerged" ]] || { echo "error: $agent_branch has commits not in team/$slug:"; echo "$unmerged"; exit 1; } >&2
fi

if [[ "${HERDR_ENV:-}" == 1 ]] && info="$(herdr agent get "$name" 2>/dev/null)"; then
  pane="$(jq -r '.result.agent.pane_id' <<<"$info")"; cwd="$(jq -r '.result.agent.cwd' <<<"$info")"
  if [[ "$cwd" == "$wt"* ]]; then
    if [[ "$(team_pane_by_label "$(team_label "$name")")" == "$pane" ]]; then
      # Layout pane: quit the agent and leave a shell at the repo root.
      for i in $(seq 1 20); do
        team_shell_idle "$pane" && break
        (( i % 3 == 1 )) && herdr pane send-keys "$pane" ctrl+c >/dev/null 2>&1
        sleep 1
      done
      if team_shell_idle "$pane"; then
        herdr pane run "$pane" "cd '$repo' && clear && echo '$name: waiting for the next task'" >/dev/null 2>&1 || true
        echo "stopped $name; pane $pane kept"
      else
        echo "WARNING: $name did not exit; closing its pane instead"; herdr pane close "$pane" >/dev/null 2>&1 || true
      fi
    else
      herdr pane close "$pane" >/dev/null && echo "closed $name pane $pane"
    fi
  fi
fi

[[ -d "$wt" ]] && git -C "$repo" worktree remove "$wt" && echo "removed worktree $wt"
git -C "$repo" rev-parse --verify --quiet "refs/heads/$agent_branch" >/dev/null && git -C "$repo" branch -d "$agent_branch"
rmdir "$(dirname "$wt")" 2>/dev/null || true
echo "done"
