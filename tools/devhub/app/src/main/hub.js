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
    ws.on('open', () => { this.backoff = 1000; this.emit('status', 'connected'); });
    ws.on('message', (d) => {
      let m; try { m = JSON.parse(d); } catch { return; }
      if (m.type === 'state') this.state = m;
      const p = m.reqId != null && this.pending.get(m.reqId);
      if (p) { this.pending.delete(m.reqId); m.type === 'error' ? p.reject(new Error(m.message)) : p.resolve(m); }
      this.emit('message', m);
    });
    ws.on('unexpected-response', (_req, res) => {
      this.emit('status', res.statusCode === 401 ? 'unauthorized' : `error ${res.statusCode}`);
      if (res.statusCode === 401) this.closed = true;
    });
    ws.on('error', () => {});
    ws.on('close', () => {
      for (const p of this.pending.values()) p.reject(new Error('Disconnected from hub'));
      this.pending.clear();
      if (this.closed) return;
      this.emit('status', 'reconnecting');
      setTimeout(() => !this.closed && this._open(), this.backoff);
      this.backoff = Math.min(this.backoff * 2, 15000);
    });
  }
  disconnect() { this.closed = true; this.ws?.close(); this.ws = null; }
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
