# ZENRES Development Hub

A multiplayer IDE for a team and its AI agents. Every developer runs their own agents
(Claude Code, Codex, Antigravity) on their own laptop with their own paid plan. A hub on your
server shares what everyone is doing, so the agents and the people work as one team.

```
 Laptop (each developer)                         Vultr VPS
 ┌──────────────────────────────────┐            ┌────────────────────────────┐
 │ ZENRES Development Hub desktop app (Electron)   │   HTTPS /  │ ZENRES Development Hub hub (Node, SQLite) │
 │  editor · files · git · terminal │◄──────────►│  accounts & invites        │
 │  team panel                      │  WebSocket │  sessions & activity log   │
 │ Local engine                     │            │  live-edit relay (Yjs)     │
 │  runs claude / codex / agy       │            │  approvals · memory notes  │
 │  one git branch + worktree each  │            │  collision detection       │
 │  bubblewrap sandbox              │            └────────────────────────────┘
 └──────────────────────────────────┘            Caddy (HTTPS) in front
   Code moves through git (your normal remote). The hub never sees AI logins or keys.
```

## What it does

| Feature | How |
| --- | --- |
| Live co-editing | Files open by several people are shared through Yjs (CRDT): concurrent edits merge, cursors show by name. Autosave keeps each disk in sync. |
| Live now & presence | The top of the team panel shows everyone online, their open file, and every running agent (prompt summary, files touched, elapsed time, and **Watch live**). |
| Shared `dev` sync | Every run starts from freshly fetched `origin/dev`. Approved work merges in a temporary worktree and pushes straight to `origin/dev` (never force-pushed). Clean `dev` checkouts fast-forward automatically; local edits, unsaved live tabs, or other branches are reported in the top repository strip. |
| Live deploy feed | Every push to `dev` triggers GitHub Actions checks, deploys production (`www.zenres.in`, `app.zenres.in`, `zenres-auth`), and updates the live branch. The signed `/api/deploy` webhook streams each 3-step run live into **Deploys** with OS notifications on failure and production success. |
| Everyone's agents at once | Each run happens on the requester's laptop on its own branch `teamide/<user>/<agent>-<id>` in a separate git worktree, so runs never collide on disk. |
| Watch agents live | **Watch live** opens a diff that updates as a teammate's agent writes the file. |
| Shared context | Before every run the agent gets a briefing: agents running now and the files they touch, files teammates have open, latest `dev` updates & deploy status, team memory (with stale flags), handoffs, recent chat. |
| Collision warnings | When an agent touches a file another agent touched or a person has open, both sides are warned and it is logged in the session. |
| Memory | Notes pinned to files by content hash; flagged **stale** when those files change. Agents can leave notes by writing `.teamide/outbox/*.md`. |
| Handoffs | A note addressed to a teammate, with "Start an agent on this". |
| Approvals | Per-session rules: approve before an agent starts, approve before shipping to `dev` and production (on by default). You can approve your own request, and any teammate can approve it for you; a session can switch to teammate-only in its rules. |
| Sandbox | Agents run in bubblewrap: the system is read-only and only the run's worktree (plus the agent's own login folder) is writable. Codex uses its own sandbox (`-s workspace-write`). |
| Crash-safe runs | Each run is saved to `~/.local/share/teamide/runs/<id>/run.json`. If the app quits, crashes or the PC loses power, finished runs come back on the next start (marked **recovered**) with **Review changes** and **Ship**; anything the agent wrote but never committed is committed to its branch first. A ship request that a teammate approves while you were offline still ships. |
| Self-update | Settings → **Updates** checks the hub for a newer app and installs it in one click; with **Install updates automatically** on (default) it downloads in the background and a **Restart to update** button appears in the title bar. |
| Review and ship | **Review** opens every file an agent changed in one tab: a file list with +/− counts (↑/↓ or j/k to move) next to a side-by-side diff, with **Ship to production** in its header. A shipped run's card then follows it through Checks → Deploy → Live, with links to the live site, and **Revert** pushes a commit that undoes it on `dev` (production redeploys without it). |
| Follow mode | Click a teammate in the title bar (or **Follow** in Live now, or `@name` in Ctrl+K) and your editor follows their file and cursor until you press Esc. Breadcrumbs above the editor show who else is in the file and its team notes. |
| Command palette | Ctrl+K searches files, commands, agent runs, people and sessions at once. Prefixes: `>` commands, `@` people, `!` agent runs, `#` sessions, `:` go to line. |
| Design | Frameless window with its own title bar, dark / light / system themes, four accents, interface size (Ctrl +/−), glass or solid surfaces, optional see-through window for compositors with blur, resizable panels and layouts, focus mode (Ctrl+Alt+F), reduce motion. |
| Notifications | The bell collects approvals waiting for you, deploy results, handoffs and messages; toasts can carry an action (**Review**, **Open site**). |
| Resilience | Chat messages queue while offline and send on reconnect; an offline banner explains what still works. A crashed window reloads itself, start-up errors show a screen with **Reload** and **Open logs**, and renderer errors go to `~/.config/teamide/errors.log` (Settings → About → Open logs folder). |
| Self-update | Settings → **Updates** checks the hub for a newer app and installs it in one click; with **Install updates automatically** on (default) it downloads in the background and a **Restart to update** button appears in the title bar. Choose the **stable** or **beta** channel, and **Go back to v…** restores the previous version. |
| IDE basics | Monaco editor with language services, explorer with file icons and git status, image preview, search, git (stage, commit, branch, pull, push, diff, history), command terminal, drag a folder onto the window to open it. |

## Set up the hub on Vultr (admin, once)

Needs a Vultr Ubuntu 24.04 server, a domain with an A record pointing to it, and SSH-key access as a sudo user.

```bash
./deploy/deploy.sh deploy@YOUR_SERVER_IP
ssh deploy@YOUR_SERVER_IP 'sudo bash /opt/teamide-hub/deploy/setup-vps.sh hub.yourteam.com your-name'
```

`setup-vps.sh` installs Node 24 and Caddy, runs the hub as a locked-down systemd service, gets the HTTPS
certificate, opens only ports 22/80/443, turns on automatic security updates and daily backups, and prints
your admin token (shown once). It does not change SSH settings, so it can't lock you out.

Publish the app for teammates to download from the hub:

```bash
(cd app && npm ci && npm run dist)
./deploy/deploy.sh deploy@YOUR_SERVER_IP --appimage
```

Later updates: bump `version` in `app/package.json`, rebuild, and run `deploy.sh ... --appimage` again. It also publishes
`ZENRES-Development-Hub.json` (version and SHA-256), which running apps read through `GET /api/app/latest` to update themselves.

## Join as a teammate

1. Install and sign in to your agent CLIs once, in a normal terminal, with your own plan: `claude`, `codex`, `agy`.
2. Download and start the app:
   ```bash
   curl -LO https://hub.yourteam.com/download/ZENRES-Development-Hub.AppImage && chmod +x ZENRES-Development-Hub.AppImage && ./ZENRES-Development-Hub.AppImage
   ```
3. Enter the hub address, your name and the invite code your admin gave you (Settings → Create invite code).
4. Open your clone of the repository (for example ZENRES) on the `dev` branch. Everyone who opens a clone of the same
   repository (same `origin`) joins the same project. A `.teamide.json` file with `{"project": "zenres", "sharedBranch": "dev"}` sets the project slug and shared sync branch explicitly.

## Using it

- **Overview** (Ctrl+Alt+O) shows recent files, the current branch and saved tab sets. Use **Save set** here or in a tab's context menu. Restoring a set reopens its files alongside your current tabs. The Team Map is still available with Ctrl+M.
- **Focus sprint** in the title bar starts a 15, 25, 45 or 60 minute timer. Pause, resume or finish early from the countdown. Save the files you visited as a tab set from the recap. A sprint lasts for the current window.
- **Bookmarks** live in Explorer. Ctrl+Alt+L toggles the current line. Ctrl+K searches bookmarks and tab sets by name. Ctrl+Shift+T reopens a closed file in this window. Recent paths, bookmarks and tab sets are local to the checkout. They store line numbers, so edits or moves can change what a bookmark points to.
- **Agent prompts** can start with a template from the sparkle button. Ctrl+Alt+I inserts the current file path and line range without copying the code. The agent works on a separate checkout, so local edits may differ. Review the draft before running it. Session chat and agent drafts, including pending attachments, stay in memory when you change sessions. Closing or reloading the window clears them.

- **Stay in sync:** Check the top repository strip (`dev @ <sha> · updated ...`) for the latest shared commit and your local checkout state (`Up to date`, `Auto-pulled just now`, `Behind N, local changes`, or `On <branch>, not dev`). Clean `dev` checkouts auto-pull; click **Pull now** to sync manually.
- **Run an agent:** Session tab → pick Claude Code, Codex or Antigravity → write the prompt → Run. Every run starts from freshly fetched `origin/dev`.
  When it finishes: Agents tab → **Review** → **Ship to production** (or **Request approval to ship** when the session requires a teammate). Every approved run pushes directly to `origin/dev`, runs CI checks, deploys to production (`www.zenres.in`, `app.zenres.in`), and updates the live branch. Use **Discard** to drop a run, or **Retry ship…** after resolving conflicts.
- **Watch deploys:** Open the **Deploys** tab (or the live deploy bar) to follow the 3-step pipeline (`Checks → Deploy → Promote`) with links to the Actions run and live URLs, plus OS notifications on failure and production success.
- **Shortcuts:** Ctrl+K search everything, Ctrl+Shift+P commands, Ctrl+P go to file, Ctrl+G go to line, Ctrl+, settings, Ctrl+/ all shortcuts, Ctrl+B sidebar, Ctrl+Alt+B team panel, Ctrl+J terminal, Ctrl+Alt+F focus mode, Alt+1–5 team tabs.
- **Publish a release (admin):** add a `## <version>` section to `app/CHANGELOG.md` (it becomes the update notes), bump `app/package.json`, then `deploy/deploy.sh root@<host> --appimage` (add `--beta` for the beta channel).
- **Session rules** (shield icon): approvals, self-approval, sandbox, shell commands.
- **Other CLI agents:** Settings → JSON such as `[{"id":"aider","label":"Aider","command":"aider","args":["--yes","--message","{prompt}"]}]`.
- **Deploy webhook secret (server):** Set `TEAMIDE_DEPLOY_SECRET` in `/etc/teamide/hub.env` on the hub server and matching `DEVHUB_DEPLOY_SECRET` in GitHub Actions secrets so `POST /api/deploy` accepts signed updates.
- **Private projects (server):** Set `TEAMIDE_PROJECT_ACCESS` to a JSON object mapping project slugs to arrays of hub user IDs. Look up IDs under `admin.users` or in the hub's `users` table. The listed IDs are the only accounts allowed into that project, including administrators. An empty array blocks access and an omitted project is open to hub members. Restart the hub to apply access changes. Use a private Git repository with the same collaborators to control access to the source code.
- **Admin from the server:** `sudo -u teamide TEAMIDE_DB=/var/lib/teamide/hub.db node /opt/teamide-hub/src/cli.js <invite|users|disable NAME|token NAME --revoke-old|backup FILE>`.

## Develop and test

```bash
(cd hub && npm ci && npm test)                  # hub protocol test
(cd app && npm ci && npm run build)
node test/e2e.mjs /tmp/tide-e2e                 # hub + two headless apps + stand-in agent
node test/visual.mjs /tmp/tide-visual           # screenshots of every main screen (--compare / --update for baselines)
(cd app && npm start)                           # run the app from source
(cd hub && node src/cli.js init me && node src/cli.js serve)   # local hub on 127.0.0.1:7420
```

## Known limits

- **Real agents:** Claude Code and Antigravity (`agy`) were verified end to end through the engine and sandbox
  (`node test/real-agents.mjs /tmp/tide-real claude agy`). Codex launches correctly, but a full run has not been
  verified yet because it wasn't signed in on the test machine; run `codex login`, then
  `node test/real-agents.mjs /tmp/tide-real codex`. The test spends a few cents of each plan.
- Agent CLIs installed through version-manager wrappers (mise) are resolved to the real program before
  sandboxing; asdf-style shims that need to write config at launch may still need their folder made writable.
- Approvals cover **start** and **merge**. Individual tool calls are governed by each agent's own permission
  mode plus the sandbox; there is no per-command approval prompt in the team panel yet.
- If the app quits or crashes mid-run, the agent process is stopped. Its work so far is committed to its branch and
  the run comes back as recovered on the next start, ready to review, follow up or ship.
- The terminal runs commands without a PTY: interactive programs (vim, REPLs, prompts) do not work there.
- The sandbox does not block network access (agents need it to reach their model) and gives agents a private `/tmp`.
- Linux only (AppImage). Live co-editing assumes teammates are on the same branch for that file; when the shared
  copy differs from your disk, a banner offers "work alone".
- Hub data (activity logs, prompts, notes, file names) lives in SQLite on your server. File contents only pass through
  while being co-edited or watched, and are not stored.
