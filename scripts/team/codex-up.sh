#!/usr/bin/env bash
# Start (or reuse) the Codex partner for a team task. Run by the lead (Claude) from inside herdr.
#
#   scripts/team/codex-up.sh <slug>
#
# Creates the git worktree ../ZENRES-team/<slug>-codex on branch team/<slug>-codex (branched from
# team/<slug>, which the lead must create first), installs npm dependencies there, splits a herdr
# pane next to the caller and starts Codex in it as the agent named "codex".
#
# Env: TEAM_SPLIT=right|down (default right), TEAM_SKIP_INSTALL=1 to skip `npm ci`.
set -euo pipefail

slug="${1:-}"
[[ "$slug" =~ ^[a-z0-9][a-z0-9-]{0,40}$ ]] || { echo "usage: $0 <slug>  (lowercase letters, digits, dashes)" >&2; exit 2; }
[[ "${HERDR_ENV:-}" == 1 ]] || { echo "error: not running inside a herdr pane (HERDR_ENV != 1)" >&2; exit 1; }

repo="$(git rev-parse --show-toplevel)"
[[ "$(git -C "$repo" rev-parse --git-common-dir)" == "$(git -C "$repo" rev-parse --git-dir)" ]] \
  || { echo "error: run this from the main checkout, not a worktree" >&2; exit 1; }

lead_branch="team/$slug"
codex_branch="team/$slug-codex"
wt="$(dirname "$repo")/ZENRES-team/$slug-codex"
board="$repo/.team/$slug"

git -C "$repo" rev-parse --verify --quiet "refs/heads/$lead_branch" >/dev/null \
  || { echo "error: branch $lead_branch does not exist; create it first" >&2; exit 1; }
mkdir -p "$board"

if [[ -d "$wt" ]]; then
  echo "worktree exists: $wt"
elif git -C "$repo" rev-parse --verify --quiet "refs/heads/$codex_branch" >/dev/null; then
  git -C "$repo" worktree add -q "$wt" "$codex_branch"
else
  git -C "$repo" worktree add -q -b "$codex_branch" "$wt" "$lead_branch"
fi

if [[ "${TEAM_SKIP_INSTALL:-}" != 1 && ! -d "$wt/node_modules" ]]; then
  echo "installing npm dependencies in the worktree..."
  (cd "$wt" && npm ci --no-audit --no-fund --loglevel=error)
fi

# Reuse a live Codex partner if one is already running.
if existing="$(herdr agent get codex 2>/dev/null)"; then
  echo "codex already running:"; echo "$existing" | jq -c '.result // .'
  echo "NOTE: it may be pointed at a different worktree; check before reusing it."
  exit 0
fi

pane="$(herdr pane split --current --direction "${TEAM_SPLIT:-right}" --cwd "$wt" --no-focus | jq -r '.result.pane.pane_id')"
[[ -n "$pane" && "$pane" != null ]] || { echo "error: pane split failed" >&2; exit 1; }
herdr pane rename "$pane" "codex · $slug" >/dev/null || true

# --approve-for-me: workspace-write sandbox, approval requests go to Codex's automatic reviewer.
# --add-dir: lets Codex write its reports to the board folder in the main checkout.
set +e
start_out="$(herdr agent start codex --kind codex --pane "$pane" --timeout 90000 -- --approve-for-me --add-dir "$board" 2>&1)"
status=$?
set -e
echo "$start_out" | jq -c '.' 2>/dev/null || echo "$start_out"

# herdr reports Codex "ready" even while a start-up dialog is open or Codex is still loading, so
# watch the screen until its input box is showing.
ready=0
for _ in $(seq 1 45); do
  screen="$(herdr agent read codex --source visible --lines 40 2>/dev/null || true)"
  if grep -qiE "trust this folder|do you trust" <<<"$screen"; then
    echo "BLOCKED: Codex is asking whether to trust $repo (a one-time decision, saved by Codex)."
    echo "Ask the user to answer it in the Codex pane ($pane), then run: scripts/team/codex-up.sh $slug"
    exit 3
  fi
  if grep -qE "Ask Codex to do anything" <<<"$screen"; then ready=1; break; fi
  sleep 1
done
if [[ $ready != 1 ]]; then
  echo "WARNING: Codex's input box did not appear within 45s. Check: herdr agent read codex --source visible"
  exit 4
fi
sleep 2   # let Codex finish loading tools before the first message

cat <<EOF
worktree: $wt
branch:   $codex_branch
board:    $board
pane:     $pane
agent:    codex
EOF
exit $status
