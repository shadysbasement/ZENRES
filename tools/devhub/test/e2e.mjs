// End-to-end: a real hub, two ZENRES Development Hub apps (two teammates, two clones), driven over Chrome DevTools.
// Usage: node test/e2e.mjs [workdir]   (runs Electron headless)
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'app', 'package.json'));
const WebSocket = require('ws');
const E = path.resolve(process.argv[2] || '/tmp/tide-e2e');
const PORT = 7421;
// Names of the two teammates (A runs the agent, B watches). Override for screenshots: E2E_A=maya E2E_B=juned
const NAME_A = process.env.E2E_A || 'ana', NAME_B = process.env.E2E_B || 'bo';
fs.rmSync(E, { recursive: true, force: true }); fs.mkdirSync(E, { recursive: true });

const procs = [];
const sh = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (ok, label) => { console.log(`${ok ? '✔' : '✖'} ${label}`); if (!ok) failures++; };
async function until(fn, label, ms = 15000) {
  const end = Date.now() + ms; let last;
  while (Date.now() < end) { try { last = await fn(); if (last) return last; } catch (e) { last = e.message; } await sleep(250); }
  check(false, `${label} (timed out; last: ${JSON.stringify(last)?.slice(0, 200)})`); return null;
}

// ---- hub
const hubCli = path.join(ROOT, 'hub', 'src', 'cli.js');
const db = path.join(E, 'hub.db');
const tokA = sh('node', [hubCli, 'init', NAME_A, '--db', db]).match(/tide_\S+/)[0];
const code = sh('node', [hubCli, 'invite', '--db', db]).trim().split('\n').pop().trim();
const DEPLOY_SECRET = 'e2e-deploy-secret';
const hub = spawn('node', [hubCli, 'serve', '--port', String(PORT), '--db', db], { stdio: 'inherit', env: { ...process.env, TEAMIDE_DEPLOY_SECRET: DEPLOY_SECRET } }); procs.push(hub);
await until(() => fetch(`http://127.0.0.1:${PORT}/health`).then((r) => r.ok), 'hub up');
const joined = await (await fetch(`http://127.0.0.1:${PORT}/api/join`, { method: 'POST', body: JSON.stringify({ code, name: NAME_B }) })).json();
const tokB = joined.token;
check(!!tokB, 'bo joined with an invite');

// ---- repos: one origin, two clones (same project for both)
const origin = path.join(E, 'zenres.git');
sh('git', ['init', '-q', '--bare', '-b', 'main', origin]);
const seed = path.join(E, 'seed');
sh('git', ['clone', '-q', origin, seed]);
fs.mkdirSync(path.join(seed, 'src'));
fs.writeFileSync(path.join(seed, 'README.md'), '# ZENRES\n');
fs.writeFileSync(path.join(seed, 'src', 'app.js'), 'console.log("zenres");\n');
for (const [k, v] of [['user.name', 'seed'], ['user.email', 'seed@example.com']]) sh('git', ['config', k, v], seed);
sh('git', ['checkout', '-q', '-b', 'dev'], seed);
sh('git', ['add', '-A'], seed); sh('git', ['commit', '-q', '-m', 'init'], seed); sh('git', ['push', '-q', 'origin', 'dev'], seed);
const repo = {};
for (const who of ['a', 'b']) {
  repo[who] = path.join(E, `zen-${who}`);
  sh('git', ['clone', '-q', origin, repo[who]]);
  sh('git', ['checkout', '-q', '-b', 'dev', 'origin/dev'], repo[who]);
  sh('git', ['config', 'user.name', who], repo[who]); sh('git', ['config', 'user.email', `${who}@example.com`], repo[who]);
}

// ---- two apps
const electron = path.join(ROOT, 'app', 'node_modules', '.bin', 'electron');
const mock = { id: 'mock', label: 'Mock agent', command: process.execPath, args: [path.join(ROOT, 'test', 'mock-agent.js'), '{prompt}'] };
const mockCodex = { ...mock, id: 'codex', label: 'Codex test agent' };
// Outside /tmp (the sandbox gives agents a private /tmp), in a read-only location for the agent.
const escapeTarget = path.join(ROOT, 'test', '.escape-attempt.txt');
fs.rmSync(escapeTarget, { force: true });
function launch(who, token, name, port) {
  const home = path.join(E, who, 'home'); fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ hubUrl: `http://127.0.0.1:${PORT}`, token, name, autosave: true, customAgents: [mock, mockCodex], recent: [] }));
  const p = spawn(electron, [path.join(ROOT, 'app'), '--ozone-platform=headless', `--remote-debugging-port=${port}`, '--no-sandbox', repo[who]], {
    env: { ...process.env, TEAMIDE_HOME: home, TEAMIDE_DATA: path.join(E, who, 'data'), TEAMIDE_USERDATA: path.join(E, who, 'ud'), ESCAPE_TARGET: escapeTarget },
    stdio: ['ignore', 'ignore', 'pipe'] });
  p.stderr.on('data', (d) => { const s = d.toString(); if (/error/i.test(s) && !/gpu|dbus|viz|ozone|Fontconfig|GLES|sandbox/i.test(s)) process.stderr.write(`[${who}] ${s}`); });
  procs.push(p);
  return port;
}
async function cdp(port) {
  const list = await until(() => fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).then((l) => l.find((t) => t.type === 'page' && t.url.includes('index.html'))), `devtools ${port}`);
  const ws = new WebSocket(list.webSocketDebuggerUrl);
  await new Promise((r) => ws.on('open', r));
  let id = 0; const pend = new Map();
  ws.on('message', (d) => { const m = JSON.parse(d); pend.get(m.id)?.(m); pend.delete(m.id); });
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval error');
    return r.result?.result?.value;
  };
  const shot = async (file) => { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(file, Buffer.from(r.result.data, 'base64')); };
  await send('Emulation.setDeviceMetricsOverride', { width: 1500, height: 920, deviceScaleFactor: 1, mobile: false });
  return { ev, shot, ws };
}

try {
  launch('a', tokA, NAME_A, 9301); launch('b', tokB, NAME_B, 9302);
  const A = await cdp(9301), B = await cdp(9302);
  await until(async () => (await A.ev('return !!window.tide && !!window.__tide')) && (await B.ev('return !!window.tide && !!window.__tide')), 'both renderer bridges ready');
  await A.ev(`window.__seen = []; window.tide.on('hub:msg', (m) => window.__seen.push(m)); window.tide.on('repo.local', (m) => window.__seen.push(m)); return true`);
  await B.ev(`window.__seen = []; window.tide.on('hub:msg', (m) => window.__seen.push(m)); window.tide.on('repo.local', (m) => window.__seen.push(m)); return true`);
  await until(async () => (await A.ev('return __tide.S.conn')) === 'connected' && (await B.ev('return __tide.S.conn')) === 'connected', 'both apps connected');
  await until(async () => (await A.ev('return __tide.S.users.length')) === 2, 'ana sees 2 people online');
  check((await A.ev('return __tide.S.info.project')) === 'zenres', 'project derived from git remote: zenres');

  // live co-editing
  await A.ev(`await __tide.openFile('README.md')`);
  await sleep(300);
  await B.ev(`await __tide.openFile('README.md')`);
  await until(() => B.ev(`return !!__tide.tabById('f:README.md')?.yd?.bound`), 'bo joined live editing of README.md');
  await A.ev(`const m = __tide.tabById('f:README.md').model; m.applyEdits([{ range: m.getFullModelRange().collapseToEnd(), text: 'Line from ana\\n' }]);`);
  await until(async () => (await B.ev(`return __tide.tabById('f:README.md').model.getValue()`)).includes('Line from ana'), 'ana\'s edit appears in bo\'s editor');
  await B.ev(`const m = __tide.tabById('f:README.md').model; m.applyEdits([{ range: { startLineNumber: 1, startColumn: 1, endLineNumber: 1, endColumn: 1 }, text: 'Line from bo\\n' }]);`);
  await until(async () => { const v = await A.ev(`return __tide.tabById('f:README.md').model.getValue()`); return v.startsWith('Line from bo') && v.includes('Line from ana'); }, 'concurrent edits merge in both editors');
  await until(() => fs.readFileSync(path.join(repo.b, 'README.md'), 'utf8').includes('Line from ana'), 'autosave writes the shared text to bo\'s disk');

  // agent run on ana's laptop, bo has the file open (collision) and watches live
  await B.ev(`await __tide.openFile('src/app.js')`);
  await sleep(500);
  await B.ev(`window.__probe = __tide.monaco.editor.createModel('const x = ;', 'javascript', __tide.monaco.Uri.parse('inmemory://probe.js')); return true`);
  const markers = await until(() => B.ev(`return __tide.monaco.editor.getModelMarkers({ resource: window.__probe.uri }).length`), 'JavaScript language worker reports a syntax error', 20000);
  check(markers > 0, 'live co-editing, autosave and the editor\'s language workers work');
  await B.ev(`window.__probe.dispose(); return true`);
  const sid = await A.ev('return __tide.S.sid');
  const runId = await A.ev(`return await window.tide.call('run:start', { sid: '${sid}', agentId: 'mock', prompt: 'Add marker lines to src/app.js' })`);
  check(!!runId, 'ana started an agent run');
  await until(() => B.ev(`return __tide.S.runs.some((r) => r.id === '${runId}' && r.status === 'running')`), 'bo sees ana\'s run as running');
  await B.ev(`__tide.S.watching.add('${runId}'); await window.tide.call('hub:send', { type: 'run.watch', runId: '${runId}', on: true });`);
  await until(() => B.ev(`return !!__tide.tabById('w:${runId}:src/app.js')`), 'bo watches the agent type into src/app.js live');
  await until(() => B.ev(`return (__tide.S.events[__tide.S.sid] || []).some((e) => e.type === 'collision')`), 'collision recorded: agent touched a file bo has open');
  await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.id === '${runId}')?.status === 'done'`), 'run finished', 30000);
  const run = await A.ev(`return __tide.S.localRuns.find((r) => r.id === '${runId}')`);
  check(run.changed?.includes('src/app.js'), `agent's change committed on its own branch (${run.branch})`);
  const out = await B.ev(`return (__tide.S.events[__tide.S.sid] || []).filter((e) => e.type === 'run.output').map((e) => e.text).join('\\n')`);
  check(out.includes('Team context present: true'), 'agent received the team context');
  check(out.includes('escape write blocked') && !fs.existsSync(escapeTarget), 'sandbox blocked a write outside the worktree');
  check(!fs.readFileSync(path.join(repo.a, 'src', 'app.js'), 'utf8').includes('agent line'), 'ana\'s checkout untouched until merge');
  await until(() => B.ev(`return __tide.S.notes.some((n) => n.title === 'app.js has agent lines')`), 'agent\'s memory note published to the team');
  // Restore co-edited README so both dev checkouts meet the clean auto-pull rule.
  sh('git', ['checkout', '--', 'README.md'], repo.a);
  sh('git', ['checkout', '--', 'README.md'], repo.b);

  // Self-approval is the default; this part checks a session that requires a teammate.
  check(await A.ev(`return __tide.S.sessions.find((s) => s.id === '${sid}').policy.allowSelfApprove === true`), 'people may approve their own runs by default');
  await A.ev(`await window.tide.call('hub:request', { type: 'session.policy', sid: '${sid}', policy: { allowSelfApprove: false } }); return true`);
  await until(() => A.ev(`return __tide.S.sessions.find((s) => s.id === '${sid}').policy.allowSelfApprove === false`), 'session switched to teammate-only approval');
  // merge needs bo's approval
  await A.ev(`window.__merge = window.tide.call('run:merge', '${runId}'); return true`);
  await until(() => B.ev('return __tide.S.approvals.length === 1'), 'bo gets the merge approval request');
  const selfErr = await A.ev(`try { await window.tide.call('hub:request', { type: 'approval.resolve', approvalId: __tide.S.approvals[0].id, approved: true }); return 'allowed'; } catch (e) { return e.message; }`);
  check(/teammate/.test(selfErr), 'ana cannot approve her own merge');
  await B.ev(`await window.tide.call('hub:request', { type: 'approval.resolve', approvalId: __tide.S.approvals[0].id, approved: true })`);
  const merged = await A.ev('return await window.__merge');
  check(merged === true, 'merge completed after bo approved');
  await A.ev(`await window.tide.call('hub:request', { type: 'session.policy', sid: '${sid}', policy: { allowSelfApprove: true } }); return true`);
  check(sh('git', ['show', 'dev:src/app.js'], origin).includes('agent line 3'), 'approved change reached origin/dev');
  await until(() => fs.readFileSync(path.join(repo.b, 'src', 'app.js'), 'utf8').includes('agent line 3'), 'bo auto-pulled origin/dev', 5000);
  await until(() => fs.readFileSync(path.join(repo.a, 'src', 'app.js'), 'utf8').includes('agent line 3'), 'ana auto-pulled origin/dev', 5000);
  check(sh('git', ['log', '--oneline', '-3'], repo.b).includes('Merge branch'), 'merge commit recorded on bo\'s checkout');

  // stale memory: pinned file changed after merge? note pinned to agent's version, which now matches ana's disk
  const stale = await A.ev(`const n = __tide.S.notes.find((n) => n.title === 'app.js has agent lines'); const h = await window.tide.call('fs:hash', Object.keys(n.files)); return Object.entries(n.files).some(([f, x]) => h[f] !== x)`);
  check(stale === false, 'note is fresh on ana\'s machine after the merge');
  const staleB = await B.ev(`const n = __tide.S.notes.find((n) => n.title === 'app.js has agent lines'); const h = await window.tide.call('fs:hash', Object.keys(n.files)); return Object.entries(n.files).some(([f, x]) => h[f] !== x)`);
  check(staleB === false, 'same note is fresh on bo\'s machine after auto-pull');

  // A tracked local edit blocks a later shared update.
  fs.appendFileSync(path.join(repo.b, 'src', 'app.js'), '// bo local edit\n');
  sh('git', ['fetch', '-q', 'origin', 'dev'], seed);
  sh('git', ['reset', '--hard', 'origin/dev'], seed);
  fs.writeFileSync(path.join(seed, 'src', 'next.js'), 'export const next = true;\n');
  sh('git', ['add', 'src/next.js'], seed); sh('git', ['commit', '-q', '-m', 'next'], seed); sh('git', ['push', '-q', 'origin', 'dev'], seed);
  const nextSha = sh('git', ['rev-parse', 'HEAD'], seed).trim();
  await A.ev(`await window.tide.call('hub:send', { type: 'repo.pushed', branch: 'dev', sha: '${nextSha}', files: ['src/next.js'], summary: 'next' })`);
  await until(() => B.ev(`return window.__seen.some((m) => m.type === 'repo.local' && m.dirty && m.behind > 0)`), 'dirty bo checkout reports behind');
  check(!fs.existsSync(path.join(repo.b, 'src', 'next.js')), 'dirty bo checkout was not pulled');

  // Renderer can veto a pull that would overwrite unsaved shared edits in an open file.
  sh('git', ['checkout', '--', 'src/app.js'], repo.b);
  await B.ev(`return await window.tide.call('repo.status')`);
  await until(() => fs.existsSync(path.join(repo.b, 'src', 'next.js')), 'bo catches up after local edit is discarded');
  await B.ev(`window.__pullQuestions = []; window.__pulled = [];
    window.tide.on('repo.canPull', (q) => window.__pullQuestions.push(q));
    window.tide.on('repo.pulled', (m) => window.__pulled.push(m));
    __tide.S.cfg = await window.tide.call('config:set', { autosave: false });
    const t = __tide.tabById('f:src/app.js'); t.model.setValue(t.model.getValue() + '// unsaved live edit\\n'); return true`);
  sh('git', ['fetch', '-q', 'origin', 'dev'], seed);
  sh('git', ['reset', '--hard', 'origin/dev'], seed);
  fs.appendFileSync(path.join(seed, 'src', 'app.js'), '// remote edit\n');
  sh('git', ['add', 'src/app.js'], seed); sh('git', ['commit', '-q', '-m', 'protected'], seed); sh('git', ['push', '-q', 'origin', 'dev'], seed);
  const protectedSha = sh('git', ['rev-parse', 'HEAD'], seed).trim();
  await A.ev(`await window.tide.call('hub:request', { type: 'repo.pushed', branch: 'dev', sha: '${protectedSha}', files: ['src/app.js'], summary: 'protected' })`);
  await until(() => B.ev(`return window.__seen.some((m) => m.type === 'repo.local' && m.blocked === 'open-edits' && m.behind > 0)`), 'open shared edits block bo auto-pull');
  check(!fs.readFileSync(path.join(repo.b, 'src', 'app.js'), 'utf8').includes('remote edit'), 'blocked pull did not change bo checkout');
  await B.ev(`const t = __tide.tabById('f:src/app.js'); t.model.setValue(t.saved); t.dirty = false; return await window.tide.call('repo.pullNow')`);
  await until(() => fs.readFileSync(path.join(repo.b, 'src', 'app.js'), 'utf8').includes('remote edit'), 'bo pulls after shared edits clear');
  check(await B.ev(`return window.__pulled.some((m) => m.to === '${protectedSha}' && m.files.includes('src/app.js'))`), 'repo.pulled carries changed file list');

  const deploy = JSON.stringify({ project: 'zenres', branch: 'dev', sha: nextSha, stage: 'checks', status: 'passed', runUrl: 'https://example.test/run' });
  const badDeploy = await fetch(`http://127.0.0.1:${PORT}/api/deploy`, { method: 'POST', headers: { 'x-devhub-signature': 'sha256=bad' }, body: deploy });
  check(badDeploy.status === 401, 'bad deploy signature rejected');
  const sig = `sha256=${crypto.createHmac('sha256', DEPLOY_SECRET).update(deploy).digest('hex')}`;
  const goodDeploy = await fetch(`http://127.0.0.1:${PORT}/api/deploy`, { method: 'POST', headers: { 'x-devhub-signature': sig }, body: deploy });
  check(goodDeploy.status === 200, 'signed deploy webhook accepted');
  await until(async () => (await A.ev(`return window.__seen.some((m) => m.type === 'deploy.status' && m.sha === '${nextSha}')`)) &&
    (await B.ev(`return window.__seen.some((m) => m.type === 'deploy.status' && m.sha === '${nextSha}')`)), 'deploy.status reached both apps');

  // context preview shows teammates' work
  const ctx = await B.ev(`return await window.tide.call('run:context')`);
  check(ctx.includes('app.js has agent lines'), 'context for bo\'s next agent includes the team memory');

  // Two agents exchange a question and reply through outbox JSON and per-run inbox.md.
  const answerRun = await B.ev(`return await window.tide.call('run:start', { sid: '${sid}', agentId: 'mock', prompt: 'MOCK_ANSWER' })`);
  await until(() => B.ev(`return __tide.S.localRuns.find((r) => r.id === '${answerRun}')?.status === 'running'`), 'bo answer agent running');
  const askRun = await A.ev(`return await window.tide.call('run:start', { sid: '${sid}', agentId: 'mock', prompt: 'MOCK_ASK:${answerRun}' })`);
  await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.id === '${askRun}')?.status === 'done'`), 'ana ask agent received reply', 30000);
  await until(() => B.ev(`return __tide.S.localRuns.find((r) => r.id === '${answerRun}')?.status === 'done'`), 'bo answer agent finished', 30000);
  const askInfo = await A.ev(`return __tide.S.localRuns.find((r) => r.id === '${askRun}')`);
  const answerInfo = await B.ev(`return __tide.S.localRuns.find((r) => r.id === '${answerRun}')`);
  check(fs.readFileSync(path.join(answerInfo.worktree, '.teamide', 'inbox.md'), 'utf8').includes('Which file should I edit?'), 'bo agent received question in inbox.md');
  check(fs.readFileSync(path.join(askInfo.worktree, '.teamide', 'inbox.md'), 'utf8').includes('Edit src/app.js'), 'ana agent received reply in inbox.md');
  check(fs.readFileSync(path.join(askInfo.worktree, 'src', 'agent-answer.txt'), 'utf8').includes('Edit src/app.js'), 'ana agent used the reply');
  await until(async () => (await A.ev(`return window.__seen.filter((m) => m.type === 'agent.message' && (m.fromRun === '${askRun}' || m.fromRun === '${answerRun}')).length`)) >= 2 &&
    (await B.ev(`return window.__seen.filter((m) => m.type === 'agent.message' && (m.fromRun === '${askRun}' || m.fromRun === '${answerRun}')).length`)) >= 2, 'both apps received agent.message events');
  check(!sh('git', ['ls-tree', '-r', '--name-only', askInfo.branch], repo.a).includes('.teamide/') &&
    !sh('git', ['ls-tree', '-r', '--name-only', answerInfo.branch], repo.b).includes('.teamide/'), 'inbox and outbox were not committed');
  await until(() => A.ev(`return (__tide.S.events[__tide.S.sid] || []).some((e) => e.type === 'run.output' && e.runId === '${askRun}' && e.text.includes('Ignored malformed agent message'))`), 'malformed outbox JSON was ignored and reported');

  const beforeLog = fs.readFileSync(path.join(askInfo.dir, 'output.log'), 'utf8');
  check(await A.ev(`return await window.tide.call('run:followup', { runId: '${askRun}', text: 'MOCK_FOLLOWUP second turn' })`), 'ana sent follow-up to her finished run');
  await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.id === '${askRun}')?.turns === 2 && __tide.S.localRuns.find((r) => r.id === '${askRun}')?.status === 'done'`), 'second turn finished in same run', 30000);
  const afterInfo = await A.ev(`return __tide.S.localRuns.find((r) => r.id === '${askRun}')`);
  const afterLog = fs.readFileSync(path.join(askInfo.dir, 'output.log'), 'utf8');
  check(afterInfo.worktree === askInfo.worktree && afterInfo.branch === askInfo.branch && afterLog.startsWith(beforeLog) && afterLog.includes(`resume=mock-${askRun}`), 'follow-up resumed same session and appended output');
  check((await A.ev(`return (__tide.S.events[__tide.S.sid] || []).some((e) => e.type === 'run.followup' && e.runId === '${askRun}')`)), 'hub session feed contains follow-up');
  let teammateDenied = false;
  try { await B.ev(`return await window.tide.call('run:followup', { runId: '${askRun}', text: 'wrong owner' })`); } catch { teammateDenied = true; }
  check(teammateDenied, 'follow-up on teammate run rejected');

  // attachments: a pasted file goes into the worktree (never committed) and the prompt lists it
  check(await A.ev(`return await window.tide.call('run:followup', { runId: '${askRun}', text: 'MOCK_FOLLOWUP with a file', attachments: [{ name: 'brief.txt', data: new TextEncoder().encode('attached brief') }] })`), 'follow-up with an attachment accepted');
  await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.id === '${askRun}')?.turns === 3 && __tide.S.localRuns.find((r) => r.id === '${askRun}')?.status === 'done'`), 'attachment turn finished', 30000);
  const attDir = path.join(askInfo.worktree, '.teamide', 'attachments');
  const attFile = fs.existsSync(attDir) ? fs.readdirSync(attDir, { recursive: true }).find((f) => String(f).endsWith('brief.txt')) : null;
  check(attFile && fs.readFileSync(path.join(attDir, attFile), 'utf8') === 'attached brief', 'attachment copied into the run worktree');
  check(!sh('git', ['ls-tree', '-r', '--name-only', askInfo.branch], askInfo.worktree).includes('.teamide/attachments'), 'attachment was not committed');
  check(await A.ev(`return (__tide.S.events[__tide.S.sid] || []).some((e) => e.type === 'run.followup' && e.runId === '${askRun}' && e.text.includes('[Attached: brief.txt]'))`), 'teammates see the attachment name in the feed');
  let folderRejected = false;
  try { await A.ev(`return await window.tide.call('run:followup', { runId: '${askRun}', text: 'MOCK_FOLLOWUP folder', attachments: [{ path: '${askInfo.worktree}' }] })`); } catch { folderRejected = true; }
  check(folderRejected, 'a folder cannot be attached');

  const parentRun = await A.ev(`return await window.tide.call('run:start', { sid: '${sid}', agentId: 'mock', prompt: 'MOCK_SPAWN:MOCK_CHILD_SPAWN' })`);
  const helper = await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.parent === '${parentRun}')`), 'codex helper appears in ana app', 30000);
  check(helper?.agent === 'codex', 'spawned helper is codex type');
  await until(() => B.ev(`return __tide.S.runs.some((r) => r.id === '${helper?.id}' && r.parent === '${parentRun}' && r.user === '${NAME_A}')`), 'helper parent and owner appear in bo app', 30000);
  await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.id === '${parentRun}')?.status === 'done'`), 'parent saw helper id', 30000);
  await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.id === '${helper?.id}')?.status === 'done'`), 'helper finished after grandchild refusal', 30000);
  const parentInfo = await A.ev(`return __tide.S.localRuns.find((r) => r.id === '${parentRun}')`);
  check(fs.readFileSync(path.join(parentInfo.worktree, '.teamide', 'inbox.md'), 'utf8').includes(helper.id), 'parent inbox contains child id');
  check(fs.readFileSync(path.join(helper.worktree, '.teamide', 'inbox.md'), 'utf8').includes('a helper may not start helpers'), 'helper spawn refused with reason');

  const lastParent = await A.ev(`return await window.tide.call('run:start', { sid: '${sid}', agentId: 'mock', prompt: 'MOCK_SPAWN_LAST' })`);
  await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.id === '${lastParent}')?.status === 'done'`), 'parent exits immediately after helper request', 30000);
  const lastInfo = await A.ev(`return __tide.S.localRuns.find((r) => r.id === '${lastParent}')`);
  const lastChild = await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.parent === '${lastParent}')`), 'finish scan launches last-second helper', 30000);
  await until(() => fs.readFileSync(path.join(lastInfo.worktree, '.teamide', 'inbox.md'), 'utf8').includes(lastChild?.id), 'finished parent receives helper id', 30000);
  check(lastChild?.agent === 'codex', 'last-second helper is codex type');
  fs.writeFileSync(path.join(lastInfo.worktree, '.teamide', 'spawn', 'too-late.json'), JSON.stringify({ agent: 'codex', prompt: 'MOCK_QUICK' }));
  await sleep(1300);
  check((await A.ev(`return __tide.S.localRuns.filter((r) => r.parent === '${lastParent}').length`)) === 1, 'finished run no longer polls helper requests');

  const failedRun = await A.ev(`return await window.tide.call('run:start', { sid: '${sid}', agentId: 'mock', prompt: 'MOCK_FAIL_WAIT' })`);
  await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.id === '${failedRun}')?.status === 'running'`), 'planned failure run starts');
  await A.ev(`return await window.tide.call('run:followup', { runId: '${failedRun}', text: 'queued before failure' })`);
  await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.id === '${failedRun}')?.status === 'failed'`), 'planned run fails', 30000);
  await sleep(500);
  check((await A.ev(`return __tide.S.localRuns.find((r) => r.id === '${failedRun}')?.turns`)) === 1, 'failed run did not launch queued follow-up');
  const failedInfo = await A.ev(`return __tide.S.localRuns.find((r) => r.id === '${failedRun}')`);
  const beforeRejected = fs.readFileSync(path.join(failedInfo.dir, 'output.log'), 'utf8');
  await A.ev(`return await window.tide.call('hub:request', { type: 'run.status', runId: '${failedRun}', status: 'merged' })`);
  let hubRejected = false;
  try { await A.ev(`return await window.tide.call('run:followup', { runId: '${failedRun}', text: 'hub must reject' })`); } catch { hubRejected = true; }
  check(hubRejected && fs.readFileSync(path.join(failedInfo.dir, 'output.log'), 'utf8') === beforeRejected, 'hub rejection leaves no phantom user output');

  const stoppedRun = await A.ev(`return await window.tide.call('run:start', { sid: '${sid}', agentId: 'mock', prompt: 'MOCK_WAIT' })`);
  await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.id === '${stoppedRun}')?.status === 'running'`), 'stoppable run starts');
  await A.ev(`return await window.tide.call('run:followup', { runId: '${stoppedRun}', text: 'queued before stop' })`);
  await A.ev(`return await window.tide.call('run:stop', '${stoppedRun}')`);
  await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.id === '${stoppedRun}')?.status === 'stopped'`), 'run stops', 30000);
  check((await A.ev(`return __tide.S.localRuns.find((r) => r.id === '${stoppedRun}')?.turns`)) === 1, 'stopped run did not launch queued follow-up');
  await A.ev(`return await window.tide.call('run:followup', { runId: '${stoppedRun}', text: 'MOCK_FOLLOWUP after stop' })`);
  await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.id === '${stoppedRun}')?.status === 'done' && __tide.S.localRuns.find((r) => r.id === '${stoppedRun}')?.turns === 2`), 'stopped run resumes once', 30000);

  const deniedParent = await A.ev(`return await window.tide.call('run:start', { sid: '${sid}', agentId: 'mock', prompt: 'MOCK_SPAWN_DENIED' })`);
  await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.id === '${deniedParent}')?.status === 'running'`), 'denied-helper parent starts');
  await A.ev(`return await window.tide.call('hub:request', { type: 'session.policy', sid: '${sid}', policy: { approveStart: true } })`);
  await until(() => A.ev(`return __tide.S.sessions.find((s) => s.id === '${sid}')?.policy.approveStart`), 'session now requires start approval');
  await until(() => B.ev(`return __tide.S.approvals.some((a) => a.kind === 'start')`), 'helper requests start approval', 30000);
  await B.ev(`const a = __tide.S.approvals.find((x) => x.kind === 'start'); return await window.tide.call('hub:request', { type: 'approval.resolve', approvalId: a.id, approved: false })`);
  await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.id === '${deniedParent}')?.status === 'done'`), 'parent receives denied helper result', 30000);
  const deniedInfo = await A.ev(`return __tide.S.localRuns.find((r) => r.id === '${deniedParent}')`);
  check(fs.readFileSync(path.join(deniedInfo.worktree, '.teamide', 'inbox.md'), 'utf8').includes('Helper request denied.json refused: Start was denied') && deniedInfo.helpers === 0, 'denied helper reported accurately and not counted');
  const deniedChild = await A.ev(`return __tide.S.localRuns.find((r) => r.parent === '${deniedParent}')`);
  check(deniedChild?.status === 'stopped' && deniedChild?.turns === 0 && deniedChild?.canFollowUp === false, 'start-denied helper cannot follow up');

  await A.ev(`window.__deniedStart = window.tide.call('run:start', { sid: '${sid}', agentId: 'mock', prompt: 'Start must be denied' }); return true`);
  await until(() => B.ev(`return __tide.S.approvals.some((a) => a.kind === 'start')`), 'ordinary run requests start approval', 30000);
  await B.ev(`const a = __tide.S.approvals.find((x) => x.kind === 'start'); return await window.tide.call('hub:request', { type: 'approval.resolve', approvalId: a.id, approved: false })`);
  const deniedRun = await A.ev(`return await window.__deniedStart`);
  const noStart = await A.ev(`return __tide.S.localRuns.find((r) => r.id === '${deniedRun}')`);
  let followupDenied = false;
  try { await A.ev(`return await window.tide.call('run:followup', { runId: '${deniedRun}', text: 'must not bypass approval' })`); } catch { followupDenied = true; }
  check(followupDenied && !noStart.base && noStart.canFollowUp === false && !fs.existsSync(noStart.worktree), 'denied run cannot bypass start approval via follow-up');

  // One click: with self-approval allowed (the default), shipping your own run needs nobody else.
  await A.ev(`await window.tide.call('hub:request', { type: 'session.policy', sid: '${sid}', policy: { approveStart: false, approveMerge: true, allowSelfApprove: true } }); return true`);
  await until(() => A.ev(`const p = __tide.S.sessions.find((s) => s.id === '${sid}').policy; return !p.approveStart && p.allowSelfApprove`), 'session allows self-approval');
  const soloRun = await A.ev(`return await window.tide.call('run:start', { sid: '${sid}', agentId: 'mock', prompt: 'Solo change to src/app.js' })`);
  await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.id === '${soloRun}')?.status === 'done'`), 'solo run finished', 30000);
  const soloChanges = await A.ev(`return await window.tide.call('run:changes', '${soloRun}')`);
  check(soloChanges.some((f) => f.path === 'src/app.js' && f.add === 3 && f.del === 0), 'review lists each changed file with line counts');
  const devBefore = sh('git', ['show', 'dev:src/app.js'], origin);
  const soloMerged = await A.ev(`return await window.tide.call('run:merge', '${soloRun}')`);
  const soloApproval = await A.ev(`return (__tide.S.events[__tide.S.sid] || []).find((e) => e.type === 'approval.resolved' && e.runId === '${soloRun}')`);
  check(soloMerged === true && soloApproval?.user === NAME_A && soloApproval?.status === 'approved', 'one click ships your own run, recorded as approved by you');
  const shipped = await A.ev(`return __tide.S.localRuns.find((r) => r.id === '${soloRun}')`);
  check(shipped.status === 'merged' && /^[0-9a-f]{40}$/.test(shipped.mergedSha || ''), 'shipped run records its merge commit');

  // Revert: a new commit on dev undoes the shipped change; history is kept.
  await A.ev(`return await window.tide.call('run:revert', '${soloRun}')`);
  await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.id === '${soloRun}')?.status === 'reverted'`), 'run marked reverted', 30000);
  check(sh('git', ['show', 'dev:src/app.js'], origin) === devBefore, 'revert restores the file on origin/dev');
  check(/^Revert/.test(sh('git', ['log', '-1', '--format=%s', 'dev'], origin)) && sh('git', ['cat-file', '-t', shipped.mergedSha], origin).trim() === 'commit', 'revert is a new commit, shipped commit kept');
  await A.ev(`await __tide.openReview('${soloRun}'); return true`);
  check(await A.ev(`return document.querySelectorAll('#reviewHost .rv-file').length === 1 && !!document.querySelector('#reviewHost .ship-track')`), 'review tab shows files and the ship tracker');

  await A.ev(`document.querySelector('#teamTabs [data-tab=runs]').click()`);
  await B.ev(`__tide.activate('w:${runId}:src/app.js')`);
  await sleep(800);
  await A.shot(path.join(E, 'ana.png')); await B.shot(path.join(E, 'bo.png'));
  console.log(`screenshots: ${E}/ana.png ${E}/bo.png`);
} catch (e) { console.error(e); failures++; }
finally {
  for (const p of procs) try { p.kill('SIGTERM'); } catch {}
  fs.rmSync(escapeTarget, { force: true });
  console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
  setTimeout(() => process.exit(failures ? 1 : 0), 500);
}
