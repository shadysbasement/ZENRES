// The local engine: runs this person's agents on this laptop, each on its own git branch
// and worktree, feeds them the team context, and reports everything to the hub.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { EventEmitter } = require('node:events');
const { git } = require('./workspace');
const { resolveAgent, sandboxWrap, hasBwrap, createParser, realCommand } = require('./agents');
const { DATA } = require('./config');

const CONTEXT_LIMIT = 12000;

class Engine extends EventEmitter {
  constructor({ hub, getWorkspace, getConfig }) {
    super();
    Object.assign(this, { hub, getWorkspace, getConfig });
    this.runs = new Map(); // runId -> local run state
    this.approvalWaiters = new Map(); // approvalId -> resolve
    hub.on('message', (m) => this._onHub(m));
  }

  _onHub(m) {
    if (m.type === 'approval.result') { this.approvalWaiters.get(m.approvalId)?.(m.status === 'approved'); this.approvalWaiters.delete(m.approvalId); }
    if (m.type === 'run.stop') this.stop(m.runId, m.by);
  }
  _status(r, status, extra = {}) { r.status = status; this.hub.send({ type: 'run.status', runId: r.id, status, ...extra }); this.emit('changed', this.list()); }
  _out(r, lines) {
    if (!lines.length) return;
    r.log.push(...lines);
    fs.appendFileSync(path.join(r.dir, 'output.log'), lines.map((l) => `[${l.kind}] ${l.text}`).join('\n') + '\n');
    this.hub.send({ type: 'run.output', runId: r.id, lines });
  }
  list() { return [...this.runs.values()].map(({ proc, watcher, ...r }) => ({ ...r, log: undefined })); }

  async _approval(sid, runId, kind, detail) {
    const { approvalId } = await this.hub.request({ type: 'approval.request', sid, runId, kind, detail });
    return new Promise((resolve) => this.approvalWaiters.set(approvalId, resolve));
  }

  // Team context for the agent: who is doing what, pinned memory (with stale flags), handoffs.
  async buildContext(runId) {
    const ws = this.getWorkspace();
    const me = this.hub.state?.you?.name;
    const ctx = await this.hub.request({ type: 'context', runId });
    const L = ['# Team context from ZENRES Development Hub', '', `You are working for ${me} on project "${this.hub.project}". Teammates and their agents work on this codebase at the same time.`, ''];
    if (ctx.active.length) {
      L.push('## Agents running right now (avoid editing their files; if you must, say so in your final answer)');
      for (const r of ctx.active) L.push(`- ${r.user}'s ${r.agent}: "${r.prompt.slice(0, 200)}"${r.touched.length ? ` — touching: ${r.touched.slice(0, 20).join(', ')}` : ''}`);
      L.push('');
    }
    const editing = ctx.users.filter((u) => u.file && u.name !== me);
    if (editing.length) { L.push('## Files teammates have open'); for (const u of editing) L.push(`- ${u.name}: ${u.file}`); L.push(''); }
    const notes = ctx.notes.filter((n) => n.kind !== 'handoff' || n.to_user === me);
    if (notes.length) {
      L.push('## Team memory');
      for (const n of notes) {
        const stale = Object.entries(n.files).filter(([f, h]) => ws.hash(f) !== h).map(([f]) => f);
        L.push(`- ${n.kind === 'handoff' ? `HANDOFF from ${n.author}: ` : ''}**${n.title}** (${n.author})${Object.keys(n.files).length ? ` [pinned: ${Object.keys(n.files).join(', ')}]` : ''}${stale.length ? ` ⚠ STALE: ${stale.join(', ')} changed since this was written, verify before relying on it` : ''}`);
        if (n.body) L.push('  ' + n.body.replace(/\n/g, '\n  ').slice(0, 1200));
      }
      L.push('');
    }
    if (ctx.recent.length) {
      L.push('## Recent team activity');
      for (const e of ctx.recent.slice(-25)) {
        if (e.type === 'chat') L.push(`- ${e.user}: ${String(e.text).slice(0, 300)}`);
        else if (e.type === 'run.status' && ['done', 'merged', 'failed'].includes(e.status)) L.push(`- ${e.user}'s ${e.agent} run ${e.status}${e.summary ? `: ${String(e.summary).slice(0, 200)}` : ''}`);
        else if (e.type === 'handoff' || e.type === 'note') L.push(`- ${e.user} ${e.type === 'handoff' ? `handed off to ${e.to}` : 'noted'}: ${e.title}`);
      }
      L.push('');
    }
    L.push('## Leaving memory for the team',
      'To record a decision or fact teammates\' agents should know, write a markdown file to `.teamide/outbox/<short-name>.md`.',
      'Start it with a line `files: path/a.js, path/b.js` naming the files it is about, then a `# Title` line, then the note. ZENRES Development Hub publishes it and removes the file.');
    let text = L.join('\n');
    if (text.length > CONTEXT_LIMIT) text = text.slice(0, CONTEXT_LIMIT) + '\n…(truncated)';
    return text;
  }

  async start({ sid, agentId, prompt }) {
    const ws = this.getWorkspace(); if (!ws) throw new Error('Open a folder first');
    if (!(await ws.isRepo())) throw new Error('Agents need a git repository (each run gets its own branch)');
    const session = this.hub.state?.sessions.find((s) => s.id === sid);
    if (!session) throw new Error('Pick a session');
    const policy = session.policy;
    const cfg = this.getConfig();
    const agent = resolveAgent(agentId, cfg.customAgents);
    const me = this.hub.state.you.name;

    const id = crypto.randomBytes(4).toString('hex');
    const branch = `teamide/${me}/${agentId}-${id}`.toLowerCase().replace(/[^a-z0-9/._-]/g, '-');
    const dir = path.join(DATA, 'runs', id); fs.mkdirSync(dir, { recursive: true });
    const worktree = path.join(DATA, 'worktrees', `${ws.name}-${id}`);
    const r = { id, sid, agent: agentId, agentLabel: agent.label, prompt, branch, worktree, dir, status: 'pending', log: [], base: null, touched: new Set(), started: Date.now() };
    this.runs.set(id, r);
    await this.hub.request({ type: 'run.start', sid, runId: id, agent: agentId, prompt, branch, status: 'pending' });
    this.emit('changed', this.list());

    try {
      if (policy.approveStart) {
        this._out(r, [{ kind: 'meta', text: 'Waiting for a teammate to approve the start…' }]);
        if (!(await this._approval(sid, id, 'start', `${me} wants to run ${agent.label}: ${prompt.slice(0, 500)}`))) {
          this._status(r, 'stopped', { summary: 'Start was denied' }); return id;
        }
      }
      r.base = (await git(ws.root, ['rev-parse', 'HEAD'])).trim();
      await git(ws.root, ['worktree', 'add', '-q', '-b', branch, worktree, r.base]);
      const gitDir = path.resolve(ws.root, (await git(ws.root, ['rev-parse', '--git-common-dir'])).trim());

      const context = await this.buildContext(id).catch((e) => `# Team context unavailable (${e.message})`);
      fs.writeFileSync(path.join(dir, 'context.md'), context);
      const fullPrompt = `${prompt}\n\n---\n${context}`;

      const sandboxed = policy.sandbox && !agent.ownSandbox && hasBwrap();
      let command = realCommand(agent.command), args = agent.args({ prompt: fullPrompt, policy, sandboxed });
      if (sandboxed) ({ command, args } = sandboxWrap(agent, { worktree, gitDir, command, args }));
      if (policy.sandbox && !agent.ownSandbox && !hasBwrap()) this._out(r, [{ kind: 'error', text: 'bubblewrap (bwrap) is not installed: running WITHOUT the filesystem sandbox' }]);

      const env = { ...process.env, TEAMIDE_RUN: id, TEAMIDE_SESSION: sid, TEAMIDE_USER: me, TEAMIDE_CONTEXT: path.join(dir, 'context.md') };
      for (const k of Object.keys(env)) if (k === 'CLAUDECODE' || k.startsWith('CLAUDE_CODE_')) delete env[k]; // don't look like a nested session

      this._status(r, 'running', { branch });
      this._out(r, [{ kind: 'meta', text: `${agent.label} on branch ${branch}${sandboxed ? ' (sandboxed)' : agent.ownSandbox ? ' (agent\'s own sandbox)' : ''}` }]);
      const proc = spawn(command, args, { cwd: worktree, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
      r.proc = proc;
      this._watch(r);
      const parseLine = createParser();
      let buf = '';
      proc.stdout.on('data', (d) => {
        buf += d; let i; const lines = [];
        while ((i = buf.indexOf('\n')) >= 0) { lines.push(...parseLine(buf.slice(0, i))); buf = buf.slice(i + 1); }
        this._out(r, lines);
      });
      let errBuf = '';
      proc.stderr.on('data', (d) => { errBuf += d; let i; while ((i = errBuf.indexOf('\n')) >= 0) { const l = errBuf.slice(0, i); errBuf = errBuf.slice(i + 1); if (l.trim()) this._out(r, [{ kind: 'stderr', text: l }]); } });
      proc.on('error', (e) => { this._out(r, [{ kind: 'error', text: `Could not start ${agent.command}: ${e.message}` }]); });
      proc.on('close', (code) => { if (buf.trim()) this._out(r, parseLine(buf)); this._finish(r, code).catch((e) => this._out(r, [{ kind: 'error', text: e.message }])); });
    } catch (e) {
      this._out(r, [{ kind: 'error', text: e.message }]);
      this._status(r, 'failed', { summary: e.message });
    }
    return id;
  }

  // Report the agent's file edits live: touched files (for collision checks) and contents (for watchers).
  _watch(r) {
    const timers = new Map();
    try {
      r.watcher = fs.watch(r.worktree, { recursive: true }, (_e, f) => {
        if (!f) return;
        const rel = f.split(path.sep).join('/');
        if (rel === '.git' || rel.startsWith('.git/') || rel.includes('node_modules/')) return;
        clearTimeout(timers.get(rel));
        timers.set(rel, setTimeout(async () => {
          const abs = path.join(r.worktree, rel);
          let st; try { st = fs.statSync(abs); } catch { return; }
          if (!st.isFile()) return;
          if (!r.touched.has(rel) && !rel.startsWith('.teamide/')) { r.touched.add(rel); this.hub.send({ type: 'run.touch', runId: r.id, files: [rel] }); this.emit('changed', this.list()); }
          if (st.size < 256 * 1024) {
            const content = fs.readFileSync(abs, 'utf8');
            const base = await git(r.worktree, ['show', `${r.base}:${rel}`], { allowFail: true });
            const msg = { runId: r.id, path: rel, content, base: typeof base === 'string' ? base : '' };
            this.hub.send({ type: 'run.file', ...msg });
            this.emit('file', msg);
          }
        }, 250));
      });
    } catch {}
  }

  async _finish(r, code) {
    r.watcher?.close();
    r.proc = null;
    if (r.status === 'stopping') r.stopped = true;
    // Publish notes the agent left for the team.
    await this._publishOutbox(r).catch(() => {});
    await git(r.worktree, ['add', '-A']);
    const changed = (await git(r.worktree, ['diff', '--cached', '--name-only'])).split('\n').filter(Boolean);
    if (changed.length) await git(r.worktree, ['commit', '-q', '-m', `ZENRES Development Hub ${r.agentLabel}: ${r.prompt.split('\n')[0].slice(0, 60)}`, '-m', `Run ${r.id}`]);
    const diffstat = changed.length ? (await git(r.worktree, ['diff', '--shortstat', `${r.base}..HEAD`])).trim() : 'no changes';
    r.changed = changed; r.diffstat = diffstat; r.exitCode = code;
    const last = [...r.log].reverse().find((l) => l.kind === 'result' || l.kind === 'text');
    const status = r.stopped ? 'stopped' : code === 0 ? 'done' : 'failed';
    if (status === 'failed' && r.log.some((l) => /\b401\b|unauthori[sz]ed|not logged in|please (log|sign) in|authentication/i.test(l.text))) {
      this._out(r, [{ kind: 'error', text: `${r.agentLabel} is not signed in on this laptop. Open a terminal, run "${resolveAgent(r.agent, this.getConfig().customAgents).command}" (or its login command, e.g. "codex login") and sign in with your own plan, then run again.` }]);
    }
    this._status(r, status, { summary: last ? last.text.slice(0, 500) : `exit ${code}`, diffstat });
  }

  async _publishOutbox(r) {
    const dir = path.join(r.worktree, '.teamide', 'outbox');
    if (!fs.existsSync(dir)) return;
    const ws = this.getWorkspace();
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.md'))) {
      const text = fs.readFileSync(path.join(dir, f), 'utf8');
      const filesLine = text.match(/^files:\s*(.+)$/m)?.[1] || '';
      const title = text.match(/^#\s+(.+)$/m)?.[1] || f.replace(/\.md$/, '');
      const body = text.replace(/^files:.*$/m, '').replace(/^#\s+.+$/m, '').trim();
      const files = {};
      for (const p of filesLine.split(',').map((s) => s.trim()).filter(Boolean)) {
        const h = fs.existsSync(path.join(r.worktree, p)) ? require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(r.worktree, p))).digest('hex').slice(0, 16) : ws.hash(p);
        if (h) files[p] = h;
      }
      await this.hub.request({ type: 'note.create', sid: r.sid, title: `${title}`, body: `${body}\n\n(left by ${r.agentLabel} run ${r.id})`, files });
    }
    fs.rmSync(path.join(r.worktree, '.teamide', 'outbox'), { recursive: true, force: true });
  }

  stop(runId, by) {
    const r = this.runs.get(runId); if (!r?.proc) return;
    this._out(r, [{ kind: 'meta', text: `Stopped by ${by || 'you'}` }]);
    r.status = 'stopping';
    try { process.kill(-r.proc.pid, 'SIGTERM'); } catch {}
    setTimeout(() => { if (r.proc) try { process.kill(-r.proc.pid, 'SIGKILL'); } catch {} }, 5000);
  }

  async changes(runId) {
    const r = this.runs.get(runId); if (!r) throw new Error('This run was started on another machine or before a restart');
    const ws = this.getWorkspace();
    const names = (await git(ws.root, ['diff', '--name-status', `${r.base}..${r.branch}`], { allowFail: true }));
    return (typeof names === 'string' ? names : '').split('\n').filter(Boolean).map((l) => { const [st, ...p] = l.split('\t'); return { status: st, path: p.at(-1) }; });
  }
  async fileAt(runId, rel) {
    const r = this.runs.get(runId); const ws = this.getWorkspace();
    const show = async (ref) => { const o = await git(ws.root, ['show', `${ref}:${rel}`], { allowFail: true }); return typeof o === 'string' ? o : ''; };
    return { base: await show(r.base), head: await show(r.branch) };
  }

  // Merge the agent's branch into the branch checked out in this folder (approval first if the policy says so).
  async merge(runId) {
    const r = this.runs.get(runId); if (!r) throw new Error('Unknown run');
    if (!['done', 'stopped'].includes(r.status)) throw new Error('The run has not finished');
    if (!r.changed?.length) throw new Error('This run changed nothing');
    const ws = this.getWorkspace();
    const session = this.hub.state?.sessions.find((s) => s.id === r.sid);
    if (session?.policy.approveMerge) {
      this._out(r, [{ kind: 'meta', text: 'Waiting for a teammate to approve the merge…' }]);
      this._status(r, 'awaiting-merge', { diffstat: r.diffstat });
      const ok = await this._approval(r.sid, r.id, 'merge', `Merge ${r.branch} (${r.diffstat}): ${r.changed.slice(0, 30).join(', ')}`);
      if (!ok) { this._status(r, 'done', { summary: 'Merge was denied' }); return false; }
    }
    const res = await git(ws.root, ['merge', '--no-ff', '--no-edit', r.branch], { allowFail: true });
    if (typeof res !== 'string') {
      await git(ws.root, ['merge', '--abort'], { allowFail: true });
      this._status(r, 'done', { summary: 'Merge conflict: resolve it with git merge ' + r.branch });
      throw new Error(`Merge failed: ${(res.stderr || res.stdout).trim().slice(0, 400)}`);
    }
    await this.cleanup(r, false);
    this._status(r, 'merged');
    return true;
  }
  async discard(runId) {
    const r = this.runs.get(runId); if (!r) throw new Error('Unknown run');
    if (r.proc) throw new Error('Stop the run first');
    await this.cleanup(r, true);
    this._status(r, 'discarded');
  }
  async cleanup(r, deleteBranch) {
    const ws = this.getWorkspace();
    await git(ws.root, ['worktree', 'remove', '--force', r.worktree], { allowFail: true });
    if (deleteBranch) await git(ws.root, ['branch', '-D', r.branch], { allowFail: true });
  }
  stopAll() { for (const r of this.runs.values()) if (r.proc) this.stop(r.id, 'app exit'); }
}

module.exports = { Engine };
