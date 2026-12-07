---
name: team
description: Lead a ZENRES task as a two-agent team with Codex in herdr. Use when running inside herdr (HERDR_ENV=1) and the user gives a goal for the ZENRES project, or types /team <goal>. Claude plans, splits the work, runs Codex in a neighbouring pane, builds its own share, reviews and merges, verifies, and commits. It stops before pushing, opening PRs, merging into live branches or deploying.
---

# Team mode: Claude leads, Codex partners

Read the team rules in `AGENTS.md` ("Working as a team") first. This file is the lead's playbook. Keep the user informed with one short line at each phase change, not a running commentary.

## 0. Preflight

```bash
test "${HERDR_ENV:-}" = 1 || echo "NOT IN HERDR"
git status --porcelain
git fetch -q origin
```

- If you're not in herdr, tell the user that team mode needs Claude started inside herdr, then ask whether to do the work solo.
- If the main checkout has uncommitted changes you didn't make, ask the user before touching branches.
- If the goal is a quick single change (one file, a few minutes), do it solo and say so. Team mode is for work with two or more independent parts.

## 1. Plan

1. Restate the goal in a line or two, along with what "done" looks like. If something is a product call (pricing, legal text, claims about live features), ask the user now, in one batch of questions, before any building.
2. Survey the code that matters. Read the real files instead of guessing.
3. Pick a short slug, for example `pricing-inr`. Create the lead branch from the live branch, unless the user named another base:
   ```bash
   git switch -c team/<slug> origin/feat/auth-payments-mode-revamp
   ```
4. Split the work into **tracks** that don't share files. A good split:
   - Codex gets self-contained work with a clear end: a component, a service endpoint plus tests, a refactor, a test suite, a migration.
   - You keep integration, cross-cutting decisions, copy, anything ambiguous, and the final wiring.
   - If the work can't be split without sharing files, sequence it: Codex does part A, and you do part B after merging A.
5. Write `.team/<slug>/BOARD.md`:

   ```markdown
   # <goal>
   Base: origin/feat/auth-payments-mode-revamp → team/<slug>
   ## Done means
   - [ ] ...
   ## Tracks
   | # | Owner | Paths it may change | Deliverable | Status |
   |---|-------|--------------------|-------------|--------|
   ## Decisions
   ## Open questions
   ```

## 2. Start Codex

```bash
scripts/team/codex-up.sh <slug>
```

The script creates the worktree `../ZENRES-team/<slug>-codex` on branch `team/<slug>-codex`, runs `npm ci` there, splits a pane next to you and starts Codex as the agent `codex`, using `--approve-for-me` and with the board folder writable.

- The script waits until Codex's input box appears. Exit code 3 means Codex is showing its one-time "Trust this folder?" screen (already accepted for `/home/shady/ZENRES` on this machine). Ask the user to choose in the Codex pane, then rerun the script. Exit code 4 means Codex didn't finish starting. Read its screen.
- If it reports `agent_not_ready`, or Codex shows any other approval screen, check with `herdr agent read codex --source visible --lines 60`. Don't answer security or trust prompts yourself. Tell the user what it asks and let them decide. Once that's settled, `herdr agent wait codex --timeout 60000`.
- If `codex` is already running from an earlier task, check `herdr agent get codex` and whether its pane is in the right worktree. If not, ask the user before closing it.

## 3. Brief Codex, then build your own track in parallel

Write `.team/<slug>/codex-brief-<n>.md` with absolute paths throughout:

- The goal in two lines, and a link to the board.
- Its track: exactly which paths it may change, and what it must not touch.
- The relevant facts you already found (files, functions, conventions), so it doesn't spend time re-discovering them.
- Acceptance criteria and the checks to run (for example `npm run check -w @zevra/web-app`, `npm test -w @zevra/web-app`, `make test-go`).
- The reminder: no git writes. Write the report to `<repo>/.team/<slug>/codex-report-<n>.md` using the AGENTS.md format, then end with one line giving its path.

Send it without waiting, then start on your own track. Always message Codex through `codex-say.sh`, never raw `herdr agent prompt`. herdr can report success while the text sits unsent in Codex's input box, and the helper checks Codex really started:

```bash
scripts/team/codex-say.sh "You are the partner engineer on a ZENRES team task. Read and follow your brief: <abs path to codex-brief-<n>.md>. Follow AGENTS.md. When finished, write your report where the brief says and reply with only its path."
```

Exit codes: 0 means sent, 3 means Codex is blocked on a question (read it), and 4 means it wouldn't start (read its screen and fix before going on).

## 4. Collect, review, merge

When your track is done (or you're blocked on Codex):

```bash
herdr agent wait codex --timeout 1800000      # settles on idle / done / blocked
herdr agent read codex --source recent-unwrapped --lines 80
```

- `blocked` means Codex is at a question or approval screen. Read it. Answer only questions about the task itself. Bring anything about permissions, network, credentials or security to the user.
- If the wait times out, Codex is still working. Read its pane to see progress, then wait again.

Then read the report and review the actual diff. Don't take the report's word for it:

```bash
git -C ../ZENRES-team/<slug>-codex status --short
git -C ../ZENRES-team/<slug>-codex diff
```

Check that it stayed within its paths, didn't introduce bugs, followed the conventions, and that its checks really ran. If it needs fixes, write `codex-brief-<n+1>.md` with specific findings (file:line, what's wrong, what to do) and send it with `codex-say.sh` the same way. Cap this at about three rounds, then finish the work yourself.

When the diff is good, commit it in the worktree and merge it into your branch:

```bash
git -C ../ZENRES-team/<slug>-codex add -A
git -C ../ZENRES-team/<slug>-codex commit -m "<imperative summary>" -m "Written by Codex, reviewed by Claude."
git merge --no-ff team/<slug>-codex -m "Merge Codex track: <summary>"
```

If Codex has another track, bring its worktree up to date first (`git -C ../ZENRES-team/<slug>-codex merge team/<slug>`), then brief it.

## 5. Cross-review

Commit your own track, then ask Codex to review everything:

```bash
scripts/team/codex-say.sh "Review the combined change for correctness bugs, regressions and missed acceptance criteria: run 'git -C <repo> diff origin/feat/auth-payments-mode-revamp...team/<slug>' and read the board <abs path>. Report only findings that need action, with file:line, in <repo>/.team/<slug>/codex-review.md, then reply with its path." --wait 900000
```

Fix what's real. Note on the board anything you chose not to fix, and why.

## 6. Verify, commit, report, stop

Run the checks for everything touched, from the main checkout:

- `npm run check`, `npm test` and `npm run lint:palette` for web changes. Also `npm run build` when routes, config or assets changed.
- `make test-go` for `services/` changes, and `make test-worker` for `services/intel-worker`.
- Playwright only if its browsers are installed. Otherwise say it wasn't run.

Make sure everything is committed on `team/<slug>`. Then **stop** and report to the user:

- what was built, and who did which part
- checks run, with their real results
- decisions made, and open questions
- the branch name, and that nothing was pushed, merged or deployed

Offer the next step (push and open a PR into the live branch) and wait for their answer. Leave Codex running for follow-ups. Once the user is done with the task, clean up with `scripts/team/codex-down.sh <slug>`.

## Efficiency rules

- Brief Codex as early as possible, and never sit idle waiting on it when you have your own track to do.
- Give Codex facts and file paths, not vague goals. A precise brief saves more time than anything else.
- One Codex at a time (the agent is named `codex`). Don't start more agents unless the user asks.
- Don't relay Codex's whole report to the user. Summarize.
