#!/usr/bin/env bash
# Tear down the Codex partner for a team task once its work is merged into team/<slug>.
#
#   scripts/team/codex-down.sh <slug>
#
# Refuses if the worktree has uncommitted changes or team/<slug>-codex has commits that are not in
# team/<slug>. Closes the Codex pane (if it is still running there), removes the worktree and
# deletes the merged codex branch. The board folder (.team/<slug>) is kept.
set -euo pipefail

slug="${1:-}"
[[ "$slug" =~ ^[a-z0-9][a-z0-9-]{0,40}$ ]] || { echo "usage: $0 <slug>" >&2; exit 2; }

repo="$(git rev-parse --show-toplevel)"
wt="$(dirname "$repo")/ZENRES-team/$slug-codex"
codex_branch="team/$slug-codex"

if [[ -d "$wt" && -n "$(git -C "$wt" status --porcelain)" ]]; then
  echo "error: $wt has uncommitted changes; commit or discard them first" >&2; exit 1
fi
if git -C "$repo" rev-parse --verify --quiet "refs/heads/$codex_branch" >/dev/null; then
  unmerged="$(git -C "$repo" log --oneline "team/$slug..$codex_branch")"
  [[ -z "$unmerged" ]] || { echo "error: $codex_branch has commits not in team/$slug:"; echo "$unmerged"; exit 1; } >&2
fi

if [[ "${HERDR_ENV:-}" == 1 ]] && info="$(herdr agent get codex 2>/dev/null)"; then
  pane="$(echo "$info" | jq -r '.result.pane_id // .result.agent.pane_id // empty')"
  cwd="$(herdr pane get "$pane" 2>/dev/null | jq -r '.. | .cwd? // empty' | head -1)"
  if [[ -n "$pane" && "$cwd" == "$wt"* ]]; then herdr pane close "$pane" >/dev/null && echo "closed codex pane $pane"; fi
fi

[[ -d "$wt" ]] && git -C "$repo" worktree remove "$wt" && echo "removed worktree $wt"
git -C "$repo" rev-parse --verify --quiet "refs/heads/$codex_branch" >/dev/null && git -C "$repo" branch -d "$codex_branch"
echo "done"
