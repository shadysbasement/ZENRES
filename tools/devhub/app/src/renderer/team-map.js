// Team Map: a live, interactive graph of who is working on what.
// People -> their agents -> the files those agents write; people -> the file they have open;
// parent agent -> helper agent (dashed); agent <-> agent / human <-> agent messages travel along edges.
// Canvas 2D + a small force layout; no dependencies.

import { agentLogoHtml, drawAgentGlyph, drawOwnerDot } from './agent-icons.js';
import { resolveParentRun } from './live-helpers.mjs';
import { computeChatInputState, createRunChatView } from './run-chat.js';

const ACTIVE = new Set(['pending', 'running', 'stopping', 'awaiting-merge', 'conflict']);
const STATUS_COLOR = { running: null, pending: '#8b8b95', stopping: '#8b8b95', 'awaiting-merge': '#f4f3f1', conflict: '#f4717a', done: '#5a5a64', stopped: '#5a5a64', failed: '#e5484d', merged: '#46b06a' };
const AGENT_SHORT = { claude: 'Claude', codex: 'Codex', agy: 'Antigravity' };
const MSG_TTL = 10 * 60e3, PUSH_TTL = 6e3, BUBBLE_TTL = 5e3;
const folderOf = (p) => { const s = p.split('/'); return s.length <= 2 ? (s.length === 1 ? '·' : s[0]) : s.slice(0, 2).join('/'); };
const escH = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function createTeamMap(host, hooks) {
  host.innerHTML = `
    <canvas class="tm-canvas"></canvas>
    <div class="tm-bar">
      <span class="tm-title">Team Map</span>
      <div class="tm-seg" role="group">
        <button data-filter="all" class="on">Everything</button>
        <button data-filter="active">Active</button>
        <button data-filter="collisions">Collisions</button>
      </div>
      <button data-act="me">Focus me</button>
      <button data-act="fit">Fit</button>
      <span class="tm-person"></span>
    </div>
    <div class="tm-legend">
      <span><i class="lg-person"></i>Person</span><span><i class="lg-agent"></i>Agent</span>
      <span><i class="lg-helper"></i>Helper</span>
      <span><i class="lg-file"></i>File</span><span><i class="lg-folder"></i>Folder (click to open)</span>
      <span><i class="lg-hot"></i>Two or more people</span><span><i class="lg-msg"></i>Message</span>
    </div>
    <div class="tm-empty" hidden><b>Nobody is working yet</b><span>When you or a teammate opens a file or starts an agent, it shows up here.</span></div>
    <div class="tm-tip" hidden></div>
    <aside class="tm-drawer" hidden></aside>`;
  const cv = host.querySelector('canvas'), ctx = cv.getContext('2d');
  const tip = host.querySelector('.tm-tip'), drawer = host.querySelector('.tm-drawer'), empty = host.querySelector('.tm-empty');

  const nodes = new Map(); // id -> node
  let edges = [], data = { me: '', people: [], runs: [], messages: [] };
  const expanded = new Set(), packets = [], bubbles = [], flashes = new Map();
  let filter = 'all', personFilter = '', view = { x: 0, y: 0, k: 1 }, alpha = 1, visible = false, raf = 0;
  let hover = null, drag = null, pan = null, drawerFor = null, drawerTab = 'chat', fitted = false, settled = false, userMoved = false;
  let drawerChatHost = null, drawerChat = null, drawerRenderedKey = '';

  const agentShort = (agentId) => AGENT_SHORT[agentId] || hooks.agentLabel?.(agentId) || agentId || 'Agent';

  // ------------------------------------------------------------ model
  function build() {
    const want = new Map(), E = [];
    const color = (n) => hooks.colorOf(n);
    const people = new Map();
    for (const p of data.people) people.set(p.name, { ...p });
    for (const r of data.runs) if (!people.has(r.user)) people.set(r.user, { name: r.user, online: false });
    if (data.me && !people.has(data.me)) people.set(data.me, { name: data.me, online: true });

    // Discarded work leaves the map at once; finished, merged or stopped runs stay for 15 minutes.
    const runs = data.runs.filter((r) => r.status !== 'discarded' && (ACTIVE.has(r.status) || (Date.now() - (r.ended || r.started || 0) < 15 * 60e3)));
    const owners = new Map(); // path -> Set(owner names)
    const own = (path, who) => { if (!owners.has(path)) owners.set(path, new Set()); owners.get(path).add(who); };
    for (const p of people.values()) if (p.file) own(p.file, p.name);
    for (const r of runs) for (const f of r.touched || []) own(f, r.user);
    const hot = new Set([...owners].filter(([, s]) => s.size > 1).map(([f]) => f));

    const keepFile = (f) => filter !== 'collisions' || hot.has(f);
    const keepRun = (r) => filter === 'all' || (filter === 'active' && ACTIVE.has(r.status)) || (filter === 'collisions' && (r.touched || []).some((f) => hot.has(f)));
    const keepPerson = (n) => !personFilter || personFilter === n;

    // folders: auto-open small ones and ones with collisions
    const files = [...owners.keys()].filter(keepFile);
    const byFolder = new Map();
    for (const f of files) { const d = folderOf(f); if (!byFolder.has(d)) byFolder.set(d, []); byFolder.get(d).push(f); }
    const open = (d) => expanded.has(d) || (!expanded.has('!' + d) && (byFolder.get(d).length <= 4 || byFolder.get(d).some((f) => hot.has(f))));
    const fileNode = (f) => { const d = folderOf(f); return open(d) ? 'f:' + f : 'd:' + d; };

    for (const p of people.values()) {
      if (!keepPerson(p.name)) continue;
      const pr = runs.filter((r) => r.user === p.name && keepRun(r));
      if (filter !== 'all' && !pr.length && !(p.file && keepFile(p.file))) continue;
      want.set('p:' + p.name, { kind: 'person', label: p.name, color: color(p.name), me: p.name === data.me, online: p.online !== false, machine: p.machine, file: p.file, r: 17 });
      if (p.file && keepFile(p.file)) E.push({ a: 'p:' + p.name, b: fileNode(p.file), kind: 'open', color: color(p.name) });
      for (const r of pr) {
        const id = 'a:' + r.id;
        want.set(id, { kind: 'agent', label: agentShort(r.agent), color: color(r.user), run: r, r: 13, parent: 'p:' + p.name });
        E.push({ a: 'p:' + p.name, b: id, kind: 'own', color: color(r.user) });
        for (const f of (r.touched || []).filter(keepFile)) E.push({ a: id, b: fileNode(f), kind: 'write', live: r.status === 'running', color: color(r.user), file: f });
      }
    }
    // parent -> child helper edges
    for (const r of runs) {
      if (!r.parent) continue;
      const childId = 'a:' + r.id;
      const parentId = 'a:' + r.parent;
      if (want.has(childId) && want.has(parentId)) {
        E.push({ a: parentId, b: childId, kind: 'helper', color: color(r.user) });
      }
    }
    // only keep files that something still points at
    const used = new Set(E.map((e) => e.b));
    for (const [d, list] of byFolder) {
      const isOpen = open(d);
      const anyHot = list.some((f) => hot.has(f));
      if (!isOpen) { if (used.has('d:' + d)) want.set('d:' + d, { kind: 'folder', label: d, count: list.length, hot: anyHot, r: 9 + Math.min(10, Math.sqrt(list.length) * 2) }); continue; }
      for (const f of list) if (used.has('f:' + f)) want.set('f:' + f, { kind: 'file', label: f.split('/').pop(), path: f, folder: d, hot: hot.has(f), owners: [...owners.get(f)], r: hot.has(f) ? 8 : 6 });
    }
    // messages as edges between existing endpoints
    const now = Date.now();
    for (const m of data.messages) {
      if (now - m.at > MSG_TTL) continue;
      const a = endpoint(m, 'from'), bs = endpoints(m);
      for (const b of bs) if (want.has(a) && want.has(b) && a !== b) E.push({ a, b, kind: 'msg', color: hooks.colorOf(m.fromUser), msg: m });
    }

    // sync nodes, keeping positions
    for (const [id, n] of nodes) if (!want.has(id)) nodes.delete(id);
    for (const [id, w] of want) {
      let n = nodes.get(id);
      if (!n) {
        const parentAgent = w.run?.parent ? nodes.get('a:' + w.run.parent) : null;
        const near = parentAgent || (w.parent && nodes.get(w.parent)) || seedNear(id, E) || { x: (Math.random() - 0.5) * 200, y: (Math.random() - 0.5) * 200 };
        n = { id, x: near.x + (Math.random() - 0.5) * 60, y: near.y + (Math.random() - 0.5) * 60, vx: 0, vy: 0, born: now };
        nodes.set(id, n); alpha = Math.max(alpha, 0.5);
      }
      Object.assign(n, w);
    }
    edges = E.filter((e) => nodes.has(e.a) && nodes.has(e.b));
    if (hover && nodes.get(hover.id) !== hover) hover = null;
    empty.hidden = nodes.size > 0;
    if (drawerFor && !nodes.has(drawerFor)) closeDrawer(); else if (drawerFor) renderDrawer();
    host.querySelector('.tm-person').innerHTML = personFilter ? `Showing ${escH(personFilter)} <button data-act="clearp">✕</button>` : '';
  }
  function seedNear(id, E) { for (const e of E) { if (e.b === id && nodes.get(e.a)) return nodes.get(e.a); if (e.a === id && nodes.get(e.b)) return nodes.get(e.b); } return null; }
  function endpoint(m) { return m.fromRun ? 'a:' + m.fromRun : 'p:' + m.fromUser; }
  function endpoints(m) {
    if (Array.isArray(m.toRuns) && m.toRuns.length) return m.toRuns.map((id) => 'a:' + id);
    if (m.toRun) return ['a:' + m.toRun];
    const t = String(m.to || '');
    if (t === '*') return [...nodes.keys()].filter((k) => k.startsWith('a:') && k !== endpoint(m));
    if (t.startsWith('a:')) return [t];
    const [u, agent] = t.replace(/^@/, '').split('/');
    if (!agent) return data.runs.some((r) => r.id === t) ? ['a:' + t] : ['p:' + u];
    const hits = data.runs.filter((r) => r.user === u && r.agent === agent && ACTIVE.has(r.status)).map((r) => 'a:' + r.id);
    return hits.length ? hits : ['p:' + u];
  }

  // ------------------------------------------------------------ physics
  const LEN = { own: 95, helper: 90, write: 150, open: 190, msg: 260 };
  function step() {
    const list = [...nodes.values()];
    if (alpha < 0.005 && !drag) return;
    const n = list.length;
    for (let i = 0; i < n; i++) {
      const a = list[i];
      for (let j = i + 1; j < n; j++) {
        const b = list[j];
        let dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
        if (d2 > 640000) continue;
        if (d2 < 1) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 1; }
        const rep = (a.kind === 'person' || b.kind === 'person' ? 9000 : a.kind === 'file' && b.kind === 'file' ? 1600 : 3200) / d2;
        const d = Math.sqrt(d2), fx = (dx / d) * rep, fy = (dy / d) * rep;
        a.vx -= fx; a.vy -= fy; b.vx += fx; b.vy += fy;
      }
    }
    for (const e of edges) {
      if (e.kind === 'msg') continue;
      const a = nodes.get(e.a), b = nodes.get(e.b);
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
      const f = (d - (LEN[e.kind] || 100)) * 0.03, fx = (dx / d) * f, fy = (dy / d) * f;
      a.vx += fx; a.vy += fy; b.vx -= fx; b.vy -= fy;
    }
    for (const p of list) {
      p.vx -= p.x * 0.0025; p.vy -= p.y * 0.0025; // gravity to centre
      if (p.fixed) { p.vx = p.vy = 0; continue; }
      p.x += (p.vx *= 0.82) * alpha * 1.6; p.y += (p.vy *= 0.82) * alpha * 1.6;
    }
    alpha *= 0.985;
  }

  // ------------------------------------------------------------ drawing
  function resize() {
    const r = host.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    cv.width = Math.max(1, r.width * dpr); cv.height = Math.max(1, r.height * dpr);
    cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
  }
  const W = () => cv.width / (window.devicePixelRatio || 1), H = () => cv.height / (window.devicePixelRatio || 1);
  const toScreen = (x, y) => [(x * view.k) + view.x + W() / 2, (y * view.k) + view.y + H() / 2];
  const toWorld = (sx, sy) => [(sx - view.x - W() / 2) / view.k, (sy - view.y - H() / 2) / view.k];

  function draw(t) {
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W(), H());
    // dotted backdrop
    ctx.fillStyle = '#16161b';
    const g = 28 * view.k; if (g > 8) {
      const ox = ((view.x + W() / 2) % g + g) % g, oy = ((view.y + H() / 2) % g + g) % g;
      for (let x = ox; x < W(); x += g) for (let y = oy; y < H(); y += g) ctx.fillRect(x, y, 1.2, 1.2);
    }
    ctx.save(); ctx.translate(view.x + W() / 2, view.y + H() / 2); ctx.scale(view.k, view.k);
    const focus = hover ? neighbours(hover.id) : null;
    const dim = (id) => focus && !focus.has(id);

    for (const e of edges) {
      const a = nodes.get(e.a), b = nodes.get(e.b);
      const faded = focus && !(focus.has(e.a) && focus.has(e.b));
      ctx.globalAlpha = faded ? 0.08 : 1;
      ctx.beginPath();
      if (e.kind === 'msg') {
        const mx = (a.x + b.x) / 2 - (b.y - a.y) * 0.18, my = (a.y + b.y) / 2 + (b.x - a.x) * 0.18;
        ctx.moveTo(a.x, a.y); ctx.quadraticCurveTo(mx, my, b.x, b.y);
        ctx.strokeStyle = e.color; ctx.globalAlpha *= 0.35; ctx.lineWidth = 1.2; ctx.setLineDash([2, 4]); ctx.stroke();
      } else if (e.kind === 'helper') {
        const dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist, uy = dy / dist;
        const endX = b.x - ux * (b.r + 4), endY = b.y - uy * (b.r + 4);
        ctx.moveTo(a.x, a.y); ctx.lineTo(endX, endY);
        ctx.strokeStyle = '#f4f3f1'; ctx.globalAlpha *= 0.85; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]); ctx.stroke();
        ctx.setLineDash([]);
        // Arrowhead pointing to child helper
        ctx.beginPath();
        ctx.moveTo(endX, endY);
        ctx.lineTo(endX - ux * 6 - uy * 3.5, endY - uy * 6 + ux * 3.5);
        ctx.lineTo(endX - ux * 6 + uy * 3.5, endY - uy * 6 - ux * 3.5);
        ctx.closePath();
        ctx.fillStyle = '#f4f3f1';
        ctx.fill();
        if (dist > 34) {
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          ctx.font = '600 9px ui-sans-serif, system-ui';
          const tw = ctx.measureText('helper').width + 8;
          ctx.fillStyle = '#12131a';
          roundRect(mx - tw / 2, my - 7, tw, 14, 4); ctx.fill();
          ctx.fillStyle = '#f4f3f1'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('helper', mx, my + 0.5);
        }
      } else {
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        if (e.kind === 'own') { ctx.strokeStyle = e.color; ctx.globalAlpha *= 0.55; ctx.lineWidth = 2; ctx.setLineDash([]); }
        else if (e.kind === 'open') { ctx.strokeStyle = e.color; ctx.globalAlpha *= 0.35; ctx.lineWidth = 1; ctx.setLineDash([1, 3]); }
        else { ctx.strokeStyle = e.color; ctx.globalAlpha *= e.live ? 0.85 : 0.3; ctx.lineWidth = e.live ? 1.8 : 1.1; ctx.setLineDash(e.live ? [6, 6] : []); ctx.lineDashOffset = e.live ? -t / 40 : 0; }
        ctx.stroke();
      }
    }
    ctx.setLineDash([]); ctx.globalAlpha = 1;

    // packets
    for (let i = packets.length - 1; i >= 0; i--) {
      const p = packets[i], a = nodes.get(p.a), b = nodes.get(p.b);
      const k = (t - p.t0) / 1100; if (k >= 1 || !a || !b) { packets.splice(i, 1); continue; }
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      const mx = (a.x + b.x) / 2 - (b.y - a.y) * 0.18, my = (a.y + b.y) / 2 + (b.x - a.x) * 0.18;
      const x = (1 - e) * (1 - e) * a.x + 2 * (1 - e) * e * mx + e * e * b.x, y = (1 - e) * (1 - e) * a.y + 2 * (1 - e) * e * my + e * e * b.y;
      ctx.shadowColor = p.color; ctx.shadowBlur = 14; ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
    }

    const showFileLabels = view.k > 0.75;
    for (const n of nodes.values()) {
      const baseAlpha = dim(n.id) ? 0.15 : Math.min(1, (t - (n.drawBorn ??= t)) / 400);
      ctx.globalAlpha = baseAlpha;
      const fl = flashes.get(n.path || n.label);
      if (n.kind === 'person') {
        ctx.fillStyle = '#121215'; ctx.strokeStyle = n.color; ctx.lineWidth = n.me ? 3 : 2;
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = n.color; ctx.font = '600 13px "Geist Variable", ui-sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(n.label.slice(0, 1).toUpperCase(), n.x, n.y + 1);
        ctx.fillStyle = n.online ? '#46b06a' : '#5a5a64'; ctx.beginPath(); ctx.arc(n.x + n.r * 0.72, n.y - n.r * 0.72, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e6e6ea'; ctx.font = '600 12px ui-sans-serif, system-ui'; ctx.fillText(n.label + (n.me ? ' (you)' : ''), n.x, n.y + n.r + 12);
      } else if (n.kind === 'agent') {
        const st = n.run.status, ring = STATUS_COLOR[st] ?? n.color;
        if (st === 'running') { const pr = n.r + 4 + 4 * Math.sin(t / 260); ctx.strokeStyle = n.color; ctx.globalAlpha = baseAlpha * 0.35; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(n.x, n.y, pr, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = baseAlpha; }
        ctx.fillStyle = '#17171b'; ctx.strokeStyle = ring; ctx.lineWidth = 2.2;
        roundRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2, 6); ctx.fill(); ctx.stroke();
        drawAgentGlyph(ctx, n.run.agent, n.x, n.y, n.r * 1.32, n.label, ring);
        drawOwnerDot(ctx, n.x + n.r - 1.5, n.y + n.r - 1.5, n.color, '#0c0c0e');
        ctx.fillStyle = '#b9b9c2'; ctx.font = '11px ui-sans-serif, system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(n.label + (st !== 'running' ? ` · ${st}` : ''), n.x, n.y + n.r + 14);
      } else if (n.kind === 'folder') {
        ctx.fillStyle = n.hot ? '#2a1519' : '#15161c'; ctx.strokeStyle = n.hot ? '#f4717a' : '#3a3d4c'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#9a9aa5'; ctx.font = '10px ui-monospace, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(n.count), n.x, n.y + 0.5);
        ctx.fillStyle = '#8b8b95'; ctx.fillText(n.label + '/', n.x, n.y + n.r + 10);
      } else {
        if (n.hot) { ctx.shadowColor = '#f4717a'; ctx.shadowBlur = 10 + 6 * Math.sin(t / 300); }
        if (fl) { const k = 1 - (t - fl) / PUSH_TTL; if (k > 0) { ctx.strokeStyle = '#f4f3f1'; ctx.globalAlpha = k; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(n.x, n.y, n.r + 10 * (1 - k) + 3, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = baseAlpha; } }
        ctx.fillStyle = n.hot ? '#f4717a' : '#c9cbd6';
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r * 0.7, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
        if (showFileLabels || n.hot || hover === n) { ctx.fillStyle = n.hot ? '#f4a3aa' : '#8b8b95'; ctx.font = '10.5px ui-monospace, monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(n.label, n.x + n.r + 3, n.y); }
      }
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // speech bubbles (screen space)
    for (let i = bubbles.length - 1; i >= 0; i--) {
      const b = bubbles[i], n = nodes.get(b.node); const age = t - b.t0;
      if (age > BUBBLE_TTL || !n) { bubbles.splice(i, 1); continue; }
      if (age < 900) continue; // wait for the packet to land
      const [sx, sy] = toScreen(n.x, n.y);
      const a = Math.min(1, (age - 900) / 200, (BUBBLE_TTL - age) / 400);
      ctx.globalAlpha = a; ctx.font = '12px ui-sans-serif, system-ui';
      const text = b.text.length > 64 ? b.text.slice(0, 63) + '…' : b.text;
      const w = Math.min(320, ctx.measureText(text).width + 18), h = 24, x = sx - w / 2, y = sy - (n.r || 13) * view.k - h - 12;
      ctx.fillStyle = '#1d1f29'; ctx.strokeStyle = b.color; ctx.lineWidth = 1;
      roundRect(x, y, w, h, 8); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx - 5, y + h); ctx.lineTo(sx, y + h + 6); ctx.lineTo(sx + 5, y + h); ctx.fillStyle = '#1d1f29'; ctx.fill();
      ctx.fillStyle = '#e6e6ea'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 9, y + h / 2, w - 18);
      ctx.globalAlpha = 1;
    }
  }
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function neighbours(id) { const s = new Set([id]); for (const e of edges) { if (e.a === id) s.add(e.b); if (e.b === id) s.add(e.a); } return s; }

  function loop(t) {
    raf = 0; if (!visible) return;
    step(); draw(t);
    if (!fitted && nodes.size && alpha < 0.4) { fit(); fitted = true; settled = false; }
    if (fitted && !settled && !userMoved && alpha < 0.03) { fit(); settled = true; }
    raf = requestAnimationFrame(loop);
  }
  function fit(only) {
    const list = [...nodes.values()].filter((n) => !only || only.has(n.id)); if (!list.length) return;
    const xs = list.map((n) => n.x), ys = list.map((n) => n.y);
    const minX = Math.min(...xs) - 80, maxX = Math.max(...xs) + 80, minY = Math.min(...ys) - 80, maxY = Math.max(...ys) + 80;
    view.k = Math.max(0.3, Math.min(1.6, Math.min(W() / (maxX - minX), H() / (maxY - minY))));
    view.x = -((minX + maxX) / 2) * view.k; view.y = -((minY + maxY) / 2) * view.k;
  }

  // ------------------------------------------------------------ interaction
  function pick(sx, sy) {
    const [x, y] = toWorld(sx, sy); let best = null, bd = Infinity;
    for (const n of nodes.values()) { const d = Math.hypot(n.x - x, n.y - y); if (d < (n.r + 6) && d < bd) { best = n; bd = d; } }
    return best;
  }
  function pickEdge(sx, sy) {
    const [x, y] = toWorld(sx, sy);
    for (const e of edges) {
      if (e.kind !== 'msg') continue;
      const a = nodes.get(e.a), b = nodes.get(e.b);
      for (let k = 0; k <= 1; k += 0.05) {
        const mx = (a.x + b.x) / 2 - (b.y - a.y) * 0.18, my = (a.y + b.y) / 2 + (b.x - a.x) * 0.18;
        const px = (1 - k) * (1 - k) * a.x + 2 * (1 - k) * k * mx + k * k * b.x, py = (1 - k) * (1 - k) * a.y + 2 * (1 - k) * k * my + k * k * b.y;
        if (Math.hypot(px - x, py - y) < 6 / view.k) return e;
      }
    }
    return null;
  }
  const local = (ev) => { const r = cv.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
  cv.addEventListener('pointerdown', (ev) => {
    const [sx, sy] = local(ev); const n = pick(sx, sy);
    cv.setPointerCapture(ev.pointerId);
    if (n) { drag = { n, moved: false, sx, sy }; n.fixed = true; } else pan = { sx, sy, x: view.x, y: view.y, moved: false };
  });
  cv.addEventListener('pointermove', (ev) => {
    const [sx, sy] = local(ev);
    if (drag) { const [x, y] = toWorld(sx, sy); if (Math.hypot(sx - drag.sx, sy - drag.sy) > 3) drag.moved = true; drag.n.x = x; drag.n.y = y; alpha = Math.max(alpha, 0.25); return; }
    if (pan) { userMoved = true; view.x = pan.x + sx - pan.sx; view.y = pan.y + sy - pan.sy; if (Math.hypot(sx - pan.sx, sy - pan.sy) > 3) pan.moved = true; return; }
    const n = pick(sx, sy); hover = n; cv.style.cursor = n || pickEdge(sx, sy) ? 'pointer' : 'grab';
    showTip(n, sx, sy);
  });
  cv.addEventListener('pointerup', (ev) => {
    const [sx, sy] = local(ev);
    if (drag) { const n = drag.n; if (!drag.moved) { n.fixed = n.pinned; click(n); } else n.pinned = true; drag = null; return; }
    if (pan && !pan.moved) { const e = pickEdge(sx, sy); if (e) openDrawer(e.a.startsWith('a:') ? e.a : e.b); else closeDrawer(); }
    pan = null;
  });
  cv.addEventListener('dblclick', (ev) => { const n = pick(...local(ev)); if (n) { n.fixed = n.pinned = false; alpha = Math.max(alpha, 0.3); } });
  cv.addEventListener('pointerleave', () => { hover = null; tip.hidden = true; });
  cv.addEventListener('wheel', (ev) => {
    ev.preventDefault(); userMoved = true;
    const [sx, sy] = local(ev), [wx, wy] = toWorld(sx, sy);
    view.k = Math.max(0.2, Math.min(3, view.k * Math.exp(-ev.deltaY * 0.0015)));
    view.x = sx - W() / 2 - wx * view.k; view.y = sy - H() / 2 - wy * view.k;
  }, { passive: false });

  function click(n) {
    if (n.kind === 'folder') { expanded.add(n.label); expanded.delete('!' + n.label); build(); return; }
    if (n.kind === 'file') {
      const writer = edges.find((e) => e.b === n.id && e.kind === 'write' && e.live);
      if (writer) hooks.watchRun(writer.a.slice(2), n.path); else hooks.openFile(n.path);
      return;
    }
    if (n.kind === 'person') { personFilter = personFilter === n.label ? '' : n.label; build(); fit(personFilter ? neighbours(n.id) : null); return; }
    if (n.kind === 'agent') openDrawer(n.id);
  }
  host.querySelector('.tm-bar').addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.filter) { filter = b.dataset.filter; host.querySelectorAll('[data-filter]').forEach((x) => x.classList.toggle('on', x === b)); hover = null; build(); alpha = 0.6; fitted = false; }
    if (b.dataset.act === 'fit') { userMoved = false; fit(); }
    if (b.dataset.act === 'me') { const me = nodes.get('p:' + data.me); if (me) fit(neighbours(me.id)); }
    if (b.dataset.act === 'clearp') { personFilter = ''; build(); fitted = false; }
  });

  function showTip(n, sx, sy) {
    if (!n) { tip.hidden = true; return; }
    let h = '';
    if (n.kind === 'person') h = `<b style="color:${n.color}">${escH(n.label)}</b>${n.me ? ' (you)' : ''}<br>${n.online ? 'Online' : 'Offline'}${n.machine ? ' · ' + escH(n.machine) : ''}${n.file ? `<br>Has <code>${escH(n.file)}</code> open` : ''}<br><span class="dim">Click to show only ${escH(n.label)}</span>`;
    if (n.kind === 'agent') {
      const r = n.run;
      const parentRun = resolveParentRun(r, data.runs, [], hooks.getAgents?.() || []);
      const helperNote = parentRun ? `<br><span class="dim">helper of ${escH(parentRun.shortLabel || parentRun.label)}</span>` : '';
      h = `<b style="color:${n.color}">${escH(r.user)}'s ${escH(n.label)}</b> · ${escH(r.status)}${helperNote}<br>${escH((r.prompt || '').slice(0, 160))}${r.started ? `<br><span class="dim">${hooks.elapsed(r.started)} · ${(r.touched || []).length} files</span>` : ''}<br><span class="dim">Click for its conversation and changes</span>`;
    }
    if (n.kind === 'folder') h = `<b>${escH(n.label)}/</b><br>${n.count} files being worked on${n.hot ? '<br><span class="hot">Two or more people in here</span>' : ''}<br><span class="dim">Click to open the folder</span>`;
    if (n.kind === 'file') h = `<code>${escH(n.path)}</code><br>${n.owners.map((o) => `<span style="color:${hooks.colorOf(o)}">${escH(o)}</span>`).join(', ')}${n.hot ? '<br><span class="hot">Two or more people are on this file</span>' : ''}<br><span class="dim">Click to open${edges.some((e) => e.b === n.id && e.live) ? ' (live view of the agent\'s edits)' : ''}</span>`;
    tip.innerHTML = h; tip.hidden = false;
    const r = host.getBoundingClientRect();
    tip.style.left = Math.min(sx + 14, r.width - 300) + 'px'; tip.style.top = Math.min(sy + 14, r.height - 120) + 'px';
  }

  // ------------------------------------------------------------ conversation drawer
  function openDrawer(id) {
    const changed = drawerFor !== id;
    drawerFor = id;
    if (changed) {
      const n = nodes.get(id);
      const isMine = n?.kind === 'agent' && !!(data.me && n.run?.user === data.me);
      drawerTab = isMine ? 'chat' : 'team';
      drawerRenderedKey = '';
      drawerChat = null;
      drawerChatHost = null;
      if (n?.kind === 'agent') hooks.onOpenDrawer?.(n.run);
    }
    drawer.hidden = false; tip.hidden = true; hover = null;
    renderDrawer();
  }
  function closeDrawer() {
    drawerFor = null;
    drawerRenderedKey = '';
    drawerChat = null;
    drawerChatHost = null;
    drawer.hidden = true;
  }

  function renderDrawer() {
    const n = nodes.get(drawerFor); if (!n) return closeDrawer();
    const runId = n.kind === 'agent' ? n.run.id : null;
    const r = n.run;
    const isMine = n.kind === 'agent' && !!(data.me && r.user === data.me);
    const mine = data.messages.filter((m) => (runId ? m.fromRun === runId || endpoints(m).includes(drawerFor) : m.fromUser === n.label || endpoints(m).includes(drawerFor)));
    const byId = new Map(mine.map((m) => [m.id, m])), depth = (m) => { let d = 0, x = m; while (x?.re && byId.has(x.re) && d < 4) { x = byId.get(x.re); d++; } return d; };
    const who = (m) => {
      const icon = m.fromAgent && m.fromAgent !== 'human'
        ? agentLogoHtml(m.fromAgent, { user: m.fromUser, userColor: hooks.colorOf(m.fromUser), label: agentShort(m.fromAgent), size: 13, ringBg: '#121216' })
        : `<span class="dot" style="background:${hooks.colorOf(m.fromUser)}"></span>`;
      return `<span class="tm-msg-who">${icon}<b style="color:${hooks.colorOf(m.fromUser)}">${escH(m.fromUser)}${m.fromAgent && m.fromAgent !== 'human' ? '/' + escH(agentShort(m.fromAgent)) : ''}</b></span>`;
    };
    const dest = (m) => escH(m.toRun ? labelOfRun(m.toRun) : m.to === '*' ? 'everyone' : String(m.to || '').replace(/^@/, ''));

    const agentsList = hooks.getAgents?.() || [];
    const parentRun = r ? resolveParentRun(r, data.runs, [], agentsList) : null;
    const helperChip = parentRun
      ? `<button type="button" class="helper-chip" data-parent-run="${escH(parentRun.id)}" title="Open parent run">${parentRun.agent ? agentLogoHtml(parentRun.agent, { size: 12, label: parentRun.label }) : ''}helper of ${escH(parentRun.shortLabel || parentRun.label)}</button>`
      : '';
    const turns = Number(r?.turns || 0);
    const headTitle = n.kind === 'agent'
      ? `${agentLogoHtml(r.agent, { label: n.label, user: r.user, userColor: n.color, size: 18, ringBg: '#121216' })}
         <b style="color:${n.color}">${escH(r.user)}'s ${escH(n.label)}</b>
         <span class="pill badge ${escH(r.status)}">${escH(r.status)}</span>
         ${turns > 1 ? `<span class="turns-pill">${turns} turns</span>` : ''}
         ${helperChip}`
      : `<b style="color:${n.color}">${escH(n.label)}</b>`;

    // For my runs: default to Chat (run:followup), with optional Agent msgs toggle.
    // For teammate runs: default to Team msgs (agent.msg), with optional Chat/Output view.
    const showChatMode = n.kind === 'agent' && isMine && drawerTab === 'chat';
    const conn = hooks.getConn?.() ?? 'connected';
    const localRun = runId ? (hooks.getLocalRun ? hooks.getLocalRun(runId) : (hooks.isLocal?.(runId) ? r : null)) : null;
    const isLocal = !!localRun;
    const updateNeeded = !!(hooks.isFollowupUpdateNeeded?.());
    const events = runId ? (hooks.getRunEvents?.(runId) || []) : [];

    // Preserve active reply text & focus if updating an already-rendered drawer for the same node & tab.
    const key = `${drawerFor}:${drawerTab}:${isMine ? '1' : '0'}`;
    if (drawerRenderedKey === key && showChatMode && drawerChat) {
      // Update header, files/actions, and stream without destroying the active composer
      const hEl = drawer.querySelector('.tm-head-info');
      if (hEl) hEl.innerHTML = headTitle;
      const filesEl = drawer.querySelector('.tm-files');
      if (filesEl && r) filesEl.innerHTML = (r.touched || []).map((f) => `<a data-file="${escH(f)}">${escH(f)}</a>`).join('') || '<span class="dim">No files yet</span>';
      const tabsEl = drawer.querySelector('.tm-drawer-tabs');
      if (tabsEl) {
        const msgTab = tabsEl.querySelector('[data-dtab="team"]');
        if (msgTab) msgTab.textContent = mine.length ? `Agent msgs (${mine.length})` : 'Agent msgs';
      }
      drawerChat.updateStream({
        run: r,
        events,
        isMine,
        isLocal,
        localRun,
        conn,
        updateNeeded,
        agents: agentsList,
        parentRun,
      });
      return;
    }

    let prevDraft = '', hadFocus = false;
    if (drawerRenderedKey === key && !showChatMode) {
      const prevInp = drawer.querySelector('.tm-reply input');
      if (prevInp) {
        prevDraft = prevInp.value;
        hadFocus = document.activeElement === prevInp;
      }
    }

    const tabsHtml = n.kind === 'agent'
      ? (isMine
        ? `<div class="tm-drawer-tabs" role="tablist">
            <button type="button" role="tab" aria-selected="${drawerTab === 'chat'}" class="${drawerTab === 'chat' ? 'on' : ''}" data-dtab="chat">Chat</button>
            <button type="button" role="tab" aria-selected="${drawerTab === 'team'}" class="${drawerTab === 'team' ? 'on' : ''}" data-dtab="team">${mine.length ? `Agent msgs (${mine.length})` : 'Agent msgs'}</button>
          </div>`
        : `<div class="tm-drawer-tabs" role="tablist">
            <button type="button" role="tab" aria-selected="${drawerTab === 'team'}" class="${drawerTab === 'team' ? 'on' : ''}" data-dtab="team">Conversation${mine.length ? ` (${mine.length})` : ''}</button>
            <button type="button" role="tab" aria-selected="${drawerTab === 'chat'}" class="${drawerTab === 'chat' ? 'on' : ''}" data-dtab="chat">Live output</button>
          </div>`)
      : '<h4>Conversation</h4>';

    const replyState = n.kind === 'agent' && !isMine
      ? computeChatInputState({ run: r, isMine: false, isLocal: false, conn, updateNeeded: false, agents: agentsList })
      : null;

    const bodyHtml = showChatMode || (n.kind === 'agent' && !isMine && drawerTab === 'chat')
      ? `<div class="tm-chat-host"></div>`
      : `<div class="tm-thread">${mine.length ? mine.map((m) => `<div class="tm-msg" style="margin-left:${depth(m) * 14}px">
          <div class="meta">${who(m)} → ${dest(m)} <span class="dim">${hooks.time(m.at)}</span></div>
          <div class="txt">${escH(m.text)}</div>${(m.files || []).length ? `<div class="tm-files">${m.files.map((f) => `<a data-file="${escH(f)}">${escH(f)}</a>`).join('')}</div>` : ''}</div>`).join('')
          : '<p class="dim">No messages yet. Agents message each other when they need to coordinate, and you can message this agent below.</p>'}</div>
        ${replyState ? `<div class="tm-reply-wrap">
          ${replyState.reason ? `<div class="rc-notice">${escH(replyState.reason)}</div>` : ''}
          <form class="tm-reply"><input placeholder="${escH(replyState.placeholder)}" maxlength="4000" ${replyState.disabled ? 'disabled' : ''}><button class="primary" ${replyState.disabled ? 'disabled' : ''}>Send</button></form>
        </div>` : ''}`;

    drawer.innerHTML = `
      <header><div class="tm-head-info">${headTitle}</div><button class="icon" data-x title="Close">✕</button></header>
      ${n.kind === 'agent' ? `<p class="tm-prompt">${escH(r.prompt || '')}</p>
        <div class="tm-files">${(r.touched || []).map((f) => `<a data-file="${escH(f)}">${escH(f)}</a>`).join('') || '<span class="dim">No files yet</span>'}</div>
        <div class="tm-actions">${r.status === 'running' ? '<button data-run="watch">Watch live</button>' : ''}${isLocal ? '<button data-run="changes">Changes</button>' : ''}${hooks.openChatTab ? '<button data-open-tab="1">Open in Agents tab</button>' : ''}</div>` : ''}
      ${tabsHtml}
      ${bodyHtml}`;

    drawerRenderedKey = key;

    if (n.kind === 'agent' && (showChatMode || drawerTab === 'chat')) {
      drawerChatHost = drawer.querySelector('.tm-chat-host');
      drawerChat = createRunChatView(drawerChatHost, {
        compact: true,
        colorOf: hooks.colorOf,
        timeFn: hooks.time,
        onOpenParent: (pid) => { if (nodes.has('a:' + pid)) openDrawer('a:' + pid); },
        onSend: async ({ run, text, mode, attachments }) => {
          if (mode === 'followup' && hooks.followUp) return await hooks.followUp(run.id, text, attachments);
          await hooks.sendToAgent(run.id, text);
          return { ok: true };
        },
      });
      drawerChat.render({
        run: r,
        events,
        isMine,
        isLocal,
        localRun,
        conn,
        updateNeeded,
        agents: agentsList,
        parentRun,
      }, { scrollToBottom: true });
    } else {
      drawerChatHost = null;
      drawerChat = null;
      const th = drawer.querySelector('.tm-thread');
      if (th) th.scrollTop = th.scrollHeight;
      const inp = drawer.querySelector('.tm-reply input');
      if (inp && prevDraft) {
        inp.value = prevDraft;
        if (hadFocus && !inp.disabled) inp.focus();
      }
    }
  }

  const labelOfRun = (id) => { const r = data.runs.find((x) => x.id === id); return r ? `${r.user}/${agentShort(r.agent)}` : id; };
  drawer.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-x]')) return closeDrawer();
    const dtab = ev.target.closest('[data-dtab]');
    if (dtab) { drawerTab = dtab.dataset.dtab; drawerRenderedKey = ''; renderDrawer(); return; }
    const pRun = ev.target.closest('[data-parent-run]')?.dataset.parentRun;
    if (pRun && nodes.has('a:' + pRun)) { openDrawer('a:' + pRun); return; }
    if (ev.target.closest('[data-open-tab]')) { const n = nodes.get(drawerFor); if (n?.run) hooks.openChatTab?.(n.run.id); return; }
    const f = ev.target.closest('[data-file]')?.dataset.file; if (f) return hooks.openFile(f);
    const act = ev.target.closest('[data-run]')?.dataset.run; const n = nodes.get(drawerFor);
    if (act && n?.run) hooks.runAction(act, n.run.id);
  });
  drawer.addEventListener('submit', (ev) => {
    const form = ev.target.closest('.tm-reply');
    if (!form) return;
    ev.preventDefault();
    const inp = form.querySelector('input'); const n = nodes.get(drawerFor);
    if (!inp || inp.disabled) return;
    const text = inp.value.trim(); if (!text || !n?.run) return;
    hooks.sendToAgent(n.run.id, text); inp.value = '';
  });

  window.addEventListener('resize', () => visible && resize());
  new ResizeObserver(() => visible && resize()).observe(host);

  return {
    update(d) { data = { me: d.me || '', people: d.people || [], runs: d.runs || [], messages: d.messages || [] }; build(); },
    message(m) { // animate a newly arrived message
      if (!data.messages.some((x) => x.id === m.id)) data.messages = [...data.messages, m].slice(-200);
      build();
      const a = endpoint(m), now = performance.now();
      for (const b of endpoints(m)) if (nodes.has(a) && nodes.has(b)) { packets.push({ a, b, t0: now, color: hooks.colorOf(m.fromUser) }); bubbles.push({ node: b, t0: now, text: m.text, color: hooks.colorOf(m.fromUser) }); }
      if (drawerFor) renderDrawer();
    },
    refreshDrawer() { if (drawerFor) renderDrawer(); },
    openAgentDrawer(runId) { if (nodes.has('a:' + runId)) openDrawer('a:' + runId); },
    flash(files) { const t = performance.now(); for (const f of files || []) { flashes.set(f, t); flashes.set(f.split('/').pop(), t); } setTimeout(() => { for (const f of files || []) { flashes.delete(f); flashes.delete(f.split('/').pop()); } }, PUSH_TTL); },
    show() { if (visible) return; visible = true; resize(); if (!raf) raf = requestAnimationFrame(loop); },
    hide() { visible = false; tip.hidden = true; },
    get visible() { return visible; },
  };
}
