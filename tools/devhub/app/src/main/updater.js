// Self-update for the AppImage: ask the hub which version is published, download it next to the
// running AppImage, check its SHA-256, swap it in atomically and restart.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');

// 1.2.10 > 1.2.9; pre-release tags sort before the plain version.
function newer(a, b) {
  const parse = (v) => { const [core, pre = ''] = String(v).replace(/^v/, '').split('-'); return { n: core.split('.').map((x) => parseInt(x, 10) || 0), pre }; };
  const x = parse(a), y = parse(b);
  for (let i = 0; i < 3; i++) if ((x.n[i] || 0) !== (y.n[i] || 0)) return (x.n[i] || 0) > (y.n[i] || 0);
  if (x.pre === y.pre) return false;
  return !x.pre ? true : !y.pre ? false : x.pre > y.pre;
}

class Updater extends EventEmitter {
  constructor({ app, getConfig }) {
    super();
    Object.assign(this, { app, getConfig });
    this.state = { current: app.getVersion(), status: 'idle', latest: null, progress: 0, error: '', checkedAt: 0 };
  }
  get target() { return process.env.APPIMAGE || null; } // set by the AppImage runtime
  _set(patch) { Object.assign(this.state, patch); this.emit('state', this.view()); }
  view() { return { ...this.state, canInstall: !!this.target }; }

  async check() {
    const { hubUrl, token } = this.getConfig();
    if (!hubUrl || !token) throw new Error('Sign in to a hub first');
    this._set({ status: 'checking', error: '' });
    try {
      const res = await fetch(new URL('/api/app/latest', hubUrl), { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || `Hub answered ${res.status}`);
      const available = newer(body.version, this.state.current);
      this.latest = body;
      this._set({ status: available ? 'available' : 'current', latest: { version: body.version, notes: body.notes || '', size: body.size, published: body.published }, checkedAt: Date.now() });
      return this.view();
    } catch (e) {
      this._set({ status: 'error', error: e.message, checkedAt: Date.now() });
      throw e;
    }
  }

  // Download and verify, then put the new AppImage in place. It runs from the next start.
  async download() {
    if (this.state.status === 'ready') return this.view();
    if (this.busy) return this.busy;
    this.busy = (async () => {
      if (!this.target) throw new Error('Self-update works in the AppImage build only (this copy runs from source)');
      if (this.state.status !== 'available') await this.check();
      if (this.state.status !== 'available') return this.view();
      const { hubUrl } = this.getConfig();
      const tmp = path.join(path.dirname(this.target), `.${path.basename(this.target)}.update`);
      this._set({ status: 'downloading', progress: 0, error: '' });
      try {
        const res = await fetch(new URL(this.latest.url, hubUrl), { signal: AbortSignal.timeout(30 * 60 * 1000) });
        if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`);
        const total = Number(res.headers.get('content-length')) || this.latest.size || 0;
        const hash = crypto.createHash('sha256');
        const out = fs.createWriteStream(tmp, { mode: 0o755 });
        let got = 0, lastEmit = 0;
        for await (const chunk of res.body) {
          hash.update(chunk); got += chunk.length;
          if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
          if (total && Date.now() - lastEmit > 200) { lastEmit = Date.now(); this._set({ progress: Math.min(0.99, got / total) }); }
        }
        await new Promise((resolve, reject) => out.end((e) => (e ? reject(e) : resolve())));
        if (this.latest.sha256 && hash.digest('hex') !== this.latest.sha256) throw new Error('The download was corrupted (checksum mismatch). Try again.');
        if (total && got !== total) throw new Error('The download was cut short. Try again.');
        fs.chmodSync(tmp, 0o755);
        fs.renameSync(tmp, this.target); // atomic on the same filesystem; the running copy stays mounted
        this._set({ status: 'ready', progress: 1 });
        return this.view();
      } catch (e) {
        fs.rmSync(tmp, { force: true });
        this._set({ status: 'error', error: e.message });
        throw e;
      }
    })();
    try { return await this.busy; } finally { this.busy = null; }
  }

  restart() {
    if (this.state.status !== 'ready') throw new Error('No update is ready yet');
    this.app.relaunch({ execPath: this.target, args: process.argv.slice(1) });
    this.app.quit();
  }

  // Check now and every few hours; with auto-update on, download in the background.
  start() {
    const tick = async () => {
      if (!this.getConfig().token) return;
      try {
        await this.check();
        if (this.state.status === 'available' && this.getConfig().autoUpdate !== false && this.target) await this.download();
      } catch {}
    };
    setTimeout(tick, 8000).unref?.();
    setInterval(tick, 4 * 3600 * 1000).unref?.();
  }
}

module.exports = { Updater, newer };
