# ZENRES Local Gitea + WhatsApp Group Orchestrator

A 100% local Node.js orchestrator and agent-worker toolkit for **Juned**, **Sufiyan**, and **Arpana** that connects your **WhatsApp group**, **Local Gitea (`http://localhost:3000/team/ZENRES`)**, and optional **Vercel** deployments.

## Capabilities
1. **Local Gitea Forge (`http://localhost:3000/team/ZENRES`):**
   - Zero GitHub dependency. Every commit, issue, PR, and merge runs on your local Gitea instance, mirrored automatically to `/home/xoter/Projects/gitea/backup/ZENRES.git` with hourly backups.
2. **Screenshot / Video Bug Triage (`src/vision.mjs`, `src/triage.mjs`):**
   - Downloads WhatsApp images & videos sent to the group.
   - Analyzes screenshots/videos + text using **Gemini** (`GEMINI_API_KEY`, supports images and MP4 videos) or **OpenAI** (`OPENAI_API_KEY`), with heuristic fallback.
   - Resolves `@juned` / `@sufiyan` / `@arpana` or native WhatsApp `@contact` mentions (`JUNED_WHATSAPP`, `SUFIYAN_WHATSAPP`, `ARPANA_WHATSAPP`), creates a labeled Gitea Issue, and dispatches the task to that owner's **Agent Worker** (`JUNED_WORKER_URL`, `SUFIYAN_WORKER_URL`, `ARPANA_WORKER_URL`).
3. **Automated Agent Worker (`src/worker.mjs`):**
   - Run `npm run worker` on each developer's machine (`WORKER_AGENT=juned|sufiyan|arpana`, `WORKER_COMMAND=<your coding CLI>`).
   - Pulls `gitea/main`, creates `agent/<owner>/fix-issue-<n>`, applies the fix, runs `check-palette.mjs` + `npm run check` + `npm test`, opens a Gitea PR, and streams progress back to WhatsApp via `/webhooks/worker-progress`.
4. **Pre-Deploy Bug Gate & Approval (`src/orchestrator.mjs`, `src/commands.mjs`):**
   - Inspects Gitea PR diffs (`*.diff`), commit statuses, and Vercel status.
   - Posts **what changed**, **what bugs were caught & solved**, and asks for `APPROVE #<pr>` in WhatsApp before merging into `main`.

## Setup
```bash
cd services/orchestrator
npm install
npm start
```

1. **Link WhatsApp:** Scan the terminal QR code (**Linked Devices → Link a Device**).
2. **Bind Group:** Send `BIND_GROUP` inside your 3-person WhatsApp group.
3. **Local Gitea Webhook:** Already wired to `http://127.0.0.1:8787/webhooks/gitea` (`pull_request`, `status`).
4. **Optional Worker:** Start `npm run worker` on each agent machine and set `*_WORKER_URL` + `WORKER_COMMAND` in `.env`.
