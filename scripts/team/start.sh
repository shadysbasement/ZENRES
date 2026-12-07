#!/usr/bin/env bash
# Open the ZENRES team in herdr: Claude (lead) on the left, Codex and Antigravity on the right, and
# one input box along the bottom. Everything you type in the box goes to Claude.
#
#   scripts/team/start.sh            (or the `zenres-team` command, if linked into your PATH)
#
# Inside herdr: adds a "ZENRES team" workspace to the herdr you are in and switches to it.
# In a normal terminal: opens its own herdr session ("zenres") and attaches to it.
# Running it again goes back to the same workspace, and restarts Claude or the input box if either
# has exited.
set -euo pipefail
here="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"; source "$here/lib.sh"
repo="$(cd "$here/../.." && pwd)"

inside=0; [[ "${HERDR_ENV:-}" == 1 ]] && inside=1
if [[ $inside == 1 ]]; then H=(herdr); else H=(herdr --session "$TEAM_SESSION"); fi

if [[ $inside == 0 ]] && ! "${H[@]}" workspace list >/dev/null 2>&1; then
  (cd "$repo" && setsid "${H[@]}" server >/dev/null 2>&1 &)
  for _ in $(seq 1 50); do "${H[@]}" workspace list >/dev/null 2>&1 && break; sleep 0.2; done
fi

ws="$("${H[@]}" workspace list | jq -r --arg l "$TEAM_WORKSPACE_LABEL" '.result.workspaces[] | select(.label == $l) | .workspace_id' | head -1)"
label_pane() { "${H[@]}" pane list --workspace "$ws" | jq -r --arg l "$(team_label "$1")" '.result.panes[] | select(.label == $l) | .pane_id' | head -1; }

if [[ -z "$ws" ]]; then
  created="$("${H[@]}" workspace create --cwd "$repo" --label "$TEAM_WORKSPACE_LABEL" --focus)"
  ws="$(jq -r .result.workspace.workspace_id <<<"$created")"
  lead="$(jq -r .result.root_pane.pane_id <<<"$created")"
  inbox="$("${H[@]}" pane split "$lead" --direction down --ratio 0.85 --cwd "$repo" --focus | jq -r .result.pane.pane_id)"
  codex="$("${H[@]}" pane split "$lead" --direction right --ratio 0.6 --cwd "$repo" --no-focus | jq -r .result.pane.pane_id)"
  agy="$("${H[@]}" pane split "$codex" --direction down --ratio 0.5 --cwd "$repo" --no-focus | jq -r .result.pane.pane_id)"
  for p in lead inbox codex agy; do "${H[@]}" pane rename "${!p}" "$(team_label "$p")" >/dev/null; done
  "${H[@]}" pane run "$codex" "clear && echo 'Codex: waiting for Claude to assign work'" >/dev/null
  "${H[@]}" pane run "$agy" "clear && echo 'Antigravity: waiting for Claude to assign work'" >/dev/null
else
  lead="$(label_pane lead)"; inbox="$(label_pane inbox)"
fi

# Claude, the lead. Your normal Claude Code settings and permission mode apply.
# Fresh panes need a moment before their shell takes input, so retry. A one-time trust screen
# leaves Claude "not ready"; the input box shows it and /yes lead answers it.
lead_running() { "${H[@]}" pane list --workspace "$ws" | jq -e --arg p "$lead" '.result.panes[] | select(.pane_id == $p) | .agent != null' >/dev/null; }
if [[ -n "$lead" ]] && ! lead_running; then
  for _ in 1 2 3 4 5; do
    sleep 1.5
    out="$("${H[@]}" agent start lead --kind claude --pane "$lead" --timeout 90000 2>&1)" || true
    grep -qE '"agent_started"|agent_not_ready' <<<"$out" && break
    lead_running && break
  done
fi

# The input box.
if [[ -n "$inbox" ]] && ! "${H[@]}" pane process-info --pane "$inbox" 2>/dev/null | grep -q inbox.sh; then
  "${H[@]}" pane run "$inbox" "exec '$here/inbox.sh'" >/dev/null
fi

if [[ $inside == 1 ]]; then
  "${H[@]}" workspace focus "$ws" >/dev/null
  echo "ZENRES team is open in the \"$TEAM_WORKSPACE_LABEL\" workspace. Type in the box at the bottom."
else
  exec "${H[@]}"
fi
