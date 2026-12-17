#!/usr/bin/env bash
# Header for one column of the team layout: the agent's logo, name, model and live status.
#
#   scripts/team/logo.sh <lead|codex|agy>
#
# Runs in the small pane at the top of each column (see start.sh). Redraws when the pane is resized
# or the agent's status changes. The logos are simple block-art renditions in each brand's colours.
set -uo pipefail
here="$(cd "$(dirname "$(readlink -f "$0")")" && pwd)"; source "$here/lib.sh"
who="${1:-lead}"

rgb() { printf '\e[38;2;%d;%d;%dm' "$((16#${1:1:2}))" "$((16#${1:3:2}))" "$((16#${1:5:2}))"; }
R=$'\e[0m'; B=$'\e[1m'; D=$'\e[2m'

case "$who" in
  lead)
    c="$(rgb '#D97757')"
    logo=("  ${c}▄ █ ▄${R}  " " ${c}▀█████▀${R} " " ${c}▄█████▄${R} " "  ${c}▀ █ ▀${R}  ")
    name="Claude"; model="Claude Code"; detail="team lead"; logo_mark="${c}✻${R}" ;;
  codex)
    w="$(rgb '#F2F2F2')"
    logo=("  ${w}▄▀▀▀▄${R}  " " ${w}█ ▄▀▄ █${R} " " ${w}█ ▀▄▀ █${R} " "  ${w}▀▄▄▄▀${R}  ")
    name="Codex"; model="GPT-6-Sol"; detail="high reasoning"; logo_mark="${w}⬡${R}" ;;
  agy)
    b="$(rgb '#4285F4')"; r="$(rgb '#EA4335')"; y="$(rgb '#FBBC05')"; g="$(rgb '#34A853')"
    logo=("   ${b}▄${r}█${y}▄${R}   " "  ${b}█▀${R} ${y}▀${g}█${R}  " " ${b}█▀${R}   ${g}▀█${R} " " ${b}▀${R}     ${g}▀${R} ")
    name="Antigravity"; model="Gemini 4 Hydrogen"; detail="xhigh effort"; logo_mark="${b}▲${R}" ;;
  *) echo "usage: $0 <lead|codex|agy>" >&2; exit 2 ;;
esac
logo_w=9   # visible width of each logo row

status_text() {
  local s; read -r s _ <<<"$(team_agent_state "$who")"
  case "$s" in
    working) printf '%s● working%s' "$(rgb '#E5A50A')" "$R" ;;
    blocked) printf '%s● needs you%s' "$(rgb '#E5484D')" "$R" ;;
    idle|done) printf '%s● ready%s' "$(rgb '#46A758')" "$R" ;;
    none) printf '%s○ waiting for work%s' "$D" "$R" ;;
    *) printf '%s○ %s%s' "$D" "$s" "$R" ;;
  esac
}

draw() {
  local cols rows st pad top i line
  if [[ -n "${LOGO_PREVIEW:-}" ]]; then read -r rows cols <<<"$LOGO_PREVIEW"
  else read -r rows cols < <(stty size 2>/dev/null || echo "6 40"); fi
  st="$(status_text)"
  local frame=""
  local need=${#model}; (( ${#detail} > need )) && need=${#detail}; (( need < 18 )) && need=18   # 18 = "○ waiting for work"
  if (( rows >= 4 && cols >= logo_w + 3 + need )); then
    # Logo on the left; name, model, setting and status beside it, centred as a block.
    local text=("${B}${name}${R}" "${model}" "${D}${detail}${R}" "$st")
    pad=$(( (cols - logo_w - 2 - need) / 2 )); (( pad < 0 )) && pad=0
    top=$(( (rows - 4) / 2 )); (( top < 0 )) && top=0
    for ((i = 0; i < top; i++)); do frame+=$'\n'; done
    for i in 0 1 2 3; do
      frame+="$(printf '%*s' "$pad" '')${logo[i]}  ${text[i]}"
      (( i < 3 )) && frame+=$'\n'      # no newline after the last row, or the pane scrolls
    done
  else
    # Too small for the logo: one centred line that never wraps. Name and status first; the
    # model only if it fits.
    local st_plain; st_plain="$(sed 's/\x1b\[[0-9;]*m//g' <<<"$st")"
    local mark="${logo_mark}" len
    line="${mark} ${B}${name}${R}  $st"; len=$(( 2 + ${#name} + 2 + ${#st_plain} ))
    if (( len + 3 + ${#model} <= cols )); then
      line="${mark} ${B}${name}${R} ${D}${model}${R}  $st"; len=$(( len + 1 + ${#model} ))
    elif (( len > cols )); then
      line="${mark} ${B}${name}${R}  ${st%% *}${R}"; len=$(( 2 + ${#name} + 3 ))
    fi
    pad=$(( (cols - len) / 2 )); (( pad < 0 )) && pad=0
    top=$(( (rows - 1) / 2 )); (( top < 0 )) && top=0
    for ((i = 0; i < top; i++)); do frame+=$'\n'; done
    frame+="$(printf '%*s' "$pad" '')$line"
  fi
  if [[ "$frame" != "${last:-}" || "${force:-0}" == 1 ]]; then
    printf '\e[H\e[2J%s' "$frame"; last="$frame"; force=0
  fi
}

# LOGO_PREVIEW="rows cols" draws one frame at that size and exits (for checking the art).
if [[ -n "${LOGO_PREVIEW:-}" ]]; then force=1; draw; echo; exit 0; fi

printf '\e[?25l'                                  # hide the cursor
trap 'printf "\e[?25h"' EXIT
trap 'force=1; draw' WINCH
force=1
while true; do draw; sleep 2 & wait $!; done
