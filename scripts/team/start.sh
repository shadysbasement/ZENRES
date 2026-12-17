#!/usr/bin/env bash
# Open the ZENRES team in herdr: Claude, Codex and Antigravity in three equal columns, each headed by
# its logo and live status, with one input box along the bottom. Everything you type in the box goes
# to Claude.
#
#   zenres-team [--reset]       (a link to this script; or run scripts/team/start.sh)
#
# Inside herdr: adds a "ZENRES team" workspace to the herdr you are in and switches to it.
# In a normal terminal: opens its own herdr session ("zenres") and attaches to it.
# Running it again goes back to the same workspace and restarts anything that has exited.
# --reset rebuilds the layout (this restarts Claude). An older layout is rebuilt automatically
# unless Claude is busy.
set -euo pipefail
here="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"; source "$here/lib.sh"
repo="$(cd "$here/../.." && pwd)"
reset=0; [[ "${1:-}" == --reset ]] && reset=1

inside=0; [[ "${HERDR_ENV:-}" == 1 ]] && inside=1
if [[ $inside == 1 ]]; then H=(herdr); else H=(herdr --session "$TEAM_SESSION"); fi

if [[ $inside == 0 ]] && ! "${H[@]}" workspace list >/dev/null 2>&1; then
  (cd "$repo" && setsid "${H[@]}" server >/dev/null 2>&1 &)
  for _ in $(seq 1 50); do "${H[@]}" workspace list >/dev/null 2>&1 && break; sleep 0.2; done
fi

find_ws() { "${H[@]}" workspace list | jq -r --arg l "$TEAM_WORKSPACE_LABEL" '.result.workspaces[] | select(.label == $l) | .workspace_id' | head -1; }
pane_labeled() { "${H[@]}" pane list --workspace "$ws" | jq -r --arg l "$1" '.result.panes[] | select(.label == $l) | .pane_id' | head -1; }
header_label() { case "$1" in lead) echo "Claude" ;; codex) echo "Codex" ;; agy) echo "Antigravity" ;; esac; }
split() { "${H[@]}" pane split "$1" --direction "$2" --ratio "$3" --cwd "$repo" "${@:4}" | jq -r .result.pane.pane_id; }

ws="$(find_ws)"

# Rebuild an old or broken layout (or on --reset), unless Claude is in the middle of work.
if [[ -n "$ws" ]] && { [[ $reset == 1 ]] || [[ -z "$(pane_labeled "$(header_label lead)")" ]]; }; then
  if [[ "$("${H[@]}" agent get lead 2>/dev/null | jq -r '.result.agent.agent_status // "none"')" == working && $reset == 0 ]]; then
    echo "Claude is busy, so the old layout is kept for now. Run 'zenres-team --reset' when it's done." >&2
  else
    "${H[@]}" workspace close "$ws" >/dev/null; ws=""
  fi
fi

if [[ -z "$ws" ]]; then
  created="$("${H[@]}" workspace create --cwd "$repo" --label "$TEAM_WORKSPACE_LABEL" --focus)"
  ws="$(jq -r .result.workspace.workspace_id <<<"$created")"
  top="$(jq -r .result.root_pane.pane_id <<<"$created")"
  inbox="$(split "$top" down 0.86 --focus)"           # full-width input box along the bottom
  col2="$(split "$top" right 0.3334 --no-focus)"       # three equal columns
  col3="$(split "$col2" right 0.5 --no-focus)"
  lead="$(split "$top" down 0.16 --no-focus)"          # in each column: header on top, agent below
  codex="$(split "$col2" down 0.16 --no-focus)"
  agy="$(split "$col3" down 0.16 --no-focus)"
  for a in lead codex agy; do "${H[@]}" pane rename "${!a}" "$(team_label "$a")" >/dev/null; done
  "${H[@]}" pane rename "$top" "$(header_label lead)" >/dev/null
  "${H[@]}" pane rename "$col2" "$(header_label codex)" >/dev/null
  "${H[@]}" pane rename "$col3" "$(header_label agy)" >/dev/null
  "${H[@]}" pane rename "$inbox" "$(team_label inbox)" >/dev/null
  "${H[@]}" pane run "$codex" "clear && echo 'Codex: waiting for Claude to assign work'" >/dev/null
  "${H[@]}" pane run "$agy" "clear && echo 'Antigravity: waiting for Claude to assign work'" >/dev/null
fi

lead="$(pane_labeled "$(team_label lead)")"; inbox="$(pane_labeled "$(team_label inbox)")"
runs() { "${H[@]}" pane process-info --pane "$1" 2>/dev/null | grep -q "$2"; }

# Logo headers.
for a in lead codex agy; do
  p="$(pane_labeled "$(header_label "$a")")"
  [[ -n "$p" ]] && ! runs "$p" logo.sh && "${H[@]}" pane run "$p" "exec '$here/logo.sh' $a" >/dev/null
done

# Claude, the lead. Your normal Claude Code settings and permission mode apply. Fresh panes need a
# moment before their shell takes input, so retry. A one-time trust screen leaves Claude "not
# ready"; the input box shows it and /yes lead answers it.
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
[[ -n "$inbox" ]] && ! runs "$inbox" inbox.sh && "${H[@]}" pane run "$inbox" "exec '$here/inbox.sh'" >/dev/null

if [[ $inside == 1 ]]; then
  "${H[@]}" workspace focus "$ws" >/dev/null
  echo "ZENRES team is open in the \"$TEAM_WORKSPACE_LABEL\" workspace. Type in the box at the bottom."
else
  exec "${H[@]}"
fi
