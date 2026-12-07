#!/usr/bin/env bash
# The team's input box: everything typed here goes to Claude (the lead). Runs in the bottom pane of
# the layout built by scripts/team/start.sh.
#
# A background watcher prints a notice here when an agent is waiting on you (an approval, a
# question, or a one-time "trust this folder" screen), so you can answer without leaving the box.
set -uo pipefail
here="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"; source "$here/lib.sh"
team_need_herdr

hist="${XDG_STATE_HOME:-$HOME/.local/state}/zenres-team/inbox_history"
mkdir -p "$(dirname "$hist")"; touch "$hist"; history -r "$hist"; HISTFILE="$hist"

c_dim=$'\e[2m'; c_b=$'\e[1m'; c_y=$'\e[33m'; c_g=$'\e[32m'; c_r=$'\e[31m'; c_0=$'\e[0m'

help() {
  cat <<EOF
${c_b}Type a goal or message and press Enter. It goes to Claude, who plans and runs the team.${c_0}
${c_dim}End a line with \\ to keep typing on the next line.
  /yes [agent]      approve or confirm what an agent is asking (default: lead)
  /no [agent]       decline or cancel (Esc)
  /keys <agent> <k> send keys, e.g. /keys lead 2   or   /keys codex down enter
  /stop             interrupt Claude (Esc)
  /status           show each agent's state
  /focus <agent>    jump to an agent's pane (come back with your pane-switch keys)
  /help             this list
Agents: lead (Claude), codex (Codex), agy (Antigravity)${c_0}
EOF
}

# Answer "yes" on whatever menu the agent shows: move the selection to the first Yes / Trust / Allow /
# Approve / Proceed option, then press Enter. Menus differ (Claude's trust screen pre-selects "No"),
# so a bare Enter is not safe.
answer_yes() {
  local pane="$1" screen sel=-1 yes=-1 i=0 line
  screen="$(herdr pane read "$pane" --source visible --lines 40 2>/dev/null)"
  while IFS= read -r line; do
    if [[ "$line" =~ ^[[:space:]]*(❯|›|\>)[[:space:]]+[^[:space:]] ]] && ! grep -qiE "ask codex|type here" <<<"$line"; then sel=$i; fi
    if (( yes < 0 )) && grep -qiE "^[[:space:]]*(❯|›|>)?[[:space:]]*([0-9]+\.[[:space:]]*)?(yes|trust and continue|allow|approve|proceed)" <<<"$line"; then yes=$i; fi
    i=$((i+1))
  done <<<"$screen"
  local keys=()
  if (( sel >= 0 && yes >= 0 )); then
    local d=$((yes - sel)); (( d > 8 || d < -8 )) && d=0
    while (( d > 0 )); do keys+=(down); d=$((d-1)); done
    while (( d < 0 )); do keys+=(up); d=$((d+1)); done
  fi
  keys+=(enter)
  herdr pane send-keys "$pane" "${keys[@]}" >/dev/null && echo "${c_dim}sent ${keys[*]}${c_0}"
}

agent_name() { case "${1:-lead}" in lead|claude) echo lead ;; codex) echo codex ;; agy|antigravity|gemini) echo agy ;; *) return 1 ;; esac; }

status_line() {
  local out="" n s
  for n in lead codex agy; do
    read -r s _ <<<"$(team_agent_state "$n")"
    case "$s" in
      working) s="${c_y}working${c_0}" ;; blocked) s="${c_r}needs you${c_0}" ;;
      idle|done) s="${c_g}$s${c_0}" ;; none) s="${c_dim}off${c_0}" ;;
    esac
    out+="  $n: $s"
  done
  echo "$out"
}

# Background watcher: announce agents that are waiting on the user, once per episode.
watch_agents() {
  declare -A said=()
  while sleep 2; do
    for n in lead codex agy; do
      read -r s _ <<<"$(team_agent_state "$n")"
      [[ "$s" == none ]] && { said[$n]=""; continue; }
      why=""
      if [[ "$s" == blocked ]]; then why="is waiting for your answer (see its pane)"
      elif team_screen "$n" 30 | grep -qiE "$TEAM_TRUST_REGEX"; then why="is asking whether to trust the ZENRES folder (one-time)"; fi
      if [[ -n "$why" && "${said[$n]:-}" != 1 ]]; then
        printf '\n%s⚠ %s %s.%s  Type %s/yes %s%s to approve, %s/no %s%s to decline.\n› ' \
          "$c_r" "$n" "$why" "$c_0" "$c_b" "$n" "$c_0" "$c_b" "$n" "$c_0"
        said[$n]=1
      elif [[ -z "$why" ]]; then said[$n]=""; fi
    done
  done
}

clear
printf '%sZENRES team%s  ·  Claude leads · Codex (GPT-6-Sol high) · Antigravity (Gemini 4 Hydrogen xhigh)\n' "$c_b" "$c_0"
echo "${c_dim}Type your goal below. /help for commands.${c_0}"
watch_agents & watcher=$!
trap 'kill $watcher 2>/dev/null' EXIT

while true; do
  msg=""
  IFS= read -e -r -p "› " line || break
  while [[ "$line" == *\\ ]]; do msg+="${line%\\}"$'\n'; IFS= read -e -r -p "  " line || break; done
  msg+="$line"
  [[ -z "${msg//[[:space:]]/}" ]] && continue
  history -s "$msg"; history -w "$hist"

  if [[ "$msg" == /* ]]; then
    read -r cmd a1 rest <<<"$msg"
    case "$cmd" in
      /help) help ;;
      /status) status_line ;;
      /stop) herdr agent send-keys lead esc >/dev/null && echo "${c_dim}sent Esc to Claude${c_0}" ;;
      /yes|/no)
        n="$(agent_name "${a1:-lead}")" || { echo "unknown agent: $a1"; continue; }
        p="$(herdr agent get "$n" 2>/dev/null | jq -r '.result.agent.pane_id // empty')"
        [[ -n "$p" ]] || p="$(team_pane_by_label "$(team_label "$n")")"
        [[ -n "$p" ]] || { echo "${c_r}$n is not running${c_0}"; continue; }
        if [[ "$cmd" == /yes ]]; then answer_yes "$p"; else herdr pane send-keys "$p" esc >/dev/null && echo "${c_dim}sent esc to $n${c_0}"; fi ;;
      /keys)
        n="$(agent_name "$a1")" || { echo "usage: /keys <agent> <key...>"; continue; }
        # shellcheck disable=SC2086
        herdr pane send-keys "$(herdr agent get "$n" | jq -r '.result.agent.pane_id')" $rest >/dev/null \
          && echo "${c_dim}sent '$rest' to $n${c_0}" ;;
      /focus)
        n="$(agent_name "${a1:-lead}")" || { echo "unknown agent: $a1"; continue; }
        herdr agent focus "$n" >/dev/null || echo "${c_r}$n is not running${c_0}" ;;
      *) echo "unknown command; /help lists them" ;;
    esac
    continue
  fi

  read -r s _ <<<"$(team_agent_state lead)"
  if [[ "$s" == none ]]; then echo "${c_r}Claude isn't running. Restart the team with scripts/team/start.sh.${c_0}"; continue; fi
  if [[ "$s" == blocked ]]; then echo "${c_r}Claude is waiting on a question or approval first. Answer it with /yes, /no or /keys lead <key>.${c_0}"; continue; fi
  if out="$("$here/agent-say.sh" lead "$msg" 2>&1)"; then echo "${c_dim}→ Claude ($out)${c_0}"; else echo "${c_r}$out${c_0}"; fi
done
