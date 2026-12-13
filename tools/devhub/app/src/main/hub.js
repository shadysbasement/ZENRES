// One authenticated WebSocket to the hub, shared by the UI and the local engine.
const os = require('node:os');
const { EventEmitter } = require('node:events');
const WebSocket = require('ws');

class HubClient extends EventEmitter {
  constructor() { super(); this.ws = null; this.reqId = 0; this.pending = new Map(); this.closed = true; this.state = null; }

  connect({ hubUrl, token, project }) {
    this.disconnect();
    Object.assign(this, { hubUrl, token, project, closed: false, backoff: 1000 });
    this._open();
  }
  _open() {
    const u = new URL(this.hubUrl.replace(/^http/, 'ws'));
    u.pathname = u.pathname.replace(/\/$/, '') + '/ws';
    u.searchParams.set('project', this.project);
    u.searchParams.set('machine', os.hostname());
    const ws = new WebSocket(u.toString(), { headers: { authorization: `Bearer ${this.token}` }, maxPayload: 8 * 1024 * 1024 });
    this.ws = ws;
    this.emit('status', 'connecting');
    // Heartbeat: the hub pings every 20 s. If nothing arrives for 50 s the connection is dead even if
    // the OS still thinks it is open (hub restart behind a VPN, sleep, Wi-Fi change): drop it and reconnect.
    let quiet = null;
    const alive = () => { clearTimeout(quiet); quiet = setTimeout(() => { try { ws.terminate(); } catch {} }, 50000); };
    ws.on('ping', alive);
    ws.on('pong', alive);
    const keep = setInterval(() => { if (ws.readyState === 1) try { ws.ping(); } catch {} }, 25000);
    ws.on('close', () => { clearTimeout(quiet); clearInterval(keep); });
    ws.on('open', () => { if (!current()) return; this.backoff = 1000; alive(); this.emit('status', 'connected'); });
    // A socket replaced by a newer connect() (switching folders, signing in again) must go quiet:
    // it may not reconnect, report status, or fail the new socket's pending requests.
    const current = () => this.ws === ws;
    ws.on('message', (d) => {
      if (!current()) return;
      alive();
      let m; try { m = JSON.parse(d); } catch { return; }
      if (m.type === 'state') this.state = m;
      if (m.type === 'sessions' && this.state) this.state.sessions = m.sessions;
      const p = m.reqId != null && this.pending.get(m.reqId);
      if (p) { this.pending.delete(m.reqId); m.type === 'error' ? p.reject(new Error(m.message)) : p.resolve(m); }
      this.emit('message', m);
    });
    ws.on('unexpected-response', (_req, res) => {
      if (current()) {
        this.emit('status', res.statusCode === 401 ? 'unauthorized' : `error ${res.statusCode}`);
        if (res.statusCode === 401) this.closed = true;
      }
      // With this listener attached, ws leaves the handshake hanging: abort it so 'close' fires and a
      // hub that answered 502/503 while restarting is retried instead of leaving the app offline.
      res.resume?.(); try { ws.terminate(); } catch {}
    });
    ws.on('error', () => {});
    ws.on('close', () => {
      if (!current()) return;
      for (const p of this.pending.values()) p.reject(new Error('Disconnected from hub'));
      this.pending.clear();
      if (this.closed) return;
      this.emit('status', 'reconnecting');
      setTimeout(() => { if (!this.closed && this.ws === ws) this._open(); }, this.backoff);
      this.backoff = Math.min(this.backoff * 2, 15000);
    });
  }
  disconnect() {
    this.closed = true;
    for (const p of this.pending.values()) p.reject(new Error('Disconnected from hub'));
    this.pending.clear();
    const old = this.ws; this.ws = null;
    try { old?.readyState === 0 ? old.terminate() : old?.close(); } catch {}
  }
  get connected() { return this.ws?.readyState === 1; }

  send(m) { if (this.connected) this.ws.send(JSON.stringify(m)); return this.connected; }
  request(m, timeout = 15000) {
    return new Promise((resolve, reject) => {
      if (!this.connected) return reject(new Error('Not connected to hub'));
      const reqId = ++this.reqId;
      this.pending.set(reqId, { resolve, reject });
      this.ws.send(JSON.stringify({ ...m, reqId }));
      setTimeout(() => this.pending.delete(reqId) && reject(new Error('Hub did not answer')), timeout);
    });
  }
}

// Redeem an invite code for a token over HTTPS.
async function join(hubUrl, code, name) {
  const res = await fetch(new URL('/api/join', hubUrl), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, name }) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Hub answered ${res.status}`);
  return body;
}

module.exports = { HubClient, join };
