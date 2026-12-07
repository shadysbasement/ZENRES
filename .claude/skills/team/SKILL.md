---
name: team
description: Lead a ZENRES task as a three-agent team in herdr, with Codex (GPT-6-Sol, high) and Antigravity (Gemini 4 Hydrogen, xhigh) as partners. Use when running inside herdr (HERDR_ENV=1) and the user gives a goal for the ZENRES project, or types /team <goal>. Claude plans, splits the work, briefs both partners, builds its own share, reviews and merges, verifies, and commits. It stops before pushing, opening PRs, merging into live branches or deploying.
---

# Team mode: Claude leads, Codex and Antigravity partner

Read the team rules in `AGENTS.md` ("Working as a team") first. This file is the lead's playbook.

The user types into the input box at the bottom of the herdr layout (`scripts/team/start.sh`), and it arrives here as your prompt. The user is watching your pane, so keep them informed with one short line at each phase change. When you need a decision from them, ask in your pane and they'll answer through the box.

Agents (herdr names): `lead` (you), `codex`, `agy`. The models and flags live in `scripts/team/lib.sh`, so don't override them.

## 0. Preflight

```bash
test "${HERDR_ENV:-}" = 1 || echo "NOT IN HERDR"
git status --porcelain
git fetch -q origin
```

- If you're not in herdr, say that team mode needs `scripts/team/start.sh`, then ask whether to work solo.
- If there are uncommitted changes you didn't make, ask before touching branches.
- If the job is a quick single change (one file, a few minutes), do it solo and say so. Use one partner for work with two independent parts, and both for three or more.

## 1. Plan

1. Restate the goal and what "done" looks like. Ask product calls up front, in one batch: pricing, legal text, claims about live features.
2. Read the code that matters rather than guessing.
3. Pick a slug, for example `pricing-inr`, and branch from the live branch, unless the user named another base:
   ```bash
   git switch -c team/<slug> origin/feat/auth-payments-mode-revamp
   ```
4. Split the work into **tracks that don't share files**. Play to each agent's strengths:
   - **Codex** (GPT-6-Sol, high): backend and Go services, data and migrations, tests, refactors, tricky logic.
   - **Antigravity** (Gemini 4 Hydrogen, xhigh): front-end and Svelte UI, visual polish, copy-heavy pages, broad research or audits across many files.
   - **You**: integration, shared types and contracts between tracks, decisions, anything ambiguous, and the final wiring.

   If two tracks need a shared contract (an API shape, a type, props), write it on the board first so both build against it. If the work can't be split without sharing files, run the tracks one after another.
5. Write `.team/<slug>/BOARD.md`:

   ```markdown
   # <goal>
   Base: origin/feat/auth-payments-mode-revamp → team/<slug>
   ## Done means
   - [ ] ...
   ## Contracts
   ## Tracks
   | # | Owner (lead/codex/agy) | Paths it may change | Deliverable | Status |
   |---|------------------------|--------------------|-------------|--------|
   ## Decisions
   ## Open questions
   ```

## 2. Start the partners you need

```bash
scripts/team/agent-up.sh codex <slug>
scripts/team/agent-up.sh agy <slug>
```

Each one gets its own worktree (`../ZENRES-team/<slug>-<agent>`, on branch `team/<slug>-<agent>`), runs `npm ci` there, and starts in its pane in the layout with the models and sandbox settings from `lib.sh`. Start them one after the other, not in parallel, so the `npm ci` runs don't fight.

- **Exit 3**: the agent is showing its one-time "trust this folder" screen. Never answer it yourself. Tell the user: "<agent> is asking to trust the ZENRES folder. Type `/yes <agent>` in the box to allow it." Then rerun `agent-up.sh` once they say so.
- **Exit 5**: the agent's configured model isn't available on the user's account. Tell the user, and don't change models yourself. Give that agent's track to the other partner or do it yourself, and say so.
- **Exit 4**: the agent didn't finish starting. Read it with `herdr agent read <agent> --source visible --lines 60`.
- Any approval or permission question from a partner goes to the user. Don't answer those yourself.

## 3. Brief the partners, then build your own track

For each partner, write `.team/<slug>/<agent>-brief-<n>.md` with absolute paths throughout:

- The goal in two lines, and a link to the board and its contracts.
- Its track: exactly which paths it may change, and what it must not touch.
- The facts you already found (files, functions, conventions), so it doesn't re-discover them.
- Acceptance criteria and the checks to run (for example `npm run check -w @zevra/web-app`, `npm test -w @zevra/web-app`, `make test-go`).
- The reminder: no git writes. Write the report to `<repo>/.team/<slug>/<agent>-report-<n>.md` in the AGENTS.md format, then end with one line giving its path.

Send each brief with `agent-say.sh`, never raw `herdr agent prompt`. herdr can report success while the text sits unsent, and the helper checks the message really went through:

```bash
scripts/team/agent-say.sh codex "You are a partner engineer on a ZENRES team task. Read and follow your brief: <abs path>/codex-brief-1.md. Follow AGENTS.md. When finished, write your report where the brief says and reply with only its path."
scripts/team/agent-say.sh agy   "You are a partner engineer on a ZENRES team task. Read and follow your brief: <abs path>/agy-brief-1.md. Follow AGENTS.md. When finished, write your report where the brief says and reply with only its path."
```

Exit codes: 0 means sent, 3 means the agent is blocked on a question (read it), and 4 means it wouldn't start. Then do your own track while they work.

## 4. Collect, review, merge

When your track is done, or you're waiting on a partner:

```bash
herdr agent wait codex --timeout 1800000      # settles on idle / done / blocked
herdr agent read codex --source recent-unwrapped --lines 80
```

Use the same commands for `agy`.

- `blocked`: read the question. Answer it only if it's about the task itself. Bring anything about permissions, network, credentials or security to the user.
- If the wait times out, the agent is still working. Check its progress and wait again.

Read the report, then review the real diff. Don't take the report's word for it:

```bash
git -C ../ZENRES-team/<slug>-<agent> status --short
git -C ../ZENRES-team/<slug>-<agent> diff
```

Check that it stayed within its paths, kept to the contracts, didn't introduce bugs, followed the conventions, and that its checks really ran. If fixes are needed, send `<agent>-brief-<n+1>.md` with exact findings (file:line, what's wrong, what to do). Cap this at about three rounds, then finish the work yourself.

When the diff is good, commit it in that worktree and merge it:

```bash
git -C ../ZENRES-team/<slug>-<agent> add -A
git -C ../ZENRES-team/<slug>-<agent> commit -m "<imperative summary>" -m "Written by <Codex|Antigravity>, reviewed by Claude."
git merge --no-ff team/<slug>-<agent> -m "Merge <agent> track: <summary>"
```

Before giving a partner another track, bring its worktree up to date with `git -C ../ZENRES-team/<slug>-<agent> merge team/<slug>`.

## 5. Cross-review

Commit your own track. Then ask both partners, in parallel, to review the combined change. Each should look hardest at the parts it didn't write:

```bash
scripts/team/agent-say.sh codex "Review the combined change for correctness bugs, regressions and missed acceptance criteria, focusing on the parts you did not write: run 'git -C <repo> diff origin/feat/auth-payments-mode-revamp...team/<slug>' and read the board <abs path>. Report only findings that need action, with file:line, in <repo>/.team/<slug>/codex-review.md, then reply with its path."
```

Send the same message to `agy`, writing to `agy-review.md`. Then run `herdr agent wait` for both. Fix what's real, and note on the board anything you chose not to fix, and why.

## 6. Verify, commit, report, stop

Run the checks for everything touched, from the main checkout:

- `npm run check`, `npm test` and `npm run lint:palette` for web changes. Also `npm run build` when routes, config or assets changed.
- `make test-go` for `services/`, and `make test-worker` for `services/intel-worker`.
- Playwright only if its browsers are installed. Otherwise say it wasn't run.

Make sure everything is committed on `team/<slug>`, then **stop** and report in your pane:

- what was built, and who did which part
- checks run, with their real results
- decisions made, and open questions
- the branch name, and that nothing was pushed, merged or deployed

Offer the next step (push and open a PR into the live branch) and wait. Leave the partners running for follow-ups. Once the user is done with the task, run `scripts/team/agent-down.sh <agent> <slug>` for each partner you started. Their panes stay in the layout for the next task.

## Efficiency rules

- Brief partners as early as possible, and never sit idle while they work.
- Give partners facts and file paths, not vague goals. A precise brief saves more time than anything else.
- One instance per partner (`codex`, `agy`). Don't start extra agents unless the user asks.
- Summarize partners' reports for the user. Don't paste them.
