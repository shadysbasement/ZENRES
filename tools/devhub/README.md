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
| Presence | Who is online, on which machine, and which file each person has open (title bar and explorer dots). |
| Everyone's agents at once | Each run happens on the requester's laptop on its own branch `teamide/<user>/<agent>-<id>` in a separate git worktree, so runs never collide on disk. |
| Watch agents live | "Watch live" opens a diff that updates as a teammate's agent writes the file. |
| Shared context | Before every run the agent gets a briefing: agents running now and the files they touch, files teammates have open, team memory (with stale flags), handoffs, recent chat. |
| Collision warnings | When an agent touches a file another agent touched or a person has open, both sides are warned and it is logged in the session. |
| Memory | Notes pinned to files by content hash; flagged **stale** when those files change. Agents can leave notes by writing `.teamide/outbox/*.md`. |
| Handoffs | A note addressed to a teammate, with "Start an agent on this". |
| Approvals | Per-session rules: approve before an agent starts, approve before its branch is merged (on by default), no self-approval. |
| Sandbox | Agents run in bubblewrap: the system is read-only and only the run's worktree (plus the agent's own login folder) is writable. Codex uses its own sandbox (`-s workspace-write`). |
| IDE basics | Monaco editor with language services, explorer, quick open (Ctrl+P), search, git (stage, commit, branch, pull, push, diff, history), command terminal. |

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

Later updates: run `deploy.sh` again.

## Join as a teammate

1. Install and sign in to your agent CLIs once, in a normal terminal, with your own plan: `claude`, `codex`, `agy`.
2. Download and start the app:
   ```bash
   curl -LO https://hub.yourteam.com/download/ZENRES-Development-Hub.AppImage && chmod +x ZENRES-Development-Hub.AppImage && ./ZENRES-Development-Hub.AppImage
   ```
3. Enter the hub address, your name and the invite code your admin gave you (Settings → Create invite code).
4. Open your clone of the repository (for example ZENRES). Everyone who opens a clone of the same
   repository (same `origin`) joins the same project. A `.teamide.json` file with `{"project": "zenres"}` can set it explicitly.

## Using it

- **Run an agent:** Session tab → pick Claude Code, Codex or Antigravity → write the prompt → Run.
  When it finishes: Agents tab → Review changes → Merge into my branch (a teammate approves) or Discard.
- **Session rules** (⛨): approvals, self-approval, sandbox, shell commands.
- **Other CLI agents:** Settings → JSON such as `[{"id":"aider","label":"Aider","command":"aider","args":["--yes","--message","{prompt}"]}]`.
- **Admin from the server:** `sudo -u teamide TEAMIDE_DB=/var/lib/teamide/hub.db node /opt/teamide-hub/src/cli.js <invite|users|disable NAME|token NAME --revoke-old|backup FILE>`.

## Develop and test

```bash
(cd hub && npm ci && npm test)                  # hub protocol test
(cd app && npm ci && npm run build)
node test/e2e.mjs /tmp/tide-e2e                 # hub + two headless apps + stand-in agent
(cd app && npm start)                           # run the app from source
(cd hub && node src/cli.js init me && node src/cli.js serve)   # local hub on 127.0.0.1:7420
```

## Known limits (v0.1)

- **Real agents:** Claude Code and Antigravity (`agy`) were verified end to end through the engine and sandbox
  (`node test/real-agents.mjs /tmp/tide-real claude agy`). Codex launches correctly, but a full run has not been
  verified yet because it wasn't signed in on the test machine; run `codex login`, then
  `node test/real-agents.mjs /tmp/tide-real codex`. The test spends a few cents of each plan.
- Agent CLIs installed through version-manager wrappers (mise) are resolved to the real program before
  sandboxing; asdf-style shims that need to write config at launch may still need their folder made writable.
- Approvals cover **start** and **merge**. Individual tool calls are governed by each agent's own permission
  mode plus the sandbox; there is no per-command approval prompt in the team panel yet.
- Run tracking lives in the app's memory: if the app quits or crashes mid-run, the agent is stopped, its branch
  stays in git, and the hub may keep showing it as running.
- The terminal runs commands without a PTY: interactive programs (vim, REPLs, prompts) do not work there.
- The sandbox does not block network access (agents need it to reach their model) and gives agents a private `/tmp`.
- Linux only (AppImage). Live co-editing assumes teammates are on the same branch for that file; when the shared
  copy differs from your disk, a banner offers "work alone".
- Hub data (activity logs, prompts, notes, file names) lives in SQLite on your server. File contents only pass through
  while being co-edited or watched, and are not stored.
