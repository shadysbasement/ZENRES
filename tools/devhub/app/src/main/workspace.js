// Files, search and git for the opened folder. Every path is checked to stay inside the folder.
const fs = require('node:fs');
const path = require('node:path');
const { watchTree } = require('./safe-watch');
const crypto = require('node:crypto');
const { execFile, spawn } = require('node:child_process');

const IGNORE = new Set(['.git', 'node_modules', '.next', 'dist', 'build', '.venv', '__pycache__', '.cache', '.turbo']);
const MAX_READ = 5 * 1024 * 1024;

function git(cwd, args, { input, allowFail } = {}) {
  return new Promise((resolve, reject) => {
    const p = execFile('git', args, { cwd, maxBuffer: 64 * 1024 * 1024, timeout: 30000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }, (err, stdout, stderr) => {
      if (err && !allowFail) return reject(new Error((stderr || err.message).trim()));
      resolve(err ? { code: err.code, stdout, stderr } : stdout);
    });
    if (input != null) { p.stdin.end(input); }
  });
}

class Workspace {
  constructor(root) {
    this.root = fs.realpathSync(root);
    this.name = path.basename(this.root);
    this.watcher = null;
  }
  abs(rel) {
    const a = path.resolve(this.root, String(rel || '.'));
    if (a !== this.root && !a.startsWith(this.root + path.sep)) throw new Error('Path outside the workspace');
    return a;
  }
  rel(abs) { return path.relative(this.root, abs).split(path.sep).join('/'); }

  async project() {
    try { const p = JSON.parse(fs.readFileSync(this.abs('.teamide.json'), 'utf8')).project; if (p) return slug(p); } catch {}
    const url = await git(this.root, ['remote', 'get-url', 'origin'], { allowFail: true });
    if (typeof url === 'string' && url.trim()) return slug(url.trim().replace(/\.git$/, '').split(/[/:]/).pop());
    return slug(this.name);
  }
  sharedBranch(fallback = 'dev') {
    try {
      const branch = JSON.parse(fs.readFileSync(this.abs('.teamide.json'), 'utf8')).sharedBranch;
      if (typeof branch === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,99}$/.test(branch)) return branch;
    } catch {}
    return fallback;
  }
  async isRepo() { return typeof (await git(this.root, ['rev-parse', '--git-dir'], { allowFail: true })) === 'string'; }

  list(rel = '') {
    const dir = this.abs(rel);
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter((d) => !IGNORE.has(d.name))
      .map((d) => ({ name: d.name, path: rel ? `${rel}/${d.name}` : d.name, dir: d.isDirectory() }))
      .sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name));
  }
  read(rel) {
    const a = this.abs(rel); const st = fs.statSync(a);
    if (st.size > MAX_READ) throw new Error('File is larger than 5 MB');
    const buf = fs.readFileSync(a);
    if (buf.includes(0)) throw new Error('Binary file');
    return buf.toString('utf8');
  }
  write(rel, content) { const a = this.abs(rel); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, content); }
  create(rel, dir) { const a = this.abs(rel); if (fs.existsSync(a)) throw new Error('Already exists'); dir ? fs.mkdirSync(a, { recursive: true }) : (fs.mkdirSync(path.dirname(a), { recursive: true }), fs.writeFileSync(a, '')); }
  rename(from, to) { fs.renameSync(this.abs(from), this.abs(to)); }
  remove(rel) { fs.rmSync(this.abs(rel), { recursive: true }); }
  hash(rel) { try { return crypto.createHash('sha256').update(fs.readFileSync(this.abs(rel))).digest('hex').slice(0, 16); } catch { return null; } }

  async search(q, { regex = false, caseSensitive = false } = {}) {
    if (!q) return [];
    const args = ['grep', '-n', '-I', '--untracked', '--no-color', '-e', q];
    if (!regex) args.splice(1, 0, '-F');
    if (!caseSensitive) args.splice(1, 0, '-i');
    const out = await git(this.root, args, { allowFail: true });
    const text = typeof out === 'string' ? out : out.stdout || '';
    return text.split('\n').filter(Boolean).slice(0, 2000).map((l) => {
      const m = l.match(/^(.*?):(\d+):(.*)$/); return m && { path: m[1], line: +m[2], text: m[3].slice(0, 300) };
    }).filter(Boolean);
  }

  watch(cb) {
    this.watcher?.close();
    const timers = new Map();
    try {
      this.watcher = watchTree(this.root, (rel) => {
        if (rel.split('/').some((p) => IGNORE.has(p))) return;
        clearTimeout(timers.get(rel));
        timers.set(rel, setTimeout(() => { timers.delete(rel); cb(rel); }, 150));
      });
    } catch { /* cannot watch this folder */ }
  }
  close() { this.watcher?.close(); }

  // ---- git ----
  async gitStatus() {
    if (!(await this.isRepo())) return { repo: false };
    const branch = (await git(this.root, ['rev-parse', '--abbrev-ref', 'HEAD'], { allowFail: true }));
    // -z keeps paths exact: without it git quotes names with spaces or non-ASCII characters ("a b.js"),
    // and staging or discarding the quoted name fails.
    const out = await git(this.root, ['status', '--porcelain=v1', '-uall', '-z']);
    const parts = out.split('\0'), files = [];
    for (let i = 0; i < parts.length; i++) {
      const l = parts[i]; if (l.length < 4) continue;
      files.push({ index: l[0], work: l[1], path: l.slice(3) });
      if (l[0] === 'R' || l[0] === 'C') i++; // a rename or copy is followed by its old path
    }
    const ab = await git(this.root, ['rev-list', '--left-right', '--count', '@{u}...HEAD'], { allowFail: true });
    const [behind, ahead] = typeof ab === 'string' ? ab.trim().split(/\s+/).map(Number) : [0, 0];
    return { repo: true, branch: typeof branch === 'string' ? branch.trim() : '?', files, ahead, behind };
  }
  async gitShow(ref, rel) { const r = await git(this.root, ['show', `${ref}:${rel}`], { allowFail: true }); return typeof r === 'string' ? r : ''; }
  gitStage(paths) { return git(this.root, ['add', '--', ...paths]); }
  gitUnstage(paths) { return git(this.root, ['reset', '-q', 'HEAD', '--', ...paths]); }
  async gitDiscard(paths) {
    // Untracked files have nothing to go back to: "git checkout" fails on them, so delete them instead.
    const untracked = new Set((await git(this.root, ['ls-files', '--others', '--exclude-standard', '-z', '--', ...paths])).split('\0').filter(Boolean));
    const tracked = paths.filter((p) => !untracked.has(p));
    for (const p of untracked) fs.rmSync(this.abs(p), { force: true, recursive: true });
    if (tracked.length) await git(this.root, ['checkout', '--', ...tracked]);
  }
  gitCommit(message) { return git(this.root, ['commit', '-m', message]); }
  async gitLog(n = 50) {
    const out = await git(this.root, ['log', `-${n}`, '--pretty=format:%h%x09%an%x09%ar%x09%s'], { allowFail: true });
    return (typeof out === 'string' ? out : '').split('\n').filter(Boolean).map((l) => { const [hash, author, when, subject] = l.split('\t'); return { hash, author, when, subject }; });
  }
  async gitBranches() { const out = await git(this.root, ['branch', '--format=%(refname:short)']); return out.split('\n').filter(Boolean); }
  gitCheckout(b, create) { return git(this.root, create ? ['checkout', '-b', b] : ['checkout', b]); }
  gitPull() { return git(this.root, ['pull', '--ff-only']); }
  gitPush() { return git(this.root, ['push', '-u', 'origin', 'HEAD']); }
}

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'project';

// A plain command runner for the terminal panel (no PTY: interactive programs are not supported).
class Terminal {
  constructor(cwd, onData) { this.cwd = cwd; this.onData = onData; this.proc = null; }
  run(cmd) {
    if (this.proc) throw new Error('A command is still running. Stop it first.');
    const p = spawn('bash', ['-lc', cmd], { cwd: this.cwd, env: { ...process.env, TERM: 'dumb', FORCE_COLOR: '0' }, detached: true });
    this.proc = p;
    p.stdout.on('data', (d) => this.onData({ kind: 'out', text: d.toString() }));
    p.stderr.on('data', (d) => this.onData({ kind: 'err', text: d.toString() }));
    p.on('close', (code) => { this.proc = null; this.onData({ kind: 'exit', code }); });
    p.on('error', (e) => { this.proc = null; this.onData({ kind: 'exit', code: e.message }); });
  }
  kill() { if (this.proc) try { process.kill(-this.proc.pid, 'SIGINT'); } catch {} }
}

module.exports = { Workspace, Terminal, git };
