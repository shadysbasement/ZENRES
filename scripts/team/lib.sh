# Shared settings and helpers for scripts/team/*. Source it; don't run it.
#
# Partner agents. Change models and effort here; every script reads them from this file.
TEAM_PARTNERS=(codex agy)
team_kind()  { case "$1" in codex) echo codex ;; agy) echo agy ;; *) return 1 ;; esac; }
team_label() { case "$1" in lead) echo "Claude · lead" ;; codex) echo "Codex · GPT-6-Sol high" ;; agy) echo "Antigravity · Gemini 4 Hydrogen xhigh" ;; inbox) echo "› type here" ;; esac; }
# Native CLI arguments. $1 = the board folder the agent may write reports to.
team_args() {
  case "$2" in
    # Codex: GPT-6-Sol, high reasoning; workspace-write sandbox with approvals sent to Codex's auto-reviewer.
    codex) printf '%s\0' -m gpt-6-sol -c 'model_reasoning_effort="high"' --approve-for-me --add-dir "$1" ;;
    # Antigravity: Gemini 4 Hydrogen at xhigh effort; auto mode, no permission prompts (user request 2026-12-07), still inside its terminal sandbox.
    agy)   printf '%s\0' --model gemini-4-hydrogen-xhigh --effort xhigh --mode auto --dangerously-skip-permissions --sandbox --add-dir "$1" ;;
  esac
}
# The model each partner is configured to use (for availability checks).
team_model() { case "$1" in codex) echo gpt-6-sol ;; agy) echo gemini-4-hydrogen-xhigh ;; esac; }
# Is the model in the agent's current catalog? (Codex refreshes ~/.codex/models_cache.json at start-up.)
team_model_available() {
  case "$1" in
    codex) jq -e --arg m "$(team_model codex)" '[.models[].slug] | index($m)' "$HOME/.codex/models_cache.json" >/dev/null 2>&1 ;;
    *) return 0 ;;
  esac
}
# Text that shows the agent's input box is ready (empty = rely on herdr's idle state only).
team_ready_regex() { case "$1" in codex) echo "Ask Codex to do anything" ;; *) echo "" ;; esac; }
TEAM_TRUST_REGEX='trust this folder|do you trust|trust the contents'

TEAM_SESSION="${TEAM_SESSION:-zenres}"
TEAM_WORKSPACE_LABEL="ZENRES team"

team_repo() {
  local r; r="$(git -C "${1:-$PWD}" rev-parse --path-format=absolute --git-common-dir)" || return 1
  dirname "$r"
}
team_need_herdr() { [[ "${HERDR_ENV:-}" == 1 ]] || { echo "error: not running inside a herdr pane (HERDR_ENV != 1)" >&2; exit 1; }; }

# Pane id with the given label in the caller's workspace (empty if none).
team_pane_by_label() {
  herdr pane list --workspace "${HERDR_WORKSPACE_ID:-}" 2>/dev/null \
    | jq -r --arg l "$1" '.result.panes[] | select(.label == $l) | .pane_id' | head -1
}
# "<status> <state_change_seq>" for a live agent, or "none 0".
team_agent_state() {
  herdr agent get "$1" 2>/dev/null | jq -r '.result.agent | "\(.agent_status) \(.state_change_seq)"' 2>/dev/null || echo "none 0"
}
# True when the pane's shell itself is in the foreground (no agent or command running).
team_shell_idle() {
  herdr pane process-info --pane "$1" 2>/dev/null \
    | jq -e '.result.process_info | .foreground_process_group_id == .shell_pid' >/dev/null
}
team_screen() { herdr agent read "$1" --source visible --lines "${2:-40}" 2>/dev/null || herdr pane read "$1" --source visible --lines "${2:-40}" 2>/dev/null; }
