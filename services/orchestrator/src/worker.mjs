import { execFileSync, spawn } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { GiteaClient, verifyWorkerSignature } from './gitea.mjs';
import { signWorkerPayload } from './triage.mjs';

const envPath = resolve('.env');
if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}

const WORKER_AGENT = (process.env.WORKER_AGENT ?? 'juned').toLowerCase();
const WORKER_PORT = Number.parseInt(process.env.WORKER_PORT ?? '8791', 10) || 8791;
const REPO_DIR = resolve(process.env.REPO_DIR ?? '../..');
const GIT_REMOTE = process.env.GIT_REMOTE ?? 'gitea';
const WORKER_COMMAND = process.env.WORKER_COMMAND ?? '';
const WORKER_SECRET = process.env.AGENT_WORKER_SECRET ?? '';
const ORCHESTRATOR_PROGRESS_URL = process.env.ORCHESTRATOR_PROGRESS_URL ?? 'http://127.0.0.1:8787/webhooks/worker-progress';
const GITEA_TOKEN = process.env.GITEA_TOKEN ?? '';
const GITEA_OWNER = process.env.GITEA_OWNER ?? 'team';
const GITEA_REPO = process.env.GITEA_REPO ?? 'ZENRES';
const GITEA_URL = process.env.GITEA_URL ?? 'http://localhost:3000';

const gitea = new GiteaClient({
  token: GITEA_TOKEN,
  owner: GITEA_OWNER,
  repo: GITEA_REPO,
  baseUrl: GITEA_URL
});

async function notifyProgress(message) {
  if (!ORCHESTRATOR_PROGRESS_URL) return;
  const raw = JSON.stringify({ agent: WORKER_AGENT, message });
  const headers = { 'Content-Type': 'application/json' };
  const sig = signWorkerPayload(raw, WORKER_SECRET);
  if (sig) headers['x-orchestrator-signature'] = sig;
  try {
    await fetch(ORCHESTRATOR_PROGRESS_URL, { method: 'POST', headers, body: raw });
  } catch (err) {
    console.warn('Progress callback failed:', err.message);
  }
}

function runShellCommand(command, env) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn('bash', ['-lc', command], {
      cwd: REPO_DIR,
      env: { ...process.env, ...env },
      stdio: 'inherit'
    });
    child.on('exit', (code) => {
      if (code === 0) resolvePromise();
      else reject(new Error(`Command exited with status ${code}`));
    });
    child.on('error', reject);
  });
}

async function processDispatch(task) {
  const { issueNumber, branchName, analysis, rawText, mediaPath } = task;
  await notifyProgress(`🛠️ *${WORKER_AGENT}'s agent* started working on Issue #${issueNumber} (\`${branchName}\`).`);

  try {
    execFileSync('git', ['fetch', GIT_REMOTE], { cwd: REPO_DIR, stdio: 'inherit' });
    execFileSync('git', ['checkout', '-B', branchName, `${GIT_REMOTE}/main`], { cwd: REPO_DIR, stdio: 'inherit' });

    const promptPath = join('/tmp', `zenres-bug-${issueNumber}.txt`);
    writeFileSync(
      promptPath,
      [
        `Fix Gitea Issue #${issueNumber} in ZENRES.`,
        `Title: ${analysis.title}`,
        `Area: ${analysis.area} | Severity: ${analysis.severity}`,
        `Summary: ${analysis.summary}`,
        `Suspected cause: ${analysis.suspectedCause}`,
        `Suggested fix: ${analysis.suggestedFix}`,
        `Original message: ${rawText}`,
        mediaPath ? `Screenshot/Video file path: ${mediaPath}` : ''
      ]
        .filter(Boolean)
        .join('\n'),
      'utf8'
    );

    if (!WORKER_COMMAND) {
      await notifyProgress(
        `⚠️ *${WORKER_AGENT}'s agent* checked out \`${branchName}\` for Issue #${issueNumber}, but \`WORKER_COMMAND\` is not configured on this worker.`
      );
      return;
    }

    await runShellCommand(WORKER_COMMAND, {
      BUG_ISSUE_NUMBER: String(issueNumber),
      BUG_PROMPT_FILE: promptPath,
      BUG_MEDIA_PATH: mediaPath || '',
      BUG_AREA: analysis.area
    });

    const changed = execFileSync('git', ['status', '--porcelain'], { cwd: REPO_DIR }).toString().trim();
    if (!changed) {
      await notifyProgress(`⚠️ *${WORKER_AGENT}'s agent* finished on Issue #${issueNumber} with no file changes.`);
      return;
    }

    await notifyProgress(`🧪 *${WORKER_AGENT}'s agent* running checks on Issue #${issueNumber}...`);
    await runShellCommand('node scripts/check-palette.mjs && npm run check && npm test', {});

    execFileSync('git', ['add', '-A'], { cwd: REPO_DIR, stdio: 'inherit' });
    execFileSync('git', ['commit', '-m', `fix: resolve issue #${issueNumber} (${analysis.title.slice(0, 50)})`], {
      cwd: REPO_DIR,
      stdio: 'inherit'
    });
    execFileSync('git', ['push', '-u', GIT_REMOTE, branchName], { cwd: REPO_DIR, stdio: 'inherit' });

    const pr = await gitea.createPullRequest({
      head: branchName,
      base: 'main',
      title: `Fix #${issueNumber}: ${analysis.title}`,
      body: `Automated fix by **${WORKER_AGENT}'s agent** for #${issueNumber}.\n\nCloses #${issueNumber}`
    });
    await notifyProgress(`📦 *${WORKER_AGENT}'s agent* opened Gitea PR #${pr.number} for Issue #${issueNumber}. Reviewing diff & checks...`);
  } catch (err) {
    await notifyProgress(`❌ *${WORKER_AGENT}'s agent* hit an error on Issue #${issueNumber}: ${err.message}`);
  }
}

const server = createServer((req, res) => {
  if (req.method !== 'POST' || req.url !== '/dispatch') {
    res.writeHead(404).end();
    return;
  }
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const raw = Buffer.concat(chunks);
    const sig = req.headers['x-orchestrator-signature'];
    if (!verifyWorkerSignature(raw, typeof sig === 'string' ? sig : undefined, WORKER_SECRET)) {
      res.writeHead(401).end('Unauthorized');
      return;
    }
    const task = JSON.parse(raw.toString('utf8'));
    res.writeHead(202, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ accepted: true, issueNumber: task.issueNumber }));
    processDispatch(task).catch((err) => console.error('Worker dispatch error:', err));
  });
});

server.listen(WORKER_PORT, '0.0.0.0', () => {
  console.log(`ZENRES Agent Worker (${WORKER_AGENT}) listening on http://0.0.0.0:${WORKER_PORT}/dispatch (gitea=${GITEA_URL}/${GITEA_OWNER}/${GITEA_REPO})`);
});
