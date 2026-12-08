// ZENRES Development Hub renderer: editor, side views, terminal, live repo/deploy sync and team panel.
import * as monaco from 'monaco-editor';
import * as Y from 'yjs';
import { MonacoBinding } from 'y-monaco';
import '@fontsource/michroma/index.css';
import {
  PALETTE, DEPLOY_STAGES, DEPLOY_STAGE_LABELS, SHIP_CONSEQUENCE,
  esc, parseTime, ago, agoVerbose, formatElapsed, shortSha,
  agentDisplayName, agentShortName, resolveRepoAgent, resolveParentRun, computeRepoStripState,
  checkCanPull, extractConflictFiles,
  normalizeDeploy, deployKey, upsertDeploy, normalizeDeployList,
  deployActor, deployLinks, groupTeammates,
} from './live-helpers.mjs';
import { agentLogoHtml } from './agent-icons.js';
import { createRunChatView } from './run-chat.js';
import { createTeamMap } from './team-map.js';

self.MonacoEnvironment = {
  getWorkerUrl(_id, label) {
    if (label === 'json') return './json.worker.js';
    if (['css', 'scss', 'less'].includes(label)) return './css.worker.js';
    if (['html', 'handlebars', 'razor'].includes(label)) return './html.worker.js';
    if (['typescript', 'javascript'].includes(label)) return './ts.worker.js';
    return './editor.worker.js';
  },
};

const api = window.tide;
const call = (ch, arg) => api.call(ch, arg);
const $ = (id) => document.getElementById(id);
const b64 = {
  enc: (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); },
  dec: (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)),
};

// Each person has a usual colour (from their name); among the people online, no two share one.
const hashIdx = (name) => { let h = 0x811c9dc5; for (const c of String(name)) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h % PALETTE.length; };
let colorMap = new Map();
function recolor(names) { // returns true when someone's colour changed
  const before = JSON.stringify([...colorMap]);
  colorMap = new Map(); const used = new Set();
  for (const n of [...new Set(names.filter(Boolean))].sort()) {
    let i = hashIdx(n);
    while (used.has(i) && used.size < PALETTE.length) i = (i + 1) % PALETTE.length;
    used.add(i); colorMap.set(n, PALETTE[i]);
  }
  return JSON.stringify([...colorMap]) !== before;
}
const colorOf = (name) => colorMap.get(name) || PALETTE[hashIdx(name)];
const time = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

function onOptional(event, cb) {
  try { return api.on(event, cb); } catch { return () => {}; }
}

async function callRepo(method, arg) {
  try {
    return await call(`repo.${method}`, arg);
  } catch (e) {
    if (/no handler registered|unknown/i.test(e?.message || '')) {
      return await call(`repo:${method}`, arg);
    }
    throw e;
  }
}

// ---------------------------------------------------------------- state
const S = {
  cfg: null, info: null, conn: 'offline', hub: null, me: null,
  users: [], sessions: [], sid: localStorage.getItem('sid'), runs: [], localRuns: [], notes: [], approvals: [],
  events: {}, projectEvents: [], agents: [], tabs: [], active: null,
  expanded: new Set(JSON.parse(localStorage.getItem('expanded') || '[]')),
  watching: new Set(), view: 'files', teamTab: 'session',
  repo: null, repoHistory: new Map(), repoLocal: null, gitStatus: null, repoUnsupported: false,
  autoPulledAt: 0, autoPulledSha: '', pullingNow: false,
  deploys: [], deployNotified: new Set(), seenKeys: new Set(),
  conflictFiles: new Map(), pulledSeen: new Set(),
  messages: [],
  selectedAgentId: localStorage.getItem('agentId') || '',
  chatRunId: null,
  followupUpdateNeeded: false,
};

// ---------------------------------------------------------------- toasts, OS notifications, modals
function toast(text, kind = '', ms = 4500, { agent = '', user = '' } = {}) {
  const t = el(`<div class="toast ${kind}"></div>`);
  if (agent) {
    const iconHtml = agentLogoHtml(agent, {
      label: agentDisplayName(agent, S.agents),
      user,
      userColor: user ? colorOf(user) : '',
      size: 16,
      ringBg: '#17171b',
    });
    t.innerHTML = `<div class="toast-inner">${iconHtml}<span class="toast-msg"></span></div>`;
    t.querySelector('.toast-msg').textContent = text;
  } else {
    t.textContent = text;
  }
  $('toasts').append(t); setTimeout(() => t.remove(), ms);
}
const fail = (e) => toast(e.message || String(e), 'bad', 7000);

function findRun(runId) {
  if (!runId) return null;
  const h = S.runs.find((x) => x.id === runId);
  const l = S.localRuns.find((x) => x.id === runId);
  if (!h && !l) return null;
  const merged = { ...(h || {}), ...(l || {}) };
  merged.user = h?.user || l?.user || S.me?.name || '';
  merged.touched = [...new Set([...(h?.touched || []), ...(l?.touched || []), ...(runTouches.get(runId) || [])])];
  return merged;
}

function getRunEvents(runId) {
  const r = findRun(runId);
  const sid = r?.sid || r?.session_id || S.sid;
  const list = sid && Array.isArray(S.events[sid]) ? S.events[sid] : [];
  if (list.some((ev) => ev.runId === runId)) return list;
  // Fallback across all cached sessions if run moved or sid differs.
  for (const evs of Object.values(S.events)) {
    if (Array.isArray(evs) && evs.some((ev) => ev.runId === runId)) return evs;
  }
  return list;
}

function inferAgentFromDetail(detail, runId) {
  const r = findRun(runId);
  if (r?.agent) return r.agent;
  const s = String(detail || '');
  const branchMatch = s.match(/\bteamide\/[^/\s]+\/([a-z0-9._-]+)-[a-f0-9]+\b/i);
  if (branchMatch) return branchMatch[1];
  for (const a of S.agents || []) {
    if (a.label && s.toLowerCase().includes(a.label.toLowerCase())) return a.id;
  }
  if (/\bClaude Code\b/i.test(s)) return 'claude';
  if (/\bCodex\b/i.test(s)) return 'codex';
  if (/\bAntigravity\b/i.test(s)) return 'agy';
  return '';
}

function renderHelperChip(run, ringBg = '#17171b') {
  const parent = resolveParentRun(run, S.runs, S.localRuns, S.agents);
  if (!parent) return '';
  const icon = parent.agent
    ? agentLogoHtml(parent.agent, { label: parent.label, size: 12, ringBg })
    : '';
  return `<button type="button" class="helper-chip" data-chat-run="${esc(parent.id)}" title="Helper spawned by ${esc(parent.user)}'s ${esc(parent.label)}">${icon}helper of ${esc(parent.shortLabel || parent.label)}</button>`;
}

function notifyOS(title, body, url = '') {
  try {
    if (typeof Notification === 'undefined' || localStorage.getItem('notify') === '0') return;
    const show = () => {
      const n = new Notification(title, { body });
      n.onclick = () => { if (url) try { window.open(url, '_blank'); } catch {} else selectTeamTab('deploys'); };
    };
    if (Notification.permission === 'granted') show();
    else if (Notification.permission === 'default' && Notification.requestPermission) {
      Notification.requestPermission().then((p) => { if (p === 'granted') show(); }).catch(() => {});
    }
  } catch {}
}

function modal(html, onMount) {
  const m = $('modal'); m.innerHTML = `<div class="box">${html}</div>`; m.hidden = false;
  const close = () => { m.hidden = true; m.innerHTML = ''; };
  m.onclick = (e) => { if (e.target === m) close(); };
  onMount?.(m.firstElementChild, close);
  return close;
}
function ask(title, value = '', { multiline = false, placeholder = '' } = {}) {
  return new Promise((resolve) => {
    const close = modal(`<h3>${esc(title)}</h3>${multiline ? `<textarea rows="6" id="askIn" placeholder="${esc(placeholder)}"></textarea>` : `<input id="askIn" placeholder="${esc(placeholder)}">`}
      <div class="row"><button class="primary" id="askOk">OK</button><button id="askNo">Cancel</button></div>`, (box) => {
      const i = box.querySelector('#askIn'); i.value = value; i.focus(); i.select?.();
      const done = (v) => { close(); resolve(v); };
      box.querySelector('#askOk').onclick = () => done(i.value);
      box.querySelector('#askNo').onclick = () => done(null);
      i.onkeydown = (e) => { if (e.key === 'Enter' && (!multiline || e.ctrlKey)) done(i.value); if (e.key === 'Escape') done(null); };
    });
  });
}

// ---------------------------------------------------------------- screens: sign in, open folder
const bootStep = (text, pct) => window.__bootStep?.(text, pct);
function applyAppearance(cfg) {
  document.body.classList.toggle('solid', cfg?.surface === 'solid');
  document.body.classList.toggle('glass', cfg?.surface !== 'solid');
  document.body.classList.toggle('calm', !!cfg?.reduceMotion);
  localStorage.setItem('reduceMotion', cfg?.reduceMotion ? '1' : '0');
}
async function boot() {
  bootStep('Loading editor', 45);
  renderRepoStrip();
  renderLiveNow();
  renderDeploys();
  S.cfg = await call('config:get');
  applyAppearance(S.cfg);
  bootStep('Finding your agents', 70);
  S.agents = await call('agents:list');
  renderAgentPicker();
  S.appInfo = await call('app:info').catch(() => null);
  S.update = await call('update:state').catch(() => null);
  renderUpdateBadge();
  bootStep('Almost there', 92);
  if (!S.cfg.signedIn) showSignIn();
  else {
    showWelcome();
    // Reopen the last project straight away; the welcome screen stays behind it for switching.
    const last = S.cfg.recent?.[0];
    if (last && localStorage.getItem('autoOpenLast') !== '0') {
      bootStep('Opening ' + last.split('/').pop(), 96);
      await call('ws:open', last).then(opened).catch(() => {});
    }
  }
  window.__bootDone?.();
}
function showSignIn(err = '') {
  const s = $('screen'); s.hidden = false;
  s.innerHTML = `<div class="box">
    <span class="brand big" aria-label="ZENRES Development Hub"><svg class="mark" viewBox="-2 -2 104 104" aria-hidden="true"><g stroke-width="5" stroke-linejoin="round"><polygon points="2.5,2.5 76,2.5 2.5,76" fill="#F5F5F6" stroke="#F5F5F6"/><polygon points="97.5,24 97.5,97.5 24,97.5" fill="#8A8F98" stroke="#8A8F98"/></g><rect x="41" y="41" width="18" height="18" rx="2" transform="rotate(45 50 50)" fill="#9BBDF1"/></svg><span class="word">ZENRES</span><span class="tag">Dev Hub</span></span><p class="dim">Connect to your team's hub.</p>
    <input id="siHub" placeholder="Hub address, e.g. hub.yourteam.com" value="${esc(S.cfg?.hubUrl || '')}">
    <div class="seg"><button id="siModeInv" class="active">Join with invite</button><button id="siModeTok">I have a token</button></div>
    <div id="siInv" class="pad" style="padding:0"><input id="siName" placeholder="Your name (letters, digits, - _ .)"><input id="siCode" placeholder="Invite code"></div>
    <div id="siTok" hidden><input id="siToken" placeholder="Token from your admin (tide_…)" style="width:100%"></div>
    <button class="primary" id="siGo">Connect</button>
    <div class="stale">${esc(err)}</div>
    <p class="dim small">Your AI tools (Claude Code, Codex, Antigravity) stay signed in on this laptop with your own plan. The hub never sees those logins.</p></div>`;
  let mode = 'inv';
  $('siModeInv').onclick = () => { mode = 'inv'; $('siInv').hidden = false; $('siTok').hidden = true; $('siModeInv').classList.add('active'); $('siModeTok').classList.remove('active'); };
  $('siModeTok').onclick = () => { mode = 'tok'; $('siInv').hidden = true; $('siTok').hidden = false; $('siModeTok').classList.add('active'); $('siModeInv').classList.remove('active'); };
  $('siGo').onclick = async () => {
    try {
      S.cfg = mode === 'inv'
        ? await call('auth:join', { hubUrl: $('siHub').value, code: $('siCode').value, name: $('siName').value })
        : await call('auth:token', { hubUrl: $('siHub').value, token: $('siToken').value });
      S.info ? (s.hidden = true) : showWelcome();
    } catch (e) { showSignIn(e.message); }
  };
}
function showWelcome() {
  const s = $('screen'); s.hidden = false;
  s.innerHTML = `<div class="box"><span class="brand big" aria-label="ZENRES Development Hub"><svg class="mark" viewBox="-2 -2 104 104" aria-hidden="true"><g stroke-width="5" stroke-linejoin="round"><polygon points="2.5,2.5 76,2.5 2.5,76" fill="#F5F5F6" stroke="#F5F5F6"/><polygon points="97.5,24 97.5,97.5 24,97.5" fill="#8A8F98" stroke="#8A8F98"/></g><rect x="41" y="41" width="18" height="18" rx="2" transform="rotate(45 50 50)" fill="#9BBDF1"/></svg><span class="word">ZENRES</span><span class="tag">Dev Hub</span></span><p class="dim">Signed in to ${esc(S.cfg.hubUrl)}${S.cfg.name ? ` as ${esc(S.cfg.name)}` : ''}.</p>
    <button class="primary" id="wOpen">Open project folder…</button>
    ${S.cfg.recent.length ? '<p class="dim small">Recent</p>' + S.cfg.recent.map((r, i) => `<button class="recent" data-i="${i}">${esc(r)}</button>`).join('') : ''}
    <p class="dim small">Open your local clone of the repository (for example ZENRES). Teammates who open the same repository join the same project.</p></div>`;
  $('wOpen').onclick = () => call('ws:pick').then((info) => info && opened(info)).catch(fail);
  s.querySelectorAll('.recent').forEach((b) => b.onclick = () => call('ws:open', S.cfg.recent[+b.dataset.i]).then(opened).catch(fail));
}
async function opened(info) {
  S.info = info; $('screen').hidden = true;
  S.repoLocal = null; S.gitStatus = null; S.repoUnsupported = false;
  S.autoPulledAt = 0; S.autoPulledSha = '';
  $('tbProject').textContent = info.project;
  document.title = `${info.name} — ZENRES Development Hub`;
  if (!info.repo) toast('This folder is not a git repository. Editing works, but agents need git.', 'warn', 8000);
  renderRepoStrip();
  await renderTree();
  refreshGit();
  refreshRepoStatus();
  $('sbLeft').textContent = info.root;
}
api.on('ws:opened', opened);

// ---------------------------------------------------------------- hub connection and messages
api.on('hub:status', (s) => {
  S.conn = s;
  const c = $('tbConn'); c.textContent = s; c.className = 'conn ' + (s === 'connected' ? 'on' : /unauth|error/.test(s) ? 'bad' : '');
  if (s === 'unauthorized') showSignIn('The hub rejected your token. Ask an admin for a new invite or token.');
  renderRepoStrip();
  renderLiveNow();
  refreshActiveChats();
});
api.on('hub:msg', onHub);
const announcedRecovered = new Set();
api.on('runs:changed', (runs) => {
  const fresh = runs.filter((r) => r.recovered && !announcedRecovered.has(r.id));
  fresh.forEach((r) => announcedRecovered.add(r.id));
  const shippable = fresh.filter((r) => r.changed?.length && ['done', 'stopped', 'conflict'].includes(r.status));
  if (shippable.length) {
    toast(`Recovered ${shippable.length === 1 ? 'an agent run' : `${shippable.length} agent runs`} from before the restart. It's ready to review and ship in the Agents tab.`, 'ok', 12000);
    setPanel('team', true); selectTeamTab('runs');
  }
});
api.on('runs:changed', (runs) => { S.localRuns = runs; renderRuns(); renderLiveNow(); renderRepoStrip(); refreshMap(); teamMap.refreshDrawer(); });
api.on('run:file', onRunFile);
onOptional('repo.local', onRepoLocal);
onOptional('repo:local', onRepoLocal);
onOptional('repo.pulled', onRepoPulled);
onOptional('repo:pulled', onRepoPulled);
onOptional('repo.canPull', answerCanPull);
onOptional('repo:canPull', answerCanPull);
if (typeof api.handle === 'function') api.handle('repo.canPull', (arg) => checkCanPull(S.tabs, arg?.files));
onOptional('repo.updated', (m) => onRepoUpdated(m, { live: true }));
onOptional('deploy.status', (m) => onDeployStatus(m, { live: true }));

function onHub(m) {
  switch (m.type) {
    case 'state':
      S.me = m.you; S.users = m.users || []; S.sessions = m.sessions || []; S.runs = m.runs || [];
      S.notes = m.notes || []; S.approvals = m.approvals || [];
      S.projectEvents = []; S.seenKeys = new Set();
      recolor([...S.users.map((u) => u.name), ...S.runs.map((r) => r.user), ...(m.repo?.by ? [m.repo.by] : [])]);
      if (!S.sessions.some((s) => s.id === S.sid)) S.sid = S.sessions[0]?.id;
      if (m.repo !== undefined) onRepoUpdated(m.repo, { live: false });
      else { S.repo = null; renderRepoStrip(); }
      S.messages = Array.isArray(m.messages) ? m.messages.map((x) => ({ ...x, at: parseTime(x.at) ?? x.at })).sort((a, b) => a.at - b.at).slice(-200) : [];
      if (Array.isArray(m.deploys)) seedDeploysFromState(m.deploys);
      else { S.deploys = []; renderDeploys(); }
      renderUsers(); renderLiveNow(); renderSessions(); renderRuns(); renderApprovals(); renderNotes(); openSession(S.sid); refreshMap();
      for (const t of S.tabs) if (t.kind === 'file') coeditStart(t); // (re)join live editing after (re)connect
      sendPresence();
      break;
    case 'presence': {
      S.users = m.users || [];
      const changed = recolor([...S.users.map((u) => u.name), ...S.runs.map((r) => r.user), ...(S.repo?.by ? [S.repo.by] : [])]);
      renderUsers(); renderLiveNow(); renderTreePresence(); refreshMap();
      if (changed) { renderRuns(); if (S.sid) renderFeed(); }
      break;
    }
    case 'sessions': S.sessions = m.sessions; renderSessions(); break;
    case 'session.created': S.sid = m.sid; renderSessions(); openSession(m.sid); break;
    case 'session.history':
      S.events[m.sid] = m.events;
      for (const ev of m.events || []) {
        if (ev.type === 'run.status' && ev.status === 'conflict' && ev.runId && Array.isArray(ev.files)) {
          S.conflictFiles.set(ev.runId, ev.files);
        }
      }
      if (m.sid === S.sid) renderFeed();
      renderRuns(); renderLiveNow(); teamMap.refreshDrawer();
      break;
    case 'event':
      (S.events[m.sid] ||= []).push(m.ev);
      if (m.ev?.type === 'run.status' && m.ev.status === 'conflict' && m.ev.runId) {
        if (Array.isArray(m.ev.files)) S.conflictFiles.set(m.ev.runId, m.ev.files);
        if (m.ev.user === S.me?.name) toast(m.ev.summary || 'Merge conflict; resolve or retry', 'bad', 9000, { agent: m.ev.agent, user: m.ev.user });
        renderRuns(); renderLiveNow();
      }
      if (m.ev?.runId && ['run.output', 'run.status', 'run.followup'].includes(m.ev.type)) {
        refreshActiveChats(m.ev.runId);
      }
      if (m.sid === S.sid) appendEvent(m.ev, true);
      break;
    case 'runs':
      S.runs = m.runs || [];
      for (const r of S.runs) if (r.status === 'conflict' && Array.isArray(r.files)) S.conflictFiles.set(r.id, r.files);
      renderRuns(); renderLiveNow(); renderRepoStrip(); refreshMap(); teamMap.refreshDrawer();
      break;
    case 'approvals': S.approvals = m.approvals || []; renderApprovals(); renderLiveNow(); renderFeed(); break;
    case 'notes': S.notes = m.notes || []; renderNotes(); break;
    case 'approval.result': toast(`Your ${m.kind} request was ${m.status} by ${m.by}`, m.status === 'approved' ? 'ok' : 'warn'); break;
    case 'handoff': toast(`${m.from} handed off to you: ${m.title}`, 'ok', 9000); break;
    case 'collision':
      for (const h of m.hits) toast(m.reason === 'agent' ? `${m.by}'s agent is editing ${h.file}, which ${h.by === S.me?.name + ' (editing)' ? 'you have open' : h.by + ' touches'}` : `Heads up: ${h.by} is touching ${h.file}`, 'warn', 9000, { agent: findRun(m.runId)?.agent, user: m.by });
      break;
    case 'repo.updated': onRepoUpdated(m, { live: true }); teamMap.flash(m.files); break;
    case 'agent.message': onAgentMessage(m); break;
    case 'repo.local': onRepoLocal(m); break;
    case 'repo.pulled': onRepoPulled(m); break;
    case 'repo.canPull': answerCanPull(m); break;
    case 'deploy.status': onDeployStatus(m, { live: true }); break;
    case 'run.stop': break; // handled by the engine
    case 'run.file': onRunFile(m); touchRun(m.runId, m.path); break;
    case 'cursor': onRemoteCursor(m); break;
    case 'y.state': coeditState(m); break;
    case 'y.update': coeditUpdate(m); break;
    case 'error': if (!m.reqId) toast(m.message, 'bad'); break;
  }
}

function renderUsers() {
  $('tbUsers').innerHTML = S.users.map((u) => `<span class="avatar" style="background:${colorOf(u.name)}" title="${esc(u.name)} on ${esc(u.machine)}${u.file ? ' · ' + esc(u.file) : ''}">${esc(u.name)}${u.file ? ' · ' + esc(u.file.split('/').pop()) : ''}</span>`).join('');
}

// ---------------------------------------------------------------- live repo strip
async function refreshRepoStatus() {
  if (!S.info?.repo) return;
  try {
    const st = await callRepo('status');
    if (st) onRepoLocal(st);
  } catch (e) {
    if (/no handler registered|unknown/i.test(e?.message || '')) {
      S.repoUnsupported = true;
      renderRepoStrip();
    }
  }
}

function onRepoLocal(m) {
  if (!m || typeof m !== 'object') return;
  S.repoLocal = m;
  S.repoUnsupported = false;
  if (m.autoPulled && (m.sha || '__pulled__') !== S.autoPulledSha) {
    S.autoPulledAt = Date.now();
    S.autoPulledSha = m.sha || '__pulled__';
    toast(`Auto-pulled ${m.branch || 'dev'}${m.sha ? ' @ ' + shortSha(m.sha) : ''}`, 'ok', 4000);
    refreshGit();
    renderTree();
  }
  renderRepoStrip();
}

async function answerCanPull(msg) {
  const res = checkCanPull(S.tabs, msg?.files);
  const payload = { ...(msg?.reqId != null && { reqId: msg.reqId }), ...(msg?.id != null && { id: msg.id }), ...res };
  for (const ch of ['repo.canPull', 'repo:canPull', 'repo.canPull:reply', 'repo:canPull:reply', 'repo.canPullReply']) {
    try { await call(ch, payload); return; } catch (e) {
      if (!/no handler registered|unknown/i.test(e?.message || '')) return;
    }
  }
}

async function reloadTabFromDisk(t, nextContent, { resetYjs = false } = {}) {
  const next = nextContent ?? await call('fs:read', t.path);
  t.reloading = true;
  clearTimeout(saveTimers.get(t.id));
  try {
    t.saved = next;
    t.dirty = false;
    t.pulledConflict = false;
    if (resetYjs && t.yd?.bound && t.yd.doc) {
      const ytext = t.yd.doc.getText('t');
      if (ytext.toString() !== next) {
        t.yd.doc.transact(() => {
          if (ytext.length) ytext.delete(0, ytext.length);
          if (next) ytext.insert(0, next);
        }, 'local-reload');
      }
      t.yd.differs = false;
    } else if (t.model.getValue() !== next) {
      t.model.setValue(next);
    }
    t.saved = t.model.getValue();
    t.dirty = false;
  } finally {
    t.reloading = false;
  }
  renderBanner();
  renderTabs();
}

async function onRepoPulled(m) {
  if (!m || typeof m !== 'object') return;
  const files = Array.isArray(m.files) ? m.files.map(String) : null;
  const key = `${m.from || ''}:${m.to || ''}:${(files || []).join(',')}`;
  if (S.pulledSeen.has(key)) return;
  S.pulledSeen.add(key);
  setTimeout(() => S.pulledSeen.delete(key), 2000);

  const fileSet = files ? new Set(files) : null;
  for (const t of S.tabs) {
    if (t.kind !== 'file') continue;
    if (fileSet && !fileSet.has(t.path)) continue;
    let next = null;
    try { next = await call('fs:read', t.path); } catch { next = null; }
    if (next == null) {
      t.pulledConflict = true;
      renderBanner();
      continue;
    }
    if (t.yd) {
      const soleEditor = !S.users.some((u) => u.file === t.path && u.id !== S.me?.id);
      if (soleEditor && !t.dirty) {
        await reloadTabFromDisk(t, next, { resetYjs: !!t.yd.bound });
      } else if (t.model.getValue() !== next) {
        t.pulledConflict = true;
        renderBanner();
        if (t.id !== S.active) toast(`dev changed ${t.path}; open tab to reload`, 'warn', 6000);
      }
    } else if (!t.dirty) {
      await reloadTabFromDisk(t, next, { resetYjs: false });
    } else if (t.model.getValue() !== next) {
      t.pulledConflict = true;
      renderBanner();
    }
  }
  refreshGit();
  renderTree();
}

function onRepoUpdated(m, { live }) {
  if (!m) {
    S.repo = null;
    renderRepoStrip();
    return;
  }
  const at = parseTime(m.at);
  const key = `repo:${m.sha || ''}:${at ?? ''}`;
  if (live && S.seenKeys.has(key)) return;
  if (key !== 'repo::') S.seenKeys.add(key);

  const enriched = { ...m, agent: resolveRepoAgent(m, S.runs, S.localRuns) || m.agent || '' };
  S.repo = enriched;
  if (enriched.sha) S.repoHistory.set(enriched.sha, enriched);
  if (enriched.by) recolor([...S.users.map((u) => u.name), ...S.runs.map((r) => r.user), enriched.by]);

  const tlTime = at ?? (live ? Date.now() : null);
  if (tlTime != null) {
    const ev = { _key: key, id: key, t: tlTime, type: 'repo.updated', user: enriched.by || '', repo: enriched };
    if (!S.projectEvents.some((x) => x._key === key)) {
      S.projectEvents.push(ev);
      if (live && S.sid) appendEvent(ev, true);
    }
  }

  renderRepoStrip();
  renderDeploys();
  renderLiveNow();
}

function renderRepoStrip() {
  const vm = computeRepoStripState({
    conn: S.conn,
    info: S.info,
    repo: S.repo,
    repoLocal: S.repoLocal,
    gitStatus: S.gitStatus,
    repoUnsupported: S.repoUnsupported,
    autoPulledAt: S.autoPulledAt,
    openEditsCount: checkCanPull(S.tabs, S.repoLocal?.files).files.length,
    runs: S.runs,
    localRuns: S.localRuns,
    now: Date.now(),
  });

  $('repoPulse').className = `repo-pulse${vm.livePulse ? ' live' : ''}`;
  const repoAgent = S.repo ? resolveRepoAgent(S.repo, S.runs, S.localRuns) : '';
  const repoIconHtml = repoAgent ? agentLogoHtml(repoAgent, {
    label: agentDisplayName(repoAgent, S.agents),
    user: S.repo?.by || '',
    userColor: S.repo?.by ? colorOf(S.repo.by) : '',
    size: 13,
    ringBg: '#101116',
  }) : '';
  const metaText = vm.sharedMeta ? (vm.sharedSummary ? `${vm.sharedMeta}:` : vm.sharedMeta) : '';
  const metaHtml = metaText ? `<span class="dim">·</span>${repoIconHtml}<span class="repo-meta">${esc(metaText)}</span>` : '';
  const summaryHtml = vm.sharedSummary ? `<span class="repo-summary" title="${esc(vm.sharedSummary)}">“${esc(vm.sharedSummary)}”</span>` : '';
  $('repoSharedText').innerHTML = `<span class="repo-head">${esc(vm.sharedHead)}</span>${metaHtml}${summaryHtml}`;
  $('repoShared').title = S.repo
    ? `${vm.sharedHead}${vm.sharedMeta ? ' · ' + vm.sharedMeta : ''}${vm.sharedSummary ? '\n' + vm.sharedSummary : ''}\nClick for details`
    : 'Shared repository status';

  const branchNote = $('repoLocalBranch');
  if (vm.localBranchNote) {
    branchNote.hidden = false;
    branchNote.textContent = vm.localBranchNote;
    branchNote.title = `Your local checkout is on ${vm.localBranchNote.replace(/^on /, '')}`;
  } else {
    branchNote.hidden = true;
  }

  const chip = $('repoLocalChip');
  chip.textContent = vm.chip.label;
  chip.className = `repo-chip ${vm.chip.tone}`;
  chip.title = S.repoLocal?.message || vm.pullReason || vm.chip.label;

  const reason = $('repoPullReason');
  if (vm.pullDisabled && vm.pullReason && !vm.pullHidden) {
    reason.hidden = false;
    reason.textContent = vm.pullReason;
    reason.title = vm.pullReason;
  } else {
    reason.hidden = true;
  }

  const btn = $('repoPullBtn');
  const target = S.repoLocal?.sharedBranch || S.repo?.branch || S.info?.sharedBranch || 'dev';
  const wrong = typeof S.repoLocal?.branch === 'string' && S.repoLocal.branch !== target;
  btn.dataset.switchTo = wrong ? target : '';
  btn.hidden = vm.pullHidden && !wrong;
  btn.disabled = S.pullingNow || (vm.pullDisabled && !wrong);
  btn.textContent = S.pullingNow ? (wrong ? 'Switching…' : 'Pulling…') : wrong ? `Switch to ${target}` : 'Pull now';
  btn.title = wrong ? `Check out ${target}, the shared branch, so you get everyone's work automatically` : vm.pullDisabled ? (vm.pullReason || 'Pull disabled') : 'Fetch and fast-forward local branch';
  if (wrong) reason.hidden = true;
}

$('repoPullBtn').onclick = async () => {
  if (S.pullingNow) return;
  const switchTo = $('repoPullBtn').dataset.switchTo;
  if (switchTo) {
    S.pullingNow = true; renderRepoStrip();
    try {
      await call('git:checkout', { branch: switchTo, create: false }); // a fresh clone gets it from origin/<branch>
      toast(`Switched to ${switchTo}. You'll now get everyone's work automatically.`, 'ok', 6000);
    } catch (e) { fail(e); }
    finally { S.pullingNow = false; refreshGit(); renderTree(); refreshRepoStatus(); }
    return;
  }
  S.pullingNow = true;
  renderRepoStrip();
  try {
    const res = await callRepo('pullNow');
    if (res && typeof res === 'object' && ('branch' in res || 'sha' in res || 'behind' in res || 'dirty' in res)) {
      onRepoLocal(res);
      if (!res.autoPulled) toast(res.message || 'Repository is up to date', 'ok');
    } else {
      toast(res?.message || 'Pulled latest changes', 'ok');
    }
    refreshGit();
    renderTree();
  } catch (e) {
    fail(e);
  } finally {
    S.pullingNow = false;
    renderRepoStrip();
  }
};

$('repoShared').onclick = () => {
  const r = S.repo;
  if (!r && !S.repoLocal) return toast('No shared repository update received yet', '');
  const agent = r ? resolveRepoAgent(r, S.runs, S.localRuns) : '';
  const files = Array.isArray(r?.files) ? r.files : [];
  const atMs = parseTime(r?.at);
  modal(`<h3>Repository status</h3>
    ${r ? `<div class="card" style="margin:0">
      <h4><span class="repo-head">${esc(r.branch || 'dev')} @ ${esc(shortSha(r.sha) || '—')}</span>
      ${atMs != null ? `<span class="dim small" style="margin-left:auto">${esc(agoVerbose(atMs))} · ${esc(time(atMs))}</span>` : ''}</h4>
      ${r.by ? `<div class="small agent-inline">Pushed by ${agent ? agentLogoHtml(agent, { label: agentDisplayName(agent, S.agents), user: r.by, userColor: colorOf(r.by), size: 14, ringBg: '#17171b' }) : `<span class="dot" style="background:${colorOf(r.by)}"></span>`}<b>${esc(r.by)}</b>${agent ? ` <span class="dim">(${esc(agentDisplayName(agent, S.agents))})</span>` : ''}</div>` : ''}
      ${r.sha ? `<div class="dim small" style="font-family:var(--mono);margin-top:3px">${esc(r.sha)}</div>` : ''}
      ${r.summary ? `<div style="margin-top:6px;white-space:pre-wrap">${esc(r.summary)}</div>` : ''}
      ${files.length ? `<div class="dim small" style="margin-top:8px">Files (${files.length}):</div>
        <div class="mate-files" style="margin-top:4px">${files.map((f) => `<button class="mate-chip" data-open-file="${esc(f)}">${esc(f)}</button>`).join('')}</div>` : ''}
    </div>` : '<div class="dim small">No shared pushes recorded yet.</div>'}
    ${S.repoLocal ? `<div class="card" style="margin:0">
      <h4>Local checkout <span class="badge">${esc(S.repoLocal.branch || '?')}</span></h4>
      <div class="dim small" style="font-family:var(--mono)">HEAD ${esc(shortSha(S.repoLocal.sha) || '—')}${S.repoLocal.upstreamSha ? ` · upstream ${esc(shortSha(S.repoLocal.upstreamSha))}` : ''}</div>
      <div class="small" style="margin-top:4px">ahead ${Number(S.repoLocal.ahead || 0)} · behind ${Number(S.repoLocal.behind || 0)} · ${S.repoLocal.dirty ? 'local changes present' : 'clean worktree'}</div>
      ${S.repoLocal.message ? `<div class="dim small" style="margin-top:4px">${esc(S.repoLocal.message)}</div>` : ''}
    </div>` : ''}`, (box, close) => {
    box.onclick = (e) => {
      const f = e.target.closest('[data-open-file]')?.dataset.openFile;
      if (f) { close(); openFile(f); }
    };
  });
};

// ---------------------------------------------------------------- deploys
function seedDeploysFromState(rawList) {
  S.deploys = normalizeDeployList(rawList);
  for (const d of S.deploys) {
    const k = deployKey(d);
    if (d.status === 'failed') S.deployNotified.add(`${k}:failed:${d.stage}`);
    if ((d.stage === 'deploy' || d.stage === 'promote') && d.status === 'passed') S.deployNotified.add(`${k}:success`);
  }
  const latestWithTime = S.deploys.filter((d) => d.at != null).slice(0, 10);
  for (const d of [...latestWithTime].reverse()) {
    const tlKey = `deploy:${deployKey(d)}:${d.stage}:${d.status}`;
    if (!S.projectEvents.some((x) => x._key === tlKey)) {
      S.projectEvents.push({ _key: tlKey, id: tlKey, t: d.at, type: 'deploy.status', deploy: d });
    }
  }
  renderDeploys();
}

function onDeployStatus(raw, { live }) {
  const d = normalizeDeploy(raw, live ? Date.now() : null);
  if (!d) return;
  const k = deployKey(d);
  const eventKey = `deploy:${k}:${d.stage}:${d.status}:${d.at ?? ''}`;
  if (live && S.seenKeys.has(eventKey)) return;
  S.seenKeys.add(eventKey);

  S.deploys = upsertDeploy(S.deploys, d, { fallbackNow: live ? Date.now() : null });

  const tlKey = `deploy:${k}:${d.stage}:${d.status}`;
  if (!S.projectEvents.some((x) => x._key === tlKey)) {
    const ev = { _key: tlKey, id: tlKey, t: d.at ?? Date.now(), type: 'deploy.status', deploy: d };
    S.projectEvents.push(ev);
    if (live && S.sid) appendEvent(ev, true);
  }

  if (live) {
    const sha7 = shortSha(d.sha) || 'unknown';
    if (d.status === 'failed') {
      const nk = `${k}:failed:${d.stage}`;
      if (!S.deployNotified.has(nk)) {
        S.deployNotified.add(nk);
        const msg = `Deploy failed at ${d.stage} (${d.branch} @ ${sha7})${d.message ? ': ' + d.message : ''}`;
        toast(msg, 'bad', 9000);
        notifyOS('ZENRES Deploy Failed', msg, d.runUrl);
      }
    } else if ((d.stage === 'deploy' || d.stage === 'promote') && d.status === 'passed') {
      const nk = `${k}:success`;
      if (!S.deployNotified.has(nk)) {
        S.deployNotified.add(nk);
        const msg = `Production deploy live (${d.branch} @ ${sha7})`;
        toast(msg, 'ok', 7000);
        notifyOS('ZENRES Production Deploy Live', msg, d.urls?.public || d.urls?.app || d.runUrl);
      }
    }
  }

  renderDeploys();
}

function deployStepsHtml(d) {
  const activeIdx = Math.max(0, DEPLOY_STAGES.indexOf(d.stage));
  const parts = [];
  DEPLOY_STAGES.forEach((st, i) => {
    let cls = 'pending';
    let icon = '○';
    if (i < activeIdx) { cls = 'passed'; icon = '✓'; }
    else if (i === activeIdx) {
      cls = d.status;
      icon = d.status === 'passed' ? '✓' : d.status === 'failed' ? '✕' : '<span class="dep-dot"></span>';
    }
    parts.push(`<div class="dep-step ${cls}">${icon}<span>${DEPLOY_STAGE_LABELS[st]}</span></div>`);
    if (i < DEPLOY_STAGES.length - 1) {
      const connCls = i < activeIdx ? 'lit' : (i === activeIdx && d.status === 'failed' ? 'failed' : '');
      parts.push(`<span class="dep-conn ${connCls}" aria-hidden="true"></span>`);
    }
  });
  return parts.join('');
}

function renderDeploys() {
  const cnt = $('cntDeploys');
  const running = S.deploys.filter((d) => d.status === 'running').length;
  const latest = S.deploys[0] || null;
  if (running) {
    cnt.textContent = running;
    cnt.className = '';
  } else if (latest?.status === 'failed') {
    cnt.textContent = '!';
    cnt.className = 'bad';
  } else {
    cnt.textContent = '';
    cnt.className = '';
  }

  const mini = $('deployMini');
  if (latest) {
    mini.hidden = false;
    const sha7 = shortSha(latest.sha) || '—';
    const statusText = latest.status === 'failed'
      ? `failed at ${latest.stage}`
      : latest.stage === 'promote' && latest.status === 'passed'
        ? 'live in production'
        : `${latest.stage} ${latest.status}`;
    const activeIdx = Math.max(0, DEPLOY_STAGES.indexOf(latest.stage));
    const pips = DEPLOY_STAGES.map((st, i) => {
      const sym = i < activeIdx ? '✓' : i > activeIdx ? '○' : latest.status === 'passed' ? '✓' : latest.status === 'failed' ? '✕' : '●';
      return `<span title="${DEPLOY_STAGE_LABELS[st]}">${sym} ${DEPLOY_STAGE_LABELS[st]}</span>`;
    }).join('<span class="dim">→</span>');
    mini.className = `deploy-mini is-${latest.status}`;
    mini.innerHTML = `<span>▲</span><b>${esc(latest.branch)} @ ${esc(sha7)}</b><span>${esc(statusText)}</span><span class="deploy-mini-steps">${pips}</span>`;
  } else {
    mini.hidden = true;
  }

  $('deploysSummary').textContent = S.deploys.length
    ? `${running ? `${running} running · ` : ''}${S.deploys.length} recent`
    : 'No deploys yet';

  $('deployFeed').innerHTML = S.deploys.map((d) => {
    const sha7 = shortSha(d.sha) || '—';
    const actor = deployActor(d, S.repo, S.repoHistory);
    const links = deployLinks(d);
    const when = d.at != null ? agoVerbose(d.at) : '';
    const statusLabel = d.stage === 'promote' && d.status === 'passed'
      ? 'Production live'
      : `${DEPLOY_STAGE_LABELS[d.stage] || d.stage} ${d.status}`;
    return `<div class="deploy-card is-${esc(d.status)}">
      <div class="deploy-top">
        <span class="deploy-badge">${esc(statusLabel)}</span>
        <span class="deploy-sha">${esc(d.branch)} @ ${esc(sha7)}</span>
        ${when ? `<span class="deploy-time" data-ago="${d.at}" title="${esc(new Date(d.at).toLocaleString())}">${esc(when)}</span>` : ''}
      </div>
      <div class="deploy-meta">
        <span class="agent-inline">${actor.by ? `triggered by ${actor.agent ? agentLogoHtml(actor.agent, { label: agentDisplayName(actor.agent, S.agents), user: actor.by, userColor: colorOf(actor.by), size: 15, ringBg: '#151519' }) : `<span class="dot" style="background:${colorOf(actor.by)}"></span>`}<b style="color:var(--text)">${esc(actor.by)}</b>${actor.agent ? ` <span class="dim">(${esc(agentDisplayName(actor.agent, S.agents))})</span>` : ''}` : `push to ${esc(d.branch)}`}</span>
        ${d.project ? `<span class="dim">· ${esc(d.project)}</span>` : ''}
      </div>
      <div class="deploy-steps">${deployStepsHtml(d)}</div>
      ${d.message ? `<div class="deploy-msg">${esc(d.message)}</div>` : ''}
      ${links.length ? `<div class="deploy-links">${links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`).join('')}</div>` : ''}
    </div>`;
  }).join('') || '<div class="pad dim">No deploys yet. Approved merges pushed to dev will show checks, production deploy, and branch promotion live here.</div>';
}

$('deployMini').onclick = () => selectTeamTab('deploys');

// ---------------------------------------------------------------- Live now panel
function renderLiveNow() {
  const teammates = groupTeammates(S.users, S.runs, S.localRuns, S.me?.name);
  const onlineCount = teammates.filter((m) => m.online).length;
  const activeAgents = teammates.reduce((n, m) => n + m.activeRuns.length, 0);

  $('livePulse').className = `live-dot${S.conn === 'connected' && (onlineCount > 0 || activeAgents > 0) ? ' active' : ''}`;
  if (S.conn !== 'connected' && !teammates.length) {
    $('liveSummary').textContent = 'offline';
  } else {
    const parts = [`${onlineCount} online`];
    if (activeAgents) parts.push(`${activeAgents} agent${activeAgents === 1 ? '' : 's'} running`);
    $('liveSummary').textContent = parts.join(' · ');
  }

  $('liveNow').innerHTML = teammates.map((m) => {
    const col = colorOf(m.name);
    const machineText = m.machines.length ? `<span class="mate-tag">${esc(m.machines.join(', '))}</span>` : '';
    const fileHtml = m.openFiles.length
      ? m.openFiles.map((f) => `<button class="mate-file" data-open-file="${esc(f.file)}" ${f.line ? `data-line="${f.line}"` : ''} title="Open ${esc(f.file)}">📄 ${esc(f.file)}${f.line ? `<span class="dim">:${f.line}</span>` : ''}</button>`).join('')
      : '<span class="mate-file-idle">No file open</span>';

    const agentsHtml = m.activeRuns.map((r) => {
      const label = agentDisplayName(r.agent, S.agents);
      const promptShort = String(r.prompt || '').split('\n')[0].trim().slice(0, 140);
      const touched = r.touched || [];
      const shownFiles = touched.slice(0, 6);
      const watching = S.watching.has(r.id);
      const elapsed = r.started ? formatElapsed(r.started) : '';
      const acts = [];
      if (r.status === 'running') {
        acts.push(`<button class="${watching ? 'watching' : ''}" data-run="watch" data-id="${esc(r.id)}">${watching ? '● Watching live' : 'Watch live'}</button>`);
      }
      if (['pending', 'running'].includes(r.status)) {
        acts.push(`<button data-run="stop" data-id="${esc(r.id)}">Stop</button>`);
      }
      if (r.status === 'awaiting-merge') {
        acts.push(`<button data-goto-tab="approvals">Awaiting approval →</button>`);
      }
      if (r.status === 'conflict' && r.isMine) {
        acts.push(`<button data-run="changes" data-id="${esc(r.id)}">Review changes</button>`);
        acts.push(`<button class="primary" data-run="merge" data-id="${esc(r.id)}">Retry ship…</button>`);
        acts.push(`<button class="danger" data-run="discard" data-id="${esc(r.id)}">Discard</button>`);
      }
      const conflicts = r.status === 'conflict' ? extractConflictFiles(r, S.conflictFiles) : [];
      const turns = Number(r.turns || 0);
      acts.push(`<button data-chat-run="${esc(r.id)}">Chat</button>`);

      return `<div class="mate-agent">
        <div class="mate-agent-top">
          ${agentLogoHtml(r.agent, { label, user: m.name, userColor: col, size: 17, ringBg: '#101116' })}
          <span class="mate-agent-name">${esc(label)}</span>
          <span class="badge ${esc(r.status)}">${esc(r.status)}</span>
          ${turns > 1 ? `<span class="turns-pill">${turns}t</span>` : ''}
          ${r.parent ? renderHelperChip(r, '#101116') : ''}
          ${elapsed ? `<span class="mate-elapsed" data-elapsed="${r.started}">${esc(elapsed)}</span>` : ''}
        </div>
        ${promptShort ? `<div class="mate-prompt" title="${esc(r.prompt)}">${esc(promptShort)}</div>` : ''}
        ${conflicts.length ? `<div class="conflict-files">Conflicts: ${conflicts.map(esc).join(', ')}</div>` : ''}
        ${shownFiles.length
          ? `<div class="mate-files">${shownFiles.map((f) => { const segs = f.split('/'); const lbl = segs.length > 2 ? segs.slice(-2).join('/') : f; return `<button class="mate-chip" data-open-file="${esc(f)}" data-run-id="${esc(r.id)}" title="${esc(f)}">${esc(lbl)}</button>`; }).join('')}${touched.length > 6 ? `<span class="mate-chip dim" title="${esc(touched.join('\n'))}">+${touched.length - 6}</span>` : ''}</div>`
          : `<div class="dim small">${r.status === 'pending' ? 'Waiting to start…' : 'No files touched yet'}</div>`}
        ${acts.length ? `<div class="mate-acts">${acts.join('')}</div>` : ''}
      </div>`;
    }).join('');

    return `<div class="mate-card" style="border-left-color:${col}">
      <div class="mate-head">
        <span class="dot" style="background:${col}"></span>
        <span class="mate-name">${esc(m.name)}</span>
        ${m.isMe ? '<span class="mate-tag">you</span>' : ''}
        ${machineText}
        <span class="mate-presence ${m.online ? 'on' : ''}">${m.online ? '● online' : 'away'}</span>
      </div>
      ${fileHtml}
      ${agentsHtml}
    </div>`;
  }).join('') || `<div class="dim small">${S.conn === 'connected' ? 'No teammates connected yet.' : 'Connect to the hub to see teammates and running agents live.'}</div>`;
}

$('liveToggle').onclick = () => {
  const sec = $('liveNowSection');
  const collapsed = sec.classList.toggle('collapsed');
  $('liveToggle').textContent = collapsed ? '▸' : '▾';
};

$('liveNow').onclick = async (e) => {
  const chatBtn = e.target.closest('[data-chat-run]');
  if (chatBtn) return openRunChat(chatBtn.dataset.chatRun);
  const gotoBtn = e.target.closest('[data-goto-tab]');
  if (gotoBtn) return selectTeamTab(gotoBtn.dataset.gotoTab);
  const fileBtn = e.target.closest('[data-open-file]');
  if (fileBtn) {
    const p = fileBtn.dataset.openFile;
    const rid = fileBtn.dataset.runId;
    if (rid && tabById(`w:${rid}:${p}`)) return activate(`w:${rid}:${p}`);
    return openFile(p, fileBtn.dataset.line ? +fileBtn.dataset.line : undefined);
  }
  const runBtn = e.target.closest('[data-run]');
  if (runBtn) return handleRunAction(runBtn);
};

// ---------------------------------------------------------------- explorer
async function renderTree() {
  const host = $('tree'); const frag = document.createDocumentFragment();
  const walk = async (rel, depth) => {
    let items; try { items = await call('fs:list', rel); } catch { return; }
    for (const it of items) {
      const row = el(`<div class="trow" data-path="${esc(it.path)}" style="padding-left:${8 + depth * 12}px"><span class="tw">${it.dir ? (S.expanded.has(it.path) ? '▾' : '▸') : ''}</span><span class="nm">${esc(it.name)}</span><span class="who"></span></div>`);
      row.dataset.dir = it.dir ? '1' : '';
      if (S.active && tabById(S.active)?.path === it.path) row.classList.add('active');
      frag.append(row);
      if (it.dir && S.expanded.has(it.path)) await walk(it.path, depth + 1);
    }
  };
  await walk('', 0);
  host.replaceChildren(frag);
  renderTreePresence();
}
function renderTreePresence() {
  for (const row of $('tree').children) {
    const p = row.dataset.path;
    const who = S.users.filter((u) => u.file === p && u.id !== S.me?.id).map((u) => `<span class="dot" title="${esc(u.name)}" style="background:${colorOf(u.name)}"></span>`);
    const agents = S.runs.filter((r) => r.status === 'running' && (r.touched || []).includes(p)).map((r) => agentLogoHtml(r.agent, {
      label: agentDisplayName(r.agent, S.agents),
      user: r.user,
      userColor: colorOf(r.user),
      size: 13,
      ringBg: '#121215',
    }));
    row.querySelector('.who').innerHTML = who.join('') + agents.join('');
  }
}
$('tree').onclick = (e) => {
  const row = e.target.closest('.trow'); if (!row) return;
  const p = row.dataset.path;
  if (row.dataset.dir) { S.expanded.has(p) ? S.expanded.delete(p) : S.expanded.add(p); localStorage.setItem('expanded', JSON.stringify([...S.expanded])); renderTree(); }
  else openFile(p);
};
$('tree').oncontextmenu = async (e) => {
  const row = e.target.closest('.trow'); if (!row) return; e.preventDefault();
  const p = row.dataset.path;
  const close = modal(`<h3>${esc(p)}</h3><div class="row"><button id="cRen">Rename / move</button><button id="cDel" class="danger">Delete</button><button id="cNote">Pin a note to this file</button></div>`, (box) => {
    box.querySelector('#cRen').onclick = async () => { close(); const to = await ask('New path', p); if (to && to !== p) call('fs:rename', { from: p, to }).then(renderTree).catch(fail); };
    box.querySelector('#cDel').onclick = async () => { close(); if (confirm(`Delete ${p}? This cannot be undone from ZENRES Development Hub (use git to restore tracked files).`)) call('fs:remove', p).then(renderTree).catch(fail); };
    box.querySelector('#cNote').onclick = () => { close(); noteDialog({ files: [p] }); };
  });
};
const parentDir = () => { const t = tabById(S.active); return t?.path?.includes('/') ? t.path.slice(0, t.path.lastIndexOf('/')) : ''; };
$('newFile').onclick = async () => { const p = await ask('New file path', parentDir() ? parentDir() + '/' : ''); if (p) call('fs:create', { path: p }).then(() => { renderTree(); openFile(p); }).catch(fail); };
$('newDir').onclick = async () => { const p = await ask('New folder path', parentDir() ? parentDir() + '/' : ''); if (p) call('fs:create', { path: p, dir: true }).then(renderTree).catch(fail); };
$('refreshTree').onclick = renderTree;
let treeTimer;
api.on('fs:changed', (rel) => {
  clearTimeout(treeTimer); treeTimer = setTimeout(() => { renderTree(); if (S.view === 'git') refreshGit(); }, 400);
  const t = S.tabs.find((x) => x.kind === 'file' && x.path === rel);
  if (t && !t.yd && !t.dirty) call('fs:read', rel).then((txt) => { if (txt !== t.model.getValue()) { t.model.setValue(txt); t.saved = txt; } }).catch(() => {});
});

// ---------------------------------------------------------------- activity bar / views
function showView(view) {
  S.view = view;
  setPanel('sidebar', true);
  document.querySelectorAll('#activity button[data-view]').forEach((x) => x.classList.toggle('active', x.dataset.view === view));
  for (const v of ['files', 'search', 'git']) $(`view-${v}`).hidden = v !== S.view;
  if (S.view === 'git') refreshGit();
  if (S.view === 'search') $('searchQ').focus();
}
document.querySelectorAll('#activity button[data-view]').forEach((b) => b.onclick = () => {
  // Clicking the open view again folds the sidebar away, like most editors.
  if (S.view === b.dataset.view && !document.body.classList.contains('no-sidebar')) return setPanel('sidebar', false);
  showView(b.dataset.view);
});
// Sidebar and team panel can be hidden for more editor room; the choice is remembered.
function setPanel(which, show) {
  document.body.classList.toggle(`no-${which}`, !show);
  localStorage.setItem(`panel.${which}`, show ? '1' : '0');
}
const togglePanel = (which) => setPanel(which, document.body.classList.contains(`no-${which}`));
if (localStorage.getItem('panel.sidebar') === '0') document.body.classList.add('no-sidebar');
if (localStorage.getItem('panel.team') === '0') document.body.classList.add('no-team');
$('actSidebar').onclick = () => togglePanel('sidebar');
$('actMap').onclick = () => activate(null);
$('actSettings').onclick = () => openSettings();

// ---------------------------------------------------------------- search
$('searchQ').onkeydown = async (e) => {
  if (e.key !== 'Enter') return;
  try {
    const res = await call('fs:search', { q: $('searchQ').value, opts: { caseSensitive: $('searchCase').checked, regex: $('searchRe').checked } });
    const by = {}; for (const r of res) (by[r.path] ||= []).push(r);
    $('searchResults').innerHTML = Object.entries(by).map(([p, rs]) => `<div class="sfile">${esc(p)} <span class="dim">${rs.length}</span></div>` +
      rs.map((r) => `<div class="sres" data-p="${esc(p)}" data-l="${r.line}"><span class="dim">${r.line}</span> ${esc(r.text.trim())}</div>`).join('')).join('') || '<div class="pad dim">No results</div>';
  } catch (err) { fail(err); }
};
$('searchResults').onclick = (e) => { const r = e.target.closest('.sres'); if (r) openFile(r.dataset.p, +r.dataset.l); };

// ---------------------------------------------------------------- git
async function refreshGit() {
  if (!S.info) return;
  try {
    const st = await call('git:status');
    S.gitStatus = st;
    renderRepoStrip();
    if (!st.repo) { $('gitFiles').innerHTML = '<div class="pad dim">Not a git repository</div>'; $('tbBranch').textContent = ''; return; }
    $('tbBranch').textContent = `⑂ ${st.branch}${st.ahead ? ` ↑${st.ahead}` : ''}${st.behind ? ` ↓${st.behind}` : ''}`;
    const branches = await call('git:branches');
    $('gitBranch').innerHTML = branches.map((b) => `<option ${b === st.branch ? 'selected' : ''}>${esc(b)}</option>`).join('') + '<option value="__new">＋ New branch…</option>';
    const staged = st.files.filter((f) => f.index !== ' ' && f.index !== '?');
    const unstaged = st.files.filter((f) => f.work !== ' ' || f.index === '?');
    const row = (f, isStaged) => { const code = isStaged ? f.index : (f.index === '?' ? '?' : f.work);
      return `<div class="gitrow" data-p="${esc(f.path)}"><span class="nm" data-act="diff">${esc(f.path)}</span>
        ${isStaged ? '<button class="icon" data-act="unstage" title="Unstage">−</button>' : `<button class="icon" data-act="discard" title="Discard changes">↺</button><button class="icon" data-act="stage" title="Stage">＋</button>`}
        <span class="st st-${esc(code)}">${esc(code)}</span></div>`; };
    $('gitFiles').innerHTML = `<header>Staged (${staged.length})</header>${staged.map((f) => row(f, true)).join('')}<header>Changes (${unstaged.length})</header>${unstaged.map((f) => row(f, false)).join('')}`;
    $('gitLog').innerHTML = (await call('git:log')).map((c) => `<div class="logrow" title="${esc(c.hash)} ${esc(c.author)}"><span class="dim">${esc(c.hash)}</span> ${esc(c.subject)} <span class="dim">· ${esc(c.author)}, ${esc(c.when)}</span></div>`).join('');
  } catch (e) { fail(e); }
}
$('gitFiles').onclick = async (e) => {
  const act = e.target.dataset.act; const p = e.target.closest('.gitrow')?.dataset.p; if (!act || !p) return;
  try {
    if (act === 'diff') return openDiff({ title: `${p} (working tree)`, path: p, original: await call('git:show', { ref: 'HEAD', path: p }), modified: await call('fs:read', p).catch(() => '') });
    if (act === 'stage') await call('git:stage', [p]);
    if (act === 'unstage') await call('git:unstage', [p]);
    if (act === 'discard' && confirm(`Discard your changes to ${p}?`)) { await call('git:discard', [p]); refreshRepoStatus(); }
    refreshGit();
  } catch (err) { fail(err); }
};
$('commitBtn').onclick = () => { const m = $('commitMsg').value.trim(); if (!m) return toast('Write a commit message', 'warn'); call('git:commit', m).then(() => { $('commitMsg').value = ''; refreshGit(); refreshRepoStatus(); toast('Committed', 'ok'); }).catch(fail); };
$('gitBranch').onchange = async (e) => {
  let b = e.target.value, create = false;
  if (b === '__new') { b = await ask('New branch name'); create = true; if (!b) return refreshGit(); }
  call('git:checkout', { branch: b, create }).then(() => { refreshGit(); renderTree(); refreshRepoStatus(); }).catch((err) => { fail(err); refreshGit(); });
};
$('gitPull').onclick = () => call('git:pull').then(() => { toast('Pulled', 'ok'); refreshGit(); refreshRepoStatus(); }).catch(fail);
$('gitPush').onclick = () => call('git:push').then(() => { toast('Pushed', 'ok'); refreshGit(); refreshRepoStatus(); }).catch(fail);
$('gitRefresh').onclick = () => { refreshGit(); refreshRepoStatus(); };

// ---------------------------------------------------------------- editor + tabs
monaco.editor.defineTheme('tide', { base: 'vs-dark', inherit: true,
  rules: [
    { token: 'comment', foreground: '6b7189', fontStyle: 'italic' }, { token: 'keyword', foreground: 'b4a2ff' },
    { token: 'string', foreground: '8fe3c9' }, { token: 'number', foreground: 'f0a58a' }, { token: 'type', foreground: '9bbdf1' },
    { token: 'identifier', foreground: 'dfe3ee' }, { token: 'delimiter', foreground: '9aa0b4' }, { token: 'tag', foreground: '9bbdf1' },
    { token: 'attribute.name', foreground: 'b4a2ff' }, { token: 'attribute.value', foreground: '8fe3c9' },
  ],
  colors: {
    'editor.background': '#00000000', 'editorGutter.background': '#00000000', 'minimap.background': '#0a0c1440',
    'editor.lineHighlightBackground': '#ffffff08', 'editor.lineHighlightBorder': '#00000000',
    'editor.selectionBackground': '#9bbdf140', 'editor.inactiveSelectionBackground': '#9bbdf11f',
    'editorLineNumber.foreground': '#4a4f62', 'editorLineNumber.activeForeground': '#c5c9d6',
    'editorCursor.foreground': '#b4a2ff', 'editorIndentGuide.background1': '#ffffff0d', 'editorIndentGuide.activeBackground1': '#ffffff26',
    'editorWidget.background': '#141722f2', 'editorWidget.border': '#ffffff1f', 'editorSuggestWidget.background': '#141722f2',
    'editorSuggestWidget.selectedBackground': '#9bbdf126', 'editorHoverWidget.background': '#141722f2', 'editorHoverWidget.border': '#ffffff1f',
    'scrollbarSlider.background': '#ffffff14', 'scrollbarSlider.hoverBackground': '#ffffff26', 'scrollbarSlider.activeBackground': '#ffffff33',
    'diffEditor.insertedTextBackground': '#4ade9a26', 'diffEditor.removedTextBackground': '#f0606a26',
    'diffEditor.insertedLineBackground': '#4ade9a14', 'diffEditor.removedLineBackground': '#f0606a14',
  } });
const editor = monaco.editor.create($('editorHost'), { theme: 'tide', automaticLayout: true, fontSize: 13, minimap: { enabled: true, renderCharacters: false }, model: null, fontFamily: 'JetBrains Mono, ui-monospace, monospace', fontLigatures: true, smoothScrolling: true, tabSize: 2,
  cursorBlinking: 'smooth', cursorSmoothCaretAnimation: 'on', bracketPairColorization: { enabled: true }, guides: { bracketPairs: 'active' }, padding: { top: 10 }, roundedSelection: true, renderLineHighlight: 'all', stickyScroll: { enabled: true } });
const diffEditor = monaco.editor.createDiffEditor($('diffHost'), { theme: 'tide', automaticLayout: true, readOnly: true, renderSideBySide: true, originalEditable: false });
const tabById = (id) => S.tabs.find((t) => t.id === id);

async function openFile(path, line) {
  let t = S.tabs.find((x) => x.kind === 'file' && x.path === path);
  if (!t) {
    let text; try { text = await call('fs:read', path); } catch (e) { return fail(e); }
    const model = monaco.editor.createModel(text, undefined, monaco.Uri.file('/' + path));
    t = { id: 'f:' + path, kind: 'file', path, title: path.split('/').pop(), model, saved: text, dirty: false, viewState: null, decos: new Map() };
    model.onDidChangeContent(() => { if (t.reloading) return; const d = model.getValue() !== t.saved; if (d !== t.dirty) { t.dirty = d; renderTabs(); } if (S.cfg?.autosave) scheduleSave(t); });
    S.tabs.push(t);
    coeditStart(t);
  }
  activate(t.id);
  if (line) { editor.revealLineInCenter(line); editor.setPosition({ lineNumber: line, column: 1 }); editor.focus(); }
}
function openDiff({ title, path, original, modified, id, live, agent = '', user = '' }) {
  id ||= 'd:' + title;
  let t = tabById(id);
  if (!t) {
    const lang = monaco.Uri.file('/' + (path || title));
    t = { id, kind: 'diff', title, path, live, agent, user,
      original: monaco.editor.createModel(original, undefined, lang.with({ scheme: 'orig', query: id })),
      modified: monaco.editor.createModel(modified, undefined, lang.with({ scheme: 'mod', query: id })) };
    S.tabs.push(t);
  } else {
    if (agent) t.agent = agent;
    if (user) t.user = user;
    if (t.original.getValue() !== original) t.original.setValue(original);
    if (t.modified.getValue() !== modified) t.modified.setValue(modified);
  }
  activate(t.id);
  return t;
}
function activate(id) {
  const prev = tabById(S.active);
  if (prev?.kind === 'file') prev.viewState = editor.saveViewState();
  S.active = id;
  const t = tabById(id);
  $('emptyEditor').hidden = true;
  const showMap = !t; $('teamMap').hidden = !showMap; showMap ? teamMap.show() : teamMap.hide();
  $('editorHost').hidden = t?.kind !== 'file';
  $('diffHost').hidden = t?.kind !== 'diff';
  if (t?.kind === 'file') { editor.setModel(t.model); if (t.viewState) editor.restoreViewState(t.viewState); editor.focus(); }
  if (t?.kind === 'diff') diffEditor.setModel({ original: t.original, modified: t.modified });
  renderBanner(); renderTabs(); sendPresence();
  for (const row of $('tree').children) row.classList.toggle('active', t?.path === row.dataset.path && t?.kind === 'file');
}
function renderTabs() {
  $('tabs').innerHTML = `<div class="tab maptab ${!tabById(S.active) ? 'active' : ''}" data-id="__map" title="Live map of your team (Ctrl+M)"><span class="mapdot"></span>Team Map</div>` + S.tabs.map((t) => {
    const prefix = t.kind === 'diff'
      ? (t.agent ? agentLogoHtml(t.agent, { label: agentDisplayName(t.agent, S.agents), user: t.user, userColor: t.user ? colorOf(t.user) : '', size: 13, ringBg: '#121215' }) : '<span class="dim">⇄</span>')
      : '';
    return `<div class="tab ${t.id === S.active ? 'active' : ''}" data-id="${esc(t.id)}" title="${esc(t.path || t.title)}">
    ${prefix}${esc(t.title)}${t.yd?.bound ? ' <span class="live" title="Live: shared with teammates who have this file open">●</span>' : ''}
    ${t.dirty ? '<span class="dirty">●</span>' : ''}<span class="x" data-close="1">✕</span></div>`;
  }).join('');
}
$('tabs').onclick = (e) => { const tab = e.target.closest('.tab'); if (!tab) return; if (tab.dataset.id === '__map') return activate(null); e.target.dataset.close ? closeTab(tab.dataset.id) : activate(tab.dataset.id); };
$('tabs').onauxclick = (e) => { const tab = e.target.closest('.tab'); if (tab && e.button === 1) closeTab(tab.dataset.id); };
async function closeTab(id) {
  const t = tabById(id); if (!t) return;
  if (t.kind === 'file' && t.dirty && !S.cfg?.autosave && !confirm(`${t.path} has unsaved changes. Close anyway?`)) return;
  if (t.kind === 'file') { if (t.dirty && S.cfg?.autosave) await save(t); coeditStop(t); t.model.dispose(); }
  if (t.kind === 'diff') { if (S.active === id) diffEditor.setModel(null); t.original.dispose(); t.modified.dispose(); }
  const i = S.tabs.indexOf(t); S.tabs.splice(i, 1);
  if (S.active === id) { S.active = null; const n = S.tabs[i] || S.tabs[i - 1]; n ? activate(n.id) : activate(null); }
  renderTabs();
}
async function save(t) {
  if (t.kind !== 'file') return;
  const v = t.model.getValue();
  try {
    await call('fs:write', { path: t.path, content: v });
    t.saved = v; t.dirty = false; renderTabs();
    if (S.repoLocal?.blocked === 'open-edits') { renderRepoStrip(); refreshRepoStatus(); }
  } catch (e) { fail(e); }
}
const saveTimers = new Map();
function scheduleSave(t) { clearTimeout(saveTimers.get(t.id)); saveTimers.set(t.id, setTimeout(() => t.dirty && S.tabs.includes(t) && save(t), 900)); }
function renderBanner() {
  const t = tabById(S.active); const b = $('banner');
  b.className = '';
  if (t?.kind === 'file' && t.pulledConflict) {
    b.hidden = false;
    b.className = 'pulled';
    b.innerHTML = `<span>dev changed this file; reload</span><span class="bn-acts"><button class="primary" id="bnReload">Reload</button><button id="bnKeepShared">Keep current</button></span>`;
    $('bnReload').onclick = async () => { try { await reloadTabFromDisk(t, null, { resetYjs: !!t.yd?.bound }); } catch (e) { fail(e); } };
    $('bnKeepShared').onclick = () => { t.pulledConflict = false; renderBanner(); };
  } else if (t?.kind === 'file' && t.yd?.differs) {
    b.hidden = false;
    b.innerHTML = `<span>This file is open live with teammates and the shared copy differs from your disk (their unsaved edits, or you are on different branches). You are seeing the shared copy.</span><button id="bnSolo">Work alone on my disk copy</button>`;
    $('bnSolo').onclick = async () => { coeditStop(t); t.solo = true; t.model.setValue(await call('fs:read', t.path)); t.saved = t.model.getValue(); t.dirty = false; renderBanner(); renderTabs(); };
  } else if (t?.kind === 'diff' && t.live) { b.hidden = false; b.innerHTML = `<span>Watching ${esc(t.live)} live. Left: before the run. Right: what the agent has written so far.</span>`; }
  else b.hidden = true;
}

// ---- live co-editing over the hub (Yjs)
function coeditStart(t) {
  if (S.conn !== 'connected' || t.solo) return;
  coeditStop(t);
  t.yd = { pending: true };
  call('hub:send', { type: 'y.sub', path: t.path });
}
function coeditStop(t) {
  if (!t.yd) return;
  t.yd.binding?.destroy(); t.yd.doc?.destroy();
  if (S.conn === 'connected') call('hub:send', { type: 'y.unsub', path: t.path });
  t.yd = null; renderTabs();
}
const roomPath = (room) => room.slice(room.indexOf(':') + 1);
async function coeditState(m) {
  const t = S.tabs.find((x) => x.kind === 'file' && x.path === roomPath(m.room));
  if (!t?.yd?.pending) return;
  const doc = new Y.Doc(); const ytext = doc.getText('t');
  if (m.update) Y.applyUpdate(doc, b64.dec(m.update), 'remote');
  const local = t.model.getValue();
  if (m.seed && ytext.length === 0) ytext.insert(0, local);
  doc.on('update', (u, origin) => { if (origin !== 'remote') call('hub:send', { type: 'y.update', path: t.path, update: b64.enc(u) }); });
  if (m.seed) call('hub:send', { type: 'y.update', path: t.path, update: b64.enc(Y.encodeStateAsUpdate(doc)) });
  const differs = !m.seed && ytext.toString() !== t.saved;
  const binding = new MonacoBinding(ytext, t.model, new Set([editor]), null);
  t.yd = { doc, binding, bound: true, differs };
  renderTabs(); renderBanner();
}
function coeditUpdate(m) {
  const t = S.tabs.find((x) => x.kind === 'file' && x.path === roomPath(m.room));
  if (t?.yd?.doc) Y.applyUpdate(t.yd.doc, b64.dec(m.update), 'remote');
}

// ---- presence + remote cursors
let presTimer;
function sendPresence() {
  clearTimeout(presTimer);
  presTimer = setTimeout(() => {
    const t = tabById(S.active);
    call('hub:send', { type: 'presence', file: t?.kind === 'file' ? t.path : null, line: t?.kind === 'file' ? editor.getPosition()?.lineNumber : null }).catch(() => {});
  }, 150);
}
let curTimer;
editor.onDidChangeCursorSelection((e) => {
  clearTimeout(curTimer);
  curTimer = setTimeout(() => {
    const t = tabById(S.active); if (t?.kind !== 'file' || S.conn !== 'connected') return;
    const s = e.selection;
    call('hub:send', { type: 'cursor', file: t.path, sel: [s.selectionStartLineNumber, s.selectionStartColumn, s.positionLineNumber, s.positionColumn] }).catch(() => {});
  }, 60);
});
const cursorStyles = new Set();
function onRemoteCursor(m) {
  const t = S.tabs.find((x) => x.kind === 'file' && x.path === m.file); if (!t) return;
  const cls = 'rc-' + m.from.replace(/[^a-z0-9]/gi, '') + colorOf(m.name).slice(1);
  if (!cursorStyles.has(cls)) {
    cursorStyles.add(cls);
    const c = colorOf(m.name);
    document.head.append(el(`<style>.${cls}{border-left:2px solid ${c}}.${cls}::after{content:"${m.name.replace(/[^\w .-]/g, '')}";position:absolute;transform:translateY(-100%);background:${c};color:#0b0b10;font-size:10px;padding:0 4px;border-radius:3px;white-space:nowrap;pointer-events:none}.${cls}-sel{background:${c}33}</style>`));
  }
  const [sl, sc, el2, ec] = m.sel;
  const decos = [{ range: new monaco.Range(el2, ec, el2, ec), options: { beforeContentClassName: cls, stickiness: 1 } }];
  if (sl !== el2 || sc !== ec) decos.push({ range: new monaco.Range(sl, sc, el2, ec), options: { className: `${cls}-sel` } });
  if (!t.decos.has(m.from)) t.decos.set(m.from, t.model.deltaDecorations([], []));
  t.decos.set(m.from, t.model.deltaDecorations(t.decos.get(m.from), decos));
}

// ---- watching agents edit, live
function onRunFile(m) {
  const id = `w:${m.runId}:${m.path}`;
  const r = findRun(m.runId);
  const t = tabById(id);
  if (!S.watching.has(m.runId) && !t) return;
  if (t && S.active !== id) {
    if (t.original.getValue() !== m.base) t.original.setValue(m.base);
    if (t.modified.getValue() !== m.content) t.modified.setValue(m.content);
    return;
  }
  openDiff({
    id,
    title: m.path.split('/').pop(),
    path: m.path,
    original: m.base,
    modified: m.content,
    live: `${r?.user || ''}'s ${r?.agent ? agentDisplayName(r.agent, S.agents) : 'agent'} editing ${m.path}`,
    agent: r?.agent || '',
    user: r?.user || '',
  });
}

// ---------------------------------------------------------------- team map
const teamMap = createTeamMap($('teamMap'), {
  colorOf, time: (t) => time(t), elapsed: (t) => formatElapsed(t),
  isLocal: (id) => S.localRuns.some((r) => r.id === id),
  getLocalRun: (id) => S.localRuns.find((r) => r.id === id) || null,
  openFile: (p) => openFile(p),
  watchRun: async (runId) => { if (!S.watching.has(runId)) await handleRunAction({ dataset: { id: runId, run: 'watch' } }); },
  runAction: (act, runId) => handleRunAction({ dataset: { id: runId, run: act }, disabled: false }),
  sendToAgent: (runId, text) => call('hub:send', { type: 'agent.msg', to: runId, text }).catch(() => call('hub:send', { type: 'chat', sid: S.sid, text: `@${runId} ${text}` })),
  followUp: (runId, text) => sendFollowUp(runId, text),
  getRunEvents: (runId) => getRunEvents(runId),
  getAgents: () => S.agents,
  getConn: () => S.conn,
  isFollowupUpdateNeeded: () => S.followupUpdateNeeded,
  agentLabel: (id) => agentShortName(id, S.agents),
  onOpenDrawer: (run) => {
    const sid = run?.sid || run?.session_id || S.sid;
    if (sid && !S.events[sid]) call('hub:send', { type: 'session.history', sid }).catch(() => {});
  },
  openChatTab: (runId) => openRunChat(runId),
});
const runTouches = new Map(); // runId -> Set(files) from live run.file events
function touchRun(runId, path) {
  if (!runId || !path) return;
  if (!runTouches.has(runId)) runTouches.set(runId, new Set());
  const s = runTouches.get(runId); if (s.has(path)) return; s.add(path); refreshMap();
}
let mapQueued = false;
function refreshMap() {
  if (mapQueued) return; mapQueued = true;
  requestAnimationFrame(() => {
    mapQueued = false;
    const local = new Map(S.localRuns.map((r) => [r.id, r]));
    const ids = new Set();
    const runs = [...S.runs, ...S.localRuns.filter((r) => !S.runs.some((x) => x.id === r.id))].filter((r) => r && !ids.has(r.id) && ids.add(r.id)).map((r) => {
      const loc = local.get(r.id);
      return {
        ...r,
        ...(loc || {}),
        user: r.user || loc?.user || S.me?.name || '',
        started: parseTime(r.started ?? loc?.started) ?? r.started,
        ended: parseTime(loc?.ended ?? r.ended) ?? r.ended,
        touched: [...new Set([...(r.touched || []), ...(loc?.touched || []), ...(runTouches.get(r.id) || [])])],
      };
    });
    teamMap.update({ me: S.me?.name, people: S.users.map((u) => ({ name: u.name, machine: u.machine, file: u.file, online: true })), runs, messages: S.messages });
  });
}
// The map is the home view: show it whenever no file is open.
$('emptyEditor').hidden = true; $('teamMap').hidden = false; teamMap.show(); renderTabs();

function onAgentMessage(m) {
  const msg = { ...m, at: parseTime(m.at) ?? Date.now() };
  if (S.messages.some((x) => x.id === msg.id)) return;
  S.messages = [...S.messages, msg].slice(-200);
  teamMap.message(msg);
  if (msg.toUser === S.me?.name || String(msg.to || '').replace(/^@/, '').split('/')[0] === S.me?.name) {
    const label = msg.fromAgent && msg.fromAgent !== 'human' ? `'s ${agentDisplayName(msg.fromAgent, S.agents)}` : '';
    toast(`${msg.fromUser}${label}: ${msg.text.slice(0, 120)}`, 'ok', 8000, {
      agent: msg.fromAgent && msg.fromAgent !== 'human' ? msg.fromAgent : '',
      user: msg.fromUser,
    });
  }
}

// ---------------------------------------------------------------- keyboard
window.addEventListener('keydown', (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key === 's') { e.preventDefault(); const t = tabById(S.active); if (t) save(t).then(() => toast('Saved', 'ok', 1200)); }
  if (mod && !e.shiftKey && e.key === 'p') { e.preventDefault(); quickOpen(); }
  if (mod && (e.key === 'm' || e.key === 'M')) { e.preventDefault(); if (tabById(S.active)) { S.lastTab = S.active; activate(null); } else if (tabById(S.lastTab)) activate(S.lastTab); }
  if (mod && (e.key === '`' || e.key === 'j')) { e.preventDefault(); $('bottom').classList.toggle('min'); if (!$('bottom').classList.contains('min')) $('termCmd').focus(); }
  if (mod && e.shiftKey && (e.key === 'P' || e.key === 'p')) { e.preventDefault(); commandPalette(); return; }
  if (mod && e.key === ',') { e.preventDefault(); openSettings(); }
  if (mod && !e.shiftKey && !e.altKey && e.key === 'b') { e.preventDefault(); togglePanel('sidebar'); }
  if (mod && e.altKey && (e.key === 'b' || e.key === '∫')) { e.preventDefault(); togglePanel('team'); }
  if (mod && e.shiftKey && ['E', 'F', 'G'].includes(e.key.toUpperCase()) && e.key.length === 1) { e.preventDefault(); showView({ E: 'files', F: 'search', G: 'git' }[e.key.toUpperCase()]); }
  if (e.altKey && !mod && /^[1-5]$/.test(e.key)) { e.preventDefault(); setPanel('team', true); selectTeamTab(['session', 'deploys', 'runs', 'approvals', 'memory'][+e.key - 1]); }
  if (e.key === 'Escape' && !$('modal').hidden) { $('modal').hidden = true; $('modal').innerHTML = ''; }
  if (mod && e.key === 'w') { e.preventDefault(); if (S.active) closeTab(S.active); }
});
async function quickOpen() {
  const files = [];
  const walk = async (rel, d) => { if (d > 6 || files.length > 5000) return; for (const it of await call('fs:list', rel).catch(() => [])) { if (it.dir) await walk(it.path, d + 1); else files.push(it.path); } };
  await walk('', 0);
  let sel = 0;
  const close = modal('<input id="qoIn" placeholder="Go to file"><div id="qoList"></div>', (box) => {
    const i = box.querySelector('#qoIn'), list = box.querySelector('#qoList');
    const match = () => { const q = i.value.toLowerCase(); return files.filter((f) => { let k = 0; for (const ch of f.toLowerCase()) if (ch === q[k]) k++; return k === q.length; }).slice(0, 40); };
    const draw = () => { const m = match(); sel = Math.min(sel, m.length - 1); list.innerHTML = m.map((f, k) => `<div class="qo ${k === sel ? 'sel' : ''}" data-f="${esc(f)}">${esc(f)}</div>`).join(''); return m; };
    i.oninput = () => { sel = 0; draw(); };
    i.onkeydown = (e) => { const m = match(); if (e.key === 'ArrowDown') sel = Math.min(sel + 1, m.length - 1); if (e.key === 'ArrowUp') sel = Math.max(sel - 1, 0); if (e.key === 'Enter' && m[sel]) { close(); openFile(m[sel]); } if (e.key === 'Escape') close(); draw(); };
    list.onclick = (e) => { const f = e.target.closest('.qo')?.dataset.f; if (f) { close(); openFile(f); } };
    draw(); i.focus();
  });
}

// ---------------------------------------------------------------- terminal
const hist = []; let hi = 0;
$('termCmd').onkeydown = (e) => {
  if (e.key === 'Enter' && e.target.value.trim()) {
    const cmd = e.target.value; hist.push(cmd); hi = hist.length; e.target.value = '';
    termWrite(`$ ${cmd}\n`, 'cmd');
    call('term:run', cmd).catch((err) => termWrite(err.message + '\n', 'err'));
  }
  if (e.key === 'ArrowUp') { hi = Math.max(0, hi - 1); e.target.value = hist[hi] || ''; }
  if (e.key === 'ArrowDown') { hi = Math.min(hist.length, hi + 1); e.target.value = hist[hi] || ''; }
  if (e.key === 'c' && e.ctrlKey) call('term:kill');
};
function termWrite(text, cls = '') {
  const o = $('termOut'); const s = document.createElement('span'); if (cls) s.className = cls; s.textContent = text; o.append(s);
  while (o.childNodes.length > 3000) o.firstChild.remove();
  o.scrollTop = o.scrollHeight;
}
api.on('term:data', (d) => d.kind === 'exit' ? termWrite(`[exit ${d.code}]\n`, 'exit') : termWrite(d.text, d.kind === 'err' ? 'err' : ''));
$('termKill').onclick = () => call('term:kill');
$('termClear').onclick = () => { $('termOut').innerHTML = ''; };
$('termToggle').onclick = () => $('bottom').classList.toggle('min');

// ---------------------------------------------------------------- team panel
function selectTeamTab(tab) {
  S.teamTab = tab;
  document.querySelectorAll('#teamTabs button').forEach((x) => x.classList.toggle('active', x.dataset.tab === tab));
  for (const p of ['session', 'deploys', 'runs', 'approvals', 'memory']) $(`tab-${p}`).hidden = p !== S.teamTab;
}
document.querySelectorAll('#teamTabs button').forEach((b) => b.onclick = () => selectTeamTab(b.dataset.tab));

// ---- accessible custom agent picker (logo + name + installed state)
let pickerActiveId = '';
const pickerBtn = $('agentPickerBtn');
const pickerList = $('agentPickerList');

Object.defineProperty($('agentSel'), 'value', {
  get: () => S.selectedAgentId,
  set: (v) => setSelectedAgent(v),
});

function setSelectedAgent(id) {
  const found = (S.agents || []).find((a) => a.id === id);
  if (!found || !found.installed) return;
  S.selectedAgentId = found.id;
  localStorage.setItem('agentId', found.id);
  renderAgentPicker();
}

function setPickerActiveOption(id) {
  pickerActiveId = id || '';
  for (const li of pickerList.querySelectorAll('.agent-opt')) {
    li.classList.toggle('is-active', li.dataset.agent === pickerActiveId);
  }
  if (pickerActiveId) pickerList.setAttribute('aria-activedescendant', `agent-opt-${pickerActiveId}`);
  else pickerList.removeAttribute('aria-activedescendant');
}

function openAgentPicker(focusList = true) {
  if (!S.agents.length) return;
  renderAgentPicker();
  pickerList.hidden = false;
  pickerBtn.setAttribute('aria-expanded', 'true');
  const initial = (S.agents.find((a) => a.id === S.selectedAgentId && a.installed)
    || S.agents.find((a) => a.installed)
    || S.agents[0])?.id || '';
  setPickerActiveOption(initial);
  if (focusList) pickerList.focus();
}

function closeAgentPicker(returnFocus = false) {
  if (pickerList.hidden) return;
  pickerList.hidden = true;
  pickerBtn.setAttribute('aria-expanded', 'false');
  setPickerActiveOption('');
  if (returnFocus) pickerBtn.focus();
}

function renderAgentPicker() {
  const agents = S.agents || [];
  let selected = agents.find((a) => a.id === S.selectedAgentId && a.installed)
    || agents.find((a) => a.installed)
    || agents.find((a) => a.id === S.selectedAgentId)
    || agents[0]
    || null;
  if (selected && selected.id !== S.selectedAgentId) {
    S.selectedAgentId = selected.id;
  }

  if (selected) {
    pickerBtn.innerHTML = `${agentLogoHtml(selected.id, { label: selected.label, size: 16 })}
      <span class="agent-picker-label">${esc(selected.label)}</span>
      <span class="agent-picker-state ${selected.installed ? 'is-ok' : 'is-missing'}">${selected.installed ? 'installed' : 'not installed'}</span>
      <span class="agent-picker-caret" aria-hidden="true">▾</span>`;
    pickerBtn.title = `${selected.label} (${selected.command})${selected.installed ? ' — installed' : ' — not installed'}`;
  } else {
    pickerBtn.innerHTML = '<span class="agent-picker-label dim">No agents available</span><span class="agent-picker-caret" aria-hidden="true">▾</span>';
  }

  pickerList.innerHTML = agents.map((a) => {
    const isSel = selected?.id === a.id;
    const isAct = pickerActiveId === a.id;
    return `<li role="option" id="agent-opt-${esc(a.id)}" class="agent-opt${isSel ? ' is-selected' : ''}${isAct ? ' is-active' : ''}${a.installed ? '' : ' is-disabled'}" data-agent="${esc(a.id)}" aria-selected="${isSel ? 'true' : 'false'}" aria-disabled="${a.installed ? 'false' : 'true'}">
      ${agentLogoHtml(a.id, { label: a.label, size: 17 })}
      <span class="agent-opt-main">
        <span class="agent-opt-name">${esc(a.label)}</span>
        <span class="agent-opt-cmd dim small">${esc(a.command)}</span>
      </span>
      <span class="agent-opt-state ${a.installed ? 'is-ok' : 'is-missing'}">${a.installed ? 'installed' : 'not installed'}</span>
    </li>`;
  }).join('');
}

pickerBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  pickerList.hidden ? openAgentPicker(true) : closeAgentPicker(false);
});
pickerBtn.addEventListener('keydown', (e) => {
  if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
    e.preventDefault();
    openAgentPicker(true);
  }
});
pickerList.addEventListener('click', (e) => {
  const opt = e.target.closest('.agent-opt');
  if (!opt || opt.classList.contains('is-disabled')) return;
  setSelectedAgent(opt.dataset.agent);
  closeAgentPicker(true);
});
pickerList.addEventListener('keydown', (e) => {
  const enabled = (S.agents || []).filter((a) => a.installed);
  if (e.key === 'Escape') { e.preventDefault(); closeAgentPicker(true); return; }
  if (e.key === 'Tab') { closeAgentPicker(false); return; }
  if (!enabled.length) return;
  const idx = Math.max(0, enabled.findIndex((a) => a.id === pickerActiveId));
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    setPickerActiveOption(enabled[(idx + 1) % enabled.length].id);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    setPickerActiveOption(enabled[(idx - 1 + enabled.length) % enabled.length].id);
  } else if (e.key === 'Home') {
    e.preventDefault();
    setPickerActiveOption(enabled[0].id);
  } else if (e.key === 'End') {
    e.preventDefault();
    setPickerActiveOption(enabled[enabled.length - 1].id);
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    const hit = enabled.find((a) => a.id === pickerActiveId) || enabled[idx];
    if (hit) setSelectedAgent(hit.id);
    closeAgentPicker(true);
  }
});
document.addEventListener('pointerdown', (e) => {
  if (!pickerList.hidden && !$('agentSel').contains(e.target)) closeAgentPicker(false);
});

function renderSessions() {
  $('sessionSel').innerHTML = S.sessions.map((s) => `<option value="${s.id}" ${s.id === S.sid ? 'selected' : ''}># ${esc(s.name)}</option>`).join('');
  renderAgentPicker();
  const s = S.sessions.find((x) => x.id === S.sid);
  $('runHint').textContent = s ? [s.policy.approveStart && 'start needs approval', s.policy.approveMerge && 'shipping to production needs approval', s.policy.sandbox && 'sandboxed'].filter(Boolean).join(' · ') : '';
}
$('sessionSel').onchange = (e) => openSession(e.target.value);
$('sessionNew').onclick = async () => { const n = await ask('New session name', '', { placeholder: 'e.g. auth-refactor' }); if (n) call('hub:send', { type: 'session.create', name: n }); };
$('sessionPolicy').onclick = () => {
  const s = S.sessions.find((x) => x.id === S.sid); if (!s) return;
  const P = [['approveStart', 'A teammate approves before an agent starts'], ['approveMerge', "A teammate approves before an agent's branch ships to dev (and production)"],
    ['allowSelfApprove', 'People may approve their own requests'], ['sandbox', 'Run agents in a filesystem sandbox (only their worktree is writable)'], ['allowCommands', 'Agents may run shell commands']];
  modal(`<h3>Rules for # ${esc(s.name)}</h3>${P.map(([k, l]) => `<label class="chk"><input type="checkbox" data-k="${k}" ${s.policy[k] ? 'checked' : ''}> ${esc(l)}</label>`).join('')}
    <p class="dim small">Only the session's creator or an admin can change these.</p><div class="row"><button class="primary" id="polSave">Save</button></div>`, (box, close) => {
    box.querySelector('#polSave').onclick = async () => {
      const policy = {}; box.querySelectorAll('[data-k]').forEach((c) => { policy[c.dataset.k] = c.checked; });
      try { await call('hub:request', { type: 'session.policy', sid: s.id, policy }); close(); } catch (e) { fail(e); }
    };
  });
};
function openSession(sid) {
  if (!sid) return;
  S.sid = sid; localStorage.setItem('sid', sid); renderSessions();
  call('hub:send', { type: 'session.history', sid }).catch(() => {});
  renderFeed();
}

// ---- feed (activity timeline including repo pushes and deploys)
let lastOut = null;
function timelineKey(ev) {
  if (ev._key) return ev._key;
  if (ev.type === 'repo.updated') {
    const r = ev.repo || ev;
    return `repo:${r.sha || ''}:${parseTime(r.at) ?? ev.t ?? ''}`;
  }
  if (ev.type === 'deploy.status') {
    const d = ev.deploy || ev;
    return `deploy:${deployKey(d)}:${d.stage || ''}:${d.status || ''}`;
  }
  return '';
}

function renderFeed() {
  const f = $('feed');
  f.innerHTML = '';
  lastOut = null;
  const sessionList = S.events[S.sid] || [];
  const seen = new Set(sessionList.map(timelineKey).filter(Boolean));
  const combined = [
    ...sessionList,
    ...S.projectEvents.filter((pe) => !seen.has(pe._key)),
  ].sort((a, b) => (parseTime(a.t) ?? 0) - (parseTime(b.t) ?? 0));
  for (const ev of combined) appendEvent(ev, false);
  f.scrollTop = f.scrollHeight;
}

function appendEvent(ev, live) {
  const f = $('feed'); const stick = f.scrollHeight - f.scrollTop - f.clientHeight < 60;
  const tlKey = timelineKey(ev);
  if (tlKey && f.querySelector(`[data-tl-key="${CSS.escape(tlKey)}"]`)) return;
  const who = (n) => `<span class="dot" style="background:${colorOf(n)}"></span><b>${esc(n)}</b>`;
  let node = null;
  if (ev.type === 'run.output') {
    if (!lastOut || lastOut.dataset.run !== ev.runId) { lastOut = el(`<div class="out" data-run="${esc(ev.runId)}"></div>`); f.append(lastOut); }
    const line = document.createElement('div'); line.className = 'k-' + ev.kind; line.textContent = (ev.kind === 'tool' ? '› ' : ev.kind === 'user' ? 'you › ' : '') + ev.text; lastOut.append(line);
    if (lastOut.childNodes.length > 400) lastOut.firstChild.remove();
    lastOut.scrollTop = lastOut.scrollHeight;
  } else {
    lastOut = null;
    switch (ev.type) {
      case 'chat': node = el(`<div class="ev"><div class="meta">${who(ev.user)}<span>${time(ev.t)}</span></div><div></div></div>`); node.lastChild.textContent = ev.text; break;
      case 'run.start': {
        const icon = agentLogoHtml(ev.agent, { label: agentDisplayName(ev.agent, S.agents), user: ev.user, userColor: colorOf(ev.user), size: 15, ringBg: '#0c0c0e' });
        const helper = ev.parent ? ` ${renderHelperChip({ parent: ev.parent, user: ev.user }, '#0c0c0e')}` : '';
        node = el(`<div class="ev sys">▶ ${icon} <b>${esc(ev.user)}</b> started <b>${esc(agentDisplayName(ev.agent, S.agents))}</b>${ev.machine ? ` on ${esc(ev.machine)}` : ''}${helper}: <span style="color:var(--text)"></span></div>`);
        node.lastChild.textContent = (ev.prompt || '').split('\n')[0].slice(0, 300);
        break;
      }
      case 'run.status': {
        const icon = agentLogoHtml(ev.agent, { label: agentDisplayName(ev.agent, S.agents), user: ev.user, userColor: colorOf(ev.user), size: 15, ringBg: '#0c0c0e' });
        const filesNote = Array.isArray(ev.files) && ev.files.length ? ` (${ev.files.map(esc).join(', ')})` : '';
        node = el(`<div class="ev sys">■ ${icon} <b>${esc(ev.user)}</b>'s ${esc(agentDisplayName(ev.agent, S.agents))} <span class="badge ${esc(ev.status)}">${esc(ev.status)}</span> ${ev.diffstat ? esc(ev.diffstat) : ''}${ev.status === 'conflict' && ev.summary ? ` ${esc(ev.summary)}` : ''}${filesNote}</div>`);
        break;
      }
      case 'run.followup': {
        const icon = agentLogoHtml(ev.agent, { label: agentDisplayName(ev.agent, S.agents), user: ev.user, userColor: colorOf(ev.user), size: 15, ringBg: '#0c0c0e' });
        node = el(`<div class="ev sys">↪ ${icon} <b>${esc(ev.user)}</b> → <b>${esc(agentDisplayName(ev.agent, S.agents))}</b>: <span style="color:var(--text)"></span></div>`);
        node.lastChild.textContent = String(ev.text || '').split('\n')[0].slice(0, 300);
        break;
      }
      case 'approval.request': {
        const pending = S.approvals.some((a) => a.id === ev.approvalId);
        const isShip = ev.kind === 'merge';
        const agent = ev.agent || inferAgentFromDetail(ev.detail, ev.runId);
        const icon = agent ? agentLogoHtml(agent, { label: agentDisplayName(agent, S.agents), user: ev.user, userColor: colorOf(ev.user), size: 16, ringBg: '#1a1211' }) : '';
        node = el(`<div class="card warn"><h4>${icon}Approval: ${isShip ? 'Ship to production (merge)' : esc(ev.kind)}</h4>
          ${isShip ? `<div class="ship-conseq">${esc(SHIP_CONSEQUENCE)}</div>` : ''}
          <div class="small"></div><div class="dim small">requested by ${esc(ev.user)}</div>
          ${pending ? `<div class="acts"><button class="primary" data-appr="${ev.approvalId}" data-ok="1">${isShip ? 'Approve &amp; ship' : 'Approve'}</button><button data-appr="${ev.approvalId}" data-ok="">Deny</button></div>` : ''}</div>`);
        node.querySelector('.small').textContent = ev.detail; break;
      }
      case 'approval.resolved': {
        const run = findRun(ev.runId);
        const icon = run?.agent ? agentLogoHtml(run.agent, { label: agentDisplayName(run.agent, S.agents), user: run.user || ev.user, userColor: colorOf(run.user || ev.user), size: 14, ringBg: '#0c0c0e' }) : '';
        node = el(`<div class="ev sys">${ev.status === 'approved' ? '✔' : '✖'} ${icon} ${esc(ev.kind)} ${esc(ev.status)} by ${esc(ev.user)}</div>`);
        break;
      }
      case 'collision': {
        const icon = agentLogoHtml(ev.agent, { label: agentDisplayName(ev.agent, S.agents), user: ev.user, userColor: colorOf(ev.user), size: 14, ringBg: '#1a1211' });
        node = el(`<div class="card warn small">⚠ ${icon} <b>${esc(ev.user)}</b>'s ${esc(agentDisplayName(ev.agent, S.agents))} touched ${(ev.hits || []).map((h) => `${esc(h.file)} (also ${esc(h.by)})`).join(', ')}</div>`);
        break;
      }
      case 'agent.message': {
        const icon = ev.fromAgent && ev.fromAgent !== 'human'
          ? agentLogoHtml(ev.fromAgent, { label: agentDisplayName(ev.fromAgent, S.agents), user: ev.fromUser, userColor: colorOf(ev.fromUser), size: 14, ringBg: '#0c0c0e' })
          : `<span class="dot" style="background:${colorOf(ev.fromUser)}"></span>`;
        const targetRun = ev.toRun ? findRun(ev.toRun) : null;
        const targetLabel = targetRun ? `${targetRun.user}/${agentShortName(targetRun.agent, S.agents)}` : (ev.to === '*' ? 'everyone' : String(ev.to || '').replace(/^@/, ''));
        node = el(`<div class="ev sys">⇄ ${icon} <b>${esc(ev.fromUser)}</b> → <b>${esc(targetLabel)}</b>: <span style="color:var(--text)"></span></div>`);
        node.lastChild.textContent = String(ev.text || '').slice(0, 260);
        break;
      }
      case 'handoff': node = el(`<div class="ev sys">⇢ ${who(ev.user)} handed off to <b>${esc(ev.to)}</b>: ${esc(ev.title)}</div>`); break;
      case 'note': node = el(`<div class="ev sys">✎ ${who(ev.user)} added memory: ${esc(ev.title)}</div>`); break;
      case 'policy': node = el(`<div class="ev sys">⛨ ${esc(ev.user)} changed the session rules</div>`); break;
      case 'run.stop.requested': {
        const icon = agentLogoHtml(ev.agent, { label: agentDisplayName(ev.agent, S.agents), user: ev.user, userColor: colorOf(ev.user), size: 14, ringBg: '#0c0c0e' });
        node = el(`<div class="ev sys">${esc(ev.user)} asked to stop ${icon} ${esc(agentDisplayName(ev.agent, S.agents))}</div>`);
        break;
      }
      case 'repo.updated': {
        const r = ev.repo || ev;
        const sha7 = shortSha(r.sha) || '—';
        const agent = resolveRepoAgent(r, S.runs, S.localRuns);
        const byHtml = r.by
          ? (agent ? `${agentLogoHtml(agent, { label: agentDisplayName(agent, S.agents), user: r.by, userColor: colorOf(r.by), size: 14, ringBg: '#14151a' })} <b>${esc(r.by)}</b> <span class="dim">(${esc(agentDisplayName(agent, S.agents))})</span>` : who(r.by))
          : '<b>repo</b>';
        const files = Array.isArray(r.files) ? r.files : [];
        node = el(`<div class="ev-timeline ev-repo" data-tl-key="${esc(tlKey)}">
          <div class="ev-tl-top"><span>↑</span>${byHtml}<span>pushed <b>${esc(r.branch || 'dev')}</b> @ <code>${esc(sha7)}</code></span>${ev.t ? `<span class="ev-tl-time">${esc(time(ev.t))}</span>` : ''}</div>
          ${r.summary ? `<div style="color:var(--text)">“${esc(r.summary)}”</div>` : ''}
          ${files.length ? `<div class="dim small">${files.length} file${files.length === 1 ? '' : 's'}: ${files.slice(0, 4).map(esc).join(', ')}${files.length > 4 ? ` +${files.length - 4}` : ''}</div>` : ''}
        </div>`);
        break;
      }
      case 'deploy.status': {
        const d = normalizeDeploy(ev.deploy || ev, ev.t) || {};
        const sha7 = shortSha(d.sha) || '—';
        const actor = deployActor(d, S.repo, S.repoHistory);
        const links = deployLinks(d);
        const icon = d.status === 'failed' ? '✕' : d.status === 'passed' ? '✓' : '●';
        const byIcon = actor.by && actor.agent
          ? `${agentLogoHtml(actor.agent, { label: agentDisplayName(actor.agent, S.agents), user: actor.by, userColor: colorOf(actor.by), size: 13, ringBg: '#14151a' })} `
          : '';
        node = el(`<div class="ev-timeline ev-deploy is-${esc(d.status)}" data-tl-key="${esc(tlKey)}">
          <div class="ev-tl-top"><span>${icon}</span><b>Deploy ${esc(d.branch)} @ <code>${esc(sha7)}</code></b><span>· ${esc(d.stage)} ${esc(d.status)}</span>${ev.t ? `<span class="ev-tl-time">${esc(time(ev.t))}</span>` : ''}</div>
          ${actor.by || d.message ? `<div class="dim small agent-inline">${actor.by ? `triggered by ${byIcon}<b>${esc(actor.by)}</b>${actor.agent ? ` (${esc(agentDisplayName(actor.agent, S.agents))})` : ''}${d.message ? ' · ' : ''}` : ''}${d.message ? esc(d.message) : ''}</div>` : ''}
          <div class="ev-tl-links">
            ${links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`).join('')}
            <a href="#" data-goto-deploys="1">Pipeline →</a>
          </div>
        </div>`);
        break;
      }
    }
    if (node) f.append(node);
  }
  if (stick || !live) f.scrollTop = f.scrollHeight;
}

$('feed').addEventListener('click', (e) => {
  const chatBtn = e.target.closest('[data-chat-run]');
  if (chatBtn) return openRunChat(chatBtn.dataset.chatRun);
  const link = e.target.closest('[data-goto-deploys]');
  if (link) { e.preventDefault(); selectTeamTab('deploys'); }
});

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-appr]'); if (!b) return;
  call('hub:request', { type: 'approval.resolve', approvalId: b.dataset.appr, approved: !!b.dataset.ok }).catch(fail);
});

// ---- composer
async function runAgent() {
  const prompt = $('prompt').value.trim(); if (!prompt) return;
  if (S.conn !== 'connected') return toast('Not connected to the hub', 'bad');
  const agentId = $('agentSel').value;
  if (!agentId) return toast('No agent selected', 'warn');
  $('runBtn').disabled = true;
  try { await call('run:start', { sid: S.sid, agentId, prompt }); $('prompt').value = ''; }
  catch (e) { fail(e); } finally { $('runBtn').disabled = false; }
}
$('runBtn').onclick = runAgent;
$('prompt').onkeydown = (e) => { if (e.key === 'Enter' && e.ctrlKey) runAgent(); };
// Team chat waits for the hub to confirm, so a message is never silently lost: on failure the
// text stays in the box and the reason is shown.
let chatSending = false;
const sendChat = async () => {
  const box = $('chatIn'), t = box.value.trim();
  if (!t || chatSending) return;
  if (!S.sid) return toast('No session yet: wait until the app is connected to the hub', 'bad');
  chatSending = true; $('chatBtn').disabled = true; $('chatBtn').textContent = 'Sending…';
  try {
    await call('hub:request', { type: 'chat', sid: S.sid, text: t });
    box.value = '';
  } catch (e) {
    toast(`Message not sent: ${e.message || e}`, 'bad', 8000);
  } finally { chatSending = false; $('chatBtn').disabled = false; $('chatBtn').textContent = 'Send'; box.focus(); }
};
$('chatBtn').onclick = sendChat;
$('chatIn').onkeydown = (e) => e.key === 'Enter' && sendChat();
$('ctxPreview').onclick = async () => {
  try { const ctx = await call('run:context'); modal(`<h3>Context your agent will receive</h3><pre></pre>`, (box) => { box.querySelector('pre').textContent = ctx; }); } catch (e) { fail(e); }
};

function confirmShipDialog(r, local, files, approveMerge) {
  return new Promise((resolve) => {
    const fileRows = (files || []).map((f) => {
      const p = typeof f === 'string' ? f : f.path;
      const st = typeof f === 'string' ? '' : f.status?.[0] || '';
      return `<div>${st ? `<span class="st st-${esc(st)}">${esc(st)}</span> ` : ''}${esc(p)}</div>`;
    });
    const shown = fileRows.slice(0, 40).join('');
    const extra = fileRows.length > 40 ? `<div class="dim">+${fileRows.length - 40} more files</div>` : '';
    const diffstat = local?.diffstat || r?.diffstat || `${(files || []).length} file(s)`;
    const actionLabel = approveMerge ? 'Request approval to ship' : 'Ship to production';
    const close = modal(`<h3>${esc(r?.status === 'conflict' ? 'Retry ship to production' : 'Ship to production')}</h3>
      <div class="ship-conseq">${esc(SHIP_CONSEQUENCE)}</div>
      <div class="small">Branch: <code>${esc(r?.branch || '')}</code> · <b>${esc(diffstat)}</b></div>
      <div class="ship-files">${shown || '<div class="dim">No changed files</div>'}${extra}</div>
      <div class="row"><button class="primary" id="shipOk">${esc(actionLabel)}</button><button id="shipNo">Cancel</button></div>`, (box) => {
      const done = (v) => { close(); resolve(v); };
      box.querySelector('#shipOk').onclick = () => done(true);
      box.querySelector('#shipNo').onclick = () => done(false);
    });
  });
}

// ---- runs, run chat & shared run actions
let tabRunChat = null;
let runChatHost = null;

async function sendFollowUp(runId, text) {
  const clean = String(text || '').trim();
  if (!clean) return { ok: false, error: 'Message cannot be empty.' };
  if (clean.length > 8000) return { ok: false, error: 'Message must be 8000 characters or fewer.' };
  const r = findRun(runId);
  try {
    await call('run:followup', { runId, text: clean });
    return { ok: true };
  } catch (e) {
    const msg = e?.message || String(e);
    if (/no handler registered|unknown|not implemented|not supported/i.test(msg)) {
      S.followupUpdateNeeded = true;
      toast('Update needed — restart or update the app to send follow-ups', 'warn', 6000, {
        agent: r?.agent || '',
        user: r?.user || '',
      });
      refreshActiveChats(runId);
      return { ok: false, updateNeeded: true, error: 'Update needed' };
    }
    toast(msg, 'bad', 6000, { agent: r?.agent || '', user: r?.user || '' });
    return { ok: false, error: msg };
  }
}

function refreshActiveChats(runId = null) {
  if (S.chatRunId && (!runId || S.chatRunId === runId)) {
    renderRuns();
  }
  teamMap.refreshDrawer();
}

function openRunChat(runId) {
  const r = findRun(runId);
  if (!r) return;
  S.chatRunId = runId;
  const sid = r.sid || r.session_id || S.sid;
  if (sid && !S.events[sid]) {
    call('hub:send', { type: 'session.history', sid }).catch(() => {});
  }
  selectTeamTab('runs');
  renderRuns();
  tabRunChat?.focusInput();
}

function closeRunChat() {
  if (!S.chatRunId) return;
  S.chatRunId = null;
  tabRunChat = null;
  runChatHost = null;
  renderRuns();
}

async function handleRunAction(b) {
  const id = b.dataset.id;
  try {
    if (b.dataset.run === 'stop') { S.localRuns.some((r) => r.id === id) ? await call('run:stop', id) : await call('hub:send', { type: 'run.stop', runId: id }); }
    if (b.dataset.run === 'watch') {
      const on = !S.watching.has(id); on ? S.watching.add(id) : S.watching.delete(id);
      await call('hub:send', { type: 'run.watch', runId: id, on });
      renderRuns(); renderLiveNow();
      if (on) toast('Watching: files this agent edits will open as live diffs', 'ok');
    }
    if (b.dataset.run === 'changes') {
      const files = await call('run:changes', id);
      const r = findRun(id);
      modal(`<h3>Changes from this run</h3>${files.map((f) => `<div class="qo" data-f="${esc(f.path)}"><span class="st st-${esc(f.status[0])}">${esc(f.status[0])}</span> ${esc(f.path)}</div>`).join('')}`, (box, close) => {
        box.onclick = async (ev) => { const p = ev.target.closest('.qo')?.dataset.f; if (!p) return; close(); const { base, head } = await call('run:fileAt', { runId: id, path: p }); openDiff({ title: p.split('/').pop(), path: p, original: base, modified: head, agent: r?.agent || '', user: r?.user || '' }); };
      });
    }
    if (b.dataset.run === 'merge') {
      const r = S.runs.find((x) => x.id === id) || S.localRuns.find((x) => x.id === id);
      const local = S.localRuns.find((x) => x.id === id);
      const sess = S.sessions.find((s) => s.id === (r?.sid || r?.session_id));
      // Teammate-only sessions still get the request dialog; otherwise Ship is one click.
      const needsTeammate = sess ? !!sess.policy?.approveMerge && !sess.policy?.allowSelfApprove : false;
      if (needsTeammate) {
        let files = local?.changed || [];
        try { const ch = await call('run:changes', id); if (Array.isArray(ch) && ch.length) files = ch; } catch {}
        if (!(await confirmShipDialog(r, local, files, true))) return;
      }
      b.disabled = true; b.textContent = 'Shipping…';
      if (!needsTeammate) toast('Shipping to dev and production…', '', 3000);
      const ok = await call('run:merge', id);
      if (ok) {
        toast('Pushed to dev — checks and production deploy starting', 'ok', 6000);
        refreshGit(); renderTree(); refreshRepoStatus();
      } else {
        const after = S.localRuns.find((x) => x.id === id) || S.runs.find((x) => x.id === id);
        if (after?.status === 'conflict' || /conflict|failed|unavailable/i.test(after?.summary || '')) {
          toast(after.summary || 'Ship failed due to conflict or git error', 'bad', 9000, { agent: after?.agent || '', user: after?.user || '' });
        }
        renderRuns(); renderLiveNow();
      }
    }
    if (b.dataset.run === 'discard' && confirm('Delete this run\'s branch and worktree?')) await call('run:discard', id);
  } catch (err) { fail(err); renderRuns(); renderLiveNow(); }
}

function renderRuns() {
  const mine = new Map(S.localRuns.map((r) => [r.id, r]));
  const active = S.runs.filter((r) => ['pending', 'running', 'awaiting-merge', 'conflict'].includes(r.status)).length;
  $('cntRuns').textContent = active || '';
  const tabRuns = $('tab-runs');

  if (S.chatRunId) {
    const r = findRun(S.chatRunId);
    if (r) {
      tabRuns.classList.remove('scroll');
      tabRuns.style.overflow = 'hidden';
      if (!runChatHost || !tabRuns.contains(runChatHost)) {
        tabRuns.innerHTML = '<div id="runChatHost"></div>';
        runChatHost = tabRuns.querySelector('#runChatHost');
        tabRunChat = createRunChatView(runChatHost, {
          compact: false,
          colorOf,
          timeFn: time,
          onBack: closeRunChat,
          onAction: (b) => handleRunAction(b),
          onOpenParent: (pid) => openRunChat(pid),
          onSend: async ({ run, text, mode }) => {
            if (mode === 'followup') return await sendFollowUp(run.id, text);
            await call('hub:send', { type: 'agent.msg', to: run.id, text }).catch(() => call('hub:send', { type: 'chat', sid: S.sid, text: `@${run.id} ${text}` }));
            return { ok: true };
          },
        });
      }
      const local = mine.get(r.id);
      const isMine = r.user === S.me?.name;
      const ctx = {
        run: r,
        events: getRunEvents(r.id),
        isMine,
        isLocal: !!local,
        localRun: local || null,
        conn: S.conn,
        updateNeeded: S.followupUpdateNeeded,
        agents: S.agents,
        parentRun: resolveParentRun(r, S.runs, S.localRuns, S.agents),
        watching: S.watching.has(r.id),
        hasChanges: !!(local?.changed?.length),
      };
      if (tabRunChat.runId !== r.id) tabRunChat.render(ctx, { scrollToBottom: true });
      else tabRunChat.updateStream(ctx);
      renderTreePresence();
      return;
    }
    S.chatRunId = null;
    tabRunChat = null;
    runChatHost = null;
  }

  tabRuns.classList.add('scroll');
  tabRuns.style.overflow = '';
  tabRuns.innerHTML = S.runs.map((r) => {
    const local = mine.get(r.id);
    const isMine = r.user === S.me?.name && local;
    const sess = S.sessions.find((s) => s.id === (r.sid || r.session_id));
    const approveMerge = sess ? !!sess.policy?.approveMerge && !sess.policy?.allowSelfApprove : false;
    const touched = r.touched || [];
    const conflicts = r.status === 'conflict' ? extractConflictFiles(r, S.conflictFiles) : [];
    const label = agentDisplayName(r.agent, S.agents);
    const turns = Number(r.turns || 0);
    const acts = [`<button data-chat-run="${esc(r.id)}">Chat</button>`];
    if (['pending', 'running'].includes(r.status)) acts.push(`<button data-run="stop" data-id="${r.id}">Stop</button>`);
    if (r.status === 'running') acts.push(`<button data-run="watch" data-id="${r.id}">${S.watching.has(r.id) ? 'Stop watching' : 'Watch live'}</button>`);
    if (isMine && ['done', 'stopped', 'awaiting-merge', 'failed', 'conflict'].includes(r.status) && (local.changed?.length || r.status === 'conflict')) acts.push(`<button data-run="changes" data-id="${r.id}">Review changes</button>`);
    if (isMine && ['done', 'stopped', 'conflict'].includes(r.status) && (local.changed?.length || r.status === 'conflict')) acts.push(`<button class="primary" data-run="merge" data-id="${r.id}">${r.status === 'conflict' ? 'Retry ship…' : (approveMerge ? 'Request approval to ship…' : 'Ship to production')}</button>`);
    if (isMine && ['done', 'stopped', 'failed', 'conflict'].includes(r.status)) acts.push(`<button class="danger" data-run="discard" data-id="${r.id}">Discard</button>`);
    return `<div class="card ${r.status === 'failed' ? 'bad' : r.status === 'conflict' ? 'conflict' : ''}"><h4>${agentLogoHtml(r.agent, { label, user: r.user, userColor: colorOf(r.user), size: 18, ringBg: '#17171b' })}<span>${esc(r.user)} · ${esc(label)}</span><span class="badge ${esc(r.status)}">${esc(r.status)}</span>${local?.recovered ? '<span class="badge recovered" title="Brought back after the app restarted">recovered</span>' : ''}${turns > 1 ? `<span class="turns-pill">${turns} turns</span>` : ''}${r.parent ? renderHelperChip(r, '#17171b') : ''}<span class="dim small" style="margin-left:auto">${ago(r.started)}</span></h4>
      <div>${esc((r.prompt || '').split('\n')[0].slice(0, 240))}</div>
      ${r.branch ? `<div class="dim small">branch ${esc(r.branch)}</div>` : ''}
      ${touched.length ? `<div class="dim small">touched: ${touched.slice(0, 12).map(esc).join(', ')}${touched.length > 12 ? '…' : ''}</div>` : ''}
      ${conflicts.length ? `<div class="conflict-files">Conflicted files: ${conflicts.map(esc).join(', ')}</div>` : ''}
      ${r.summary ? `<div class="small" style="margin-top:4px">${esc(r.summary.slice(0, 400))}</div>` : ''}
      <div class="acts">${acts.join('')}</div></div>`;
  }).join('') || '<div class="pad dim">No agent runs yet. Start one from the Session tab.</div>';
  renderTreePresence();
}
$('tab-runs').onclick = (e) => {
  const chatBtn = e.target.closest('[data-chat-run]');
  if (chatBtn) return openRunChat(chatBtn.dataset.chatRun);
  const b = e.target.closest('[data-run]');
  if (b) handleRunAction(b);
};

// ---- approvals
function renderApprovals() {
  $('cntAppr').textContent = S.approvals.length || '';
  $('tab-approvals').innerHTML = S.approvals.map((a) => {
    const isShip = a.kind === 'merge';
    const agent = a.agent || inferAgentFromDetail(a.detail, a.run_id || a.runId);
    const icon = agent ? agentLogoHtml(agent, { label: agentDisplayName(agent, S.agents), user: a.requested_by, userColor: colorOf(a.requested_by), size: 16, ringBg: '#1a1211' }) : '';
    return `<div class="card warn"><h4>${icon}${isShip ? 'Ship to production <span class="badge awaiting-merge">merge</span>' : esc(a.kind)} <span class="dim small" style="margin-left:auto">${ago(a.created)}</span></h4>
    ${isShip ? `<div class="ship-conseq">${esc(SHIP_CONSEQUENCE)}</div>` : ''}
    <div class="small" style="white-space:pre-wrap">${esc(a.detail)}</div><div class="dim small">requested by ${esc(a.requested_by)}</div>
    <div class="acts"><button class="primary" data-appr="${a.id}" data-ok="1">${isShip ? 'Approve &amp; ship' : 'Approve'}</button><button data-appr="${a.id}" data-ok="">Deny</button></div></div>`;
  }).join('')
    || '<div class="pad dim">Nothing waiting for approval.</div>';
}

// ---- memory notes and handoffs
async function renderNotes() {
  $('cntNotes').textContent = S.notes.filter((n) => n.kind === 'handoff' && n.to_user === S.me?.name).length || '';
  const pinned = [...new Set(S.notes.flatMap((n) => Object.keys(n.files)))];
  let hashes = {}; if (S.info && pinned.length) hashes = await call('fs:hash', pinned).catch(() => ({}));
  $('notes').innerHTML = S.notes.map((n) => {
    const stale = Object.entries(n.files).filter(([f, h]) => hashes[f] !== h).map(([f]) => f);
    const forMe = n.kind === 'handoff' && n.to_user === S.me?.name;
    return `<div class="card ${forMe ? 'warn' : ''}"><h4>${n.kind === 'handoff' ? `⇢ to ${esc(n.to_user)}:` : '✎'} ${esc(n.title)}<span class="dim small" style="margin-left:auto">${esc(n.author)} · ${ago(n.created)}</span></h4>
      <div class="small" style="white-space:pre-wrap">${esc(n.body.slice(0, 1500))}</div>
      ${Object.keys(n.files).length ? `<div class="dim small">pinned: ${Object.keys(n.files).map((f) => `<a href="#" data-open="${esc(f)}">${esc(f)}</a>`).join(', ')}</div>` : ''}
      ${stale.length ? `<div class="stale">⚠ Stale: ${stale.map(esc).join(', ')} changed since this was written</div>` : ''}
      <div class="acts">${forMe ? `<button class="primary" data-note="agent" data-id="${n.id}">Start an agent on this</button>` : ''}${stale.length ? `<button data-note="repin" data-id="${n.id}">Still true: re-pin</button>` : ''}<button data-note="resolve" data-id="${n.id}">${n.kind === 'handoff' ? 'Done' : 'Archive'}</button></div></div>`;
  }).join('') || '<div class="pad dim">No team memory yet. Agents can add notes too.</div>';
}
$('notes').onclick = async (e) => {
  const o = e.target.closest('[data-open]'); if (o) { e.preventDefault(); return openFile(o.dataset.open); }
  const b = e.target.closest('[data-note]'); if (!b) return;
  const n = S.notes.find((x) => x.id === b.dataset.id);
  try {
    if (b.dataset.note === 'resolve') await call('hub:request', { type: 'note.resolve', noteId: n.id });
    if (b.dataset.note === 'repin') await call('hub:request', { type: 'note.update', noteId: n.id, files: await call('fs:hash', Object.keys(n.files)) });
    if (b.dataset.note === 'agent') { selectTeamTab('session'); $('prompt').value = `Handoff from ${n.author}: ${n.title}\n\n${n.body}`; $('prompt').focus(); }
  } catch (err) { fail(err); }
};
$('noteNew').onclick = () => noteDialog({});
function noteDialog({ files = [] }) {
  const t = tabById(S.active); if (!files.length && t?.kind === 'file') files = [t.path];
  const others = S.users.map((u) => u.name).filter((n) => n !== S.me?.name);
  modal(`<h3>New memory note or handoff</h3>
    <input id="nTitle" placeholder="Title, e.g. Payments use idempotency keys">
    <textarea id="nBody" rows="6" placeholder="What every teammate's agent should know"></textarea>
    <input id="nFiles" placeholder="Pinned files (comma separated)" value="${esc(files.join(', '))}">
    <label class="dim small">Hand off to (optional)</label><input id="nTo" list="nToList" placeholder="teammate name"><datalist id="nToList">${others.map((o) => `<option value="${esc(o)}">`).join('')}</datalist>
    <p class="dim small">Pinned notes are flagged stale when those files change.</p>
    <div class="row"><button class="primary" id="nSave">Save</button></div>`, (box, close) => {
    box.querySelector('#nSave').onclick = async () => {
      const title = box.querySelector('#nTitle').value.trim(); if (!title) return toast('Give it a title', 'warn');
      const paths = box.querySelector('#nFiles').value.split(',').map((s) => s.trim()).filter(Boolean);
      try {
        const hashes = paths.length ? await call('fs:hash', paths) : {};
        for (const [p, h] of Object.entries(hashes)) if (!h) delete hashes[p];
        await call('hub:request', { type: 'note.create', sid: S.sid, title, body: box.querySelector('#nBody').value, files: hashes, to: box.querySelector('#nTo').value.trim() || undefined });
        close();
      } catch (e) { fail(e); }
    };
  });
}

// ---------------------------------------------------------------- updates
const fmtSize = (n) => !n ? '' : n > 1e6 ? `${(n / 1e6).toFixed(0)} MB` : `${(n / 1e3).toFixed(0)} KB`;
function renderUpdateBadge() {
  const u = S.update, v = S.appInfo?.version || u?.current || '';
  const sb = $('sbVersion');
  sb.textContent = v ? `v${v}${u?.status === 'available' || u?.status === 'ready' ? ` → v${u.latest?.version}` : ''}` : '';
  sb.classList.toggle('has-update', ['available', 'downloading', 'ready'].includes(u?.status));
  const tb = $('tbUpdate');
  tb.hidden = !['ready', 'available', 'downloading'].includes(u?.status);
  tb.textContent = u?.status === 'ready' ? `Restart to update` : u?.status === 'downloading' ? `Updating… ${Math.round((u.progress || 0) * 100)}%` : `Update to v${u?.latest?.version || ''}`;
  tb.title = u?.status === 'ready' ? `v${u.latest?.version} is downloaded. Restart to start using it.` : 'A new version is available';
}
const runningAgents = () => S.localRuns.filter((r) => ['pending', 'running', 'stopping'].includes(r.status)).length;
async function restartForUpdate() {
  const busy = runningAgents();
  if (busy && !confirm(`${busy} agent run${busy > 1 ? 's are' : ' is'} still working. Restarting stops ${busy > 1 ? 'them' : 'it'} (finished work stays on its branch and comes back after the restart). Restart now?`)) return;
  try { await call('update:restart'); } catch (e) { fail(e); }
}
async function updateNow() {
  try {
    if (S.update?.status === 'ready') return restartForUpdate();
    await call('update:download');
    if (S.update?.status === 'ready') toast(`Version ${S.update.latest?.version} is ready. Restart when it suits you.`, 'ok', 9000);
  } catch (e) { fail(e); }
}
onOptional('update:state', (u) => {
  const was = S.update?.status;
  S.update = u; renderUpdateBadge();
  if (u.status === 'ready' && was !== 'ready') toast(`ZENRES Development Hub v${u.latest?.version} is downloaded. Click "Restart to update" in the title bar.`, 'ok', 10000);
  document.querySelector('#modal .st-sec[data-sec="updates"]') && drawSettingsSection?.('updates');
});
$('tbUpdate').onclick = () => (S.update?.status === 'ready' ? restartForUpdate() : updateNow());
$('sbVersion').onclick = () => openSettings('updates');

// ---------------------------------------------------------------- settings
let drawSettingsSection = null;
async function openSettings(section = 'general') {
  S.cfg = await call('config:get');
  S.update = await call('update:state').catch(() => S.update);
  const isAdmin = S.me?.role === 'admin';
  const sections = [['general', 'General'], ['appearance', 'Appearance'], ['agents', 'Agents'], ['updates', 'Updates'], ...(isAdmin ? [['team', 'Team']] : []), ['account', 'Account']];
  const close = modal(`<nav class="st-nav"><div class="st-title">SETTINGS</div>${sections.map(([id, label]) => `<button data-sec="${id}">${label}${id === 'updates' && ['available', 'ready'].includes(S.update?.status) ? '<span class="st-dot"></span>' : ''}</button>`).join('')}</nav><div class="st-body" id="stBody"></div>`, (box) => {
    box.classList.add('settings');
    const body = box.querySelector('#stBody');
    const toggleRow = (id, title, sub, on) => `<label class="st-row"><div><b>${title}</b><span class="dim">${sub}</span></div><input type="checkbox" id="${id}" ${on ? 'checked' : ''}></label>`;
    const save = async (patch) => { S.cfg = await call('config:set', patch); applyAppearance(S.cfg); };
    const draw = (sec) => {
      box.querySelectorAll('.st-nav button').forEach((b) => b.classList.toggle('on', b.dataset.sec === sec));
      const u = S.update || {};
      const html = {
        general: `<h3>General</h3>
          ${toggleRow('stAuto', 'Autosave', 'Keeps your disk in sync with live edits.', S.cfg.autosave)}
          ${toggleRow('stReopen', 'Reopen last project on start', 'Skip the welcome screen and open the most recent folder.', localStorage.getItem('autoOpenLast') !== '0')}
          ${toggleRow('stNotify', 'Desktop notifications', 'Deploy results and approvals that need you.', localStorage.getItem('notify') !== '0')}
          <div class="st-row"><div><b>Project</b><span class="dim">${esc(S.info?.root || 'No folder open')}</span></div><button id="stFolder">Open another folder</button></div>
          <h3>Keyboard</h3>
          <div class="kbd-grid" style="margin:0"><span><kbd>Ctrl P</kbd> Go to file</span><span><kbd>Ctrl ⇧ P</kbd> Commands</span><span><kbd>Ctrl S</kbd> Save</span><span><kbd>Ctrl J</kbd> Terminal</span><span><kbd>Ctrl B</kbd> Sidebar</span><span><kbd>Ctrl Alt B</kbd> Team panel</span><span><kbd>Ctrl M</kbd> Team map</span><span><kbd>Alt 1–5</kbd> Team tabs</span><span><kbd>Ctrl W</kbd> Close tab</span></div>`,
        appearance: `<h3>Appearance</h3>
          <div class="st-row"><div><b>Surfaces</b><span class="dim">Liquid glass blurs the aurora behind each panel. Solid is lighter on older graphics cards.</span></div>
            <select id="stSurface"><option value="glass" ${S.cfg.surface !== 'solid' ? 'selected' : ''}>Liquid glass</option><option value="solid" ${S.cfg.surface === 'solid' ? 'selected' : ''}>Solid</option></select></div>
          ${toggleRow('stCalm', 'Reduce motion', 'Turns off the aurora drift, boot animation and transitions.', S.cfg.reduceMotion)}
          ${toggleRow('stSide', 'Show sidebar', 'Explorer, search and source control (Ctrl+B).', !document.body.classList.contains('no-sidebar'))}
          ${toggleRow('stTeam', 'Show team panel', 'Live now, session, deploys, agents, approvals (Ctrl+Alt+B).', !document.body.classList.contains('no-team'))}`,
        agents: `<h3>Agents on this laptop</h3>
          ${S.agents.map((a) => `<div class="agent-row">${agentLogoHtml(a.id, { label: a.label, size: 18 })}<span>${esc(a.label)} <span class="dim small">${esc(a.command)}</span></span>${a.installed ? '<span class="ok">Installed</span>' : '<span class="no">Not found</span>'}</div>`).join('')}
          <p class="dim small">Sign in to each CLI once in a normal terminal (claude, codex, agy) with your own plan. Add other CLI agents as JSON, e.g. [{"id":"aider","label":"Aider","command":"aider","args":["--yes","--message","{prompt}"]}]</p>
          <textarea id="stAgents" rows="5" style="font-family:var(--mono);font-size:12px">${esc(JSON.stringify(S.cfg.customAgents || [], null, 1))}</textarea>
          <div class="st-actions"><button class="primary" id="stAgentsSave">Save agents</button></div>`,
        updates: `<h3>Updates</h3>
          <div class="upd-hero is-${esc(u.status || 'idle')}">${'<svg class="mark" viewBox="-2 -2 104 104" width="46" height="46" aria-hidden="true"><g stroke-width="5" stroke-linejoin="round"><polygon points="2.5,2.5 76,2.5 2.5,76" fill="#F5F5F6" stroke="#F5F5F6"/><polygon points="97.5,24 97.5,97.5 24,97.5" fill="#8A8F98" stroke="#8A8F98"/></g><rect x="41" y="41" width="18" height="18" rx="2" transform="rotate(45 50 50)" fill="#9BBDF1"/></svg>'}
            <div style="flex:1;min-width:0"><div class="upd-ver">v${esc(S.appInfo?.version || u.current || '?')}</div>
            <div class="upd-state">${{
              idle: 'Not checked yet.', checking: 'Checking the hub for a new version…',
              current: `You're on the latest version.${u.checkedAt ? ` Checked ${ago(u.checkedAt)}.` : ''}`,
              available: `Version ${esc(u.latest?.version)} is available${u.latest?.size ? ` (${fmtSize(u.latest.size)})` : ''}.`,
              downloading: `Downloading version ${esc(u.latest?.version)}…`,
              ready: `Version ${esc(u.latest?.version)} is installed. Restart to start using it.`,
              error: `Couldn't update: ${esc(u.error || 'unknown error')}`,
            }[u.status || 'idle']}</div></div></div>
          ${u.status === 'downloading' ? `<div class="upd-progress"><i style="width:${Math.round((u.progress || 0) * 100)}%"></i></div>` : ''}
          ${u.latest?.notes && ['available', 'ready'].includes(u.status) ? `<div class="upd-notes">${esc(u.latest.notes)}</div>` : ''}
          <div class="st-actions">
            ${u.status === 'ready' ? '<button class="primary" id="stRestart">Restart to update</button>'
              : u.status === 'available' ? `<button class="primary" id="stUpdate" ${u.canInstall === false ? 'disabled' : ''}>Update now</button>`
              : `<button class="primary" id="stCheck" ${u.status === 'checking' || u.status === 'downloading' ? 'disabled' : ''}>Check for updates</button>`}
          </div>
          ${u.canInstall === false ? '<p class="dim small">This copy runs from source, so it can check for updates but not install them. Install the AppImage to update in one click.</p>' : ''}
          ${toggleRow('stAutoUpd', 'Install updates automatically', 'Checks every few hours and downloads new versions in the background. You choose when to restart; running agents are never interrupted.', S.cfg.autoUpdate !== false)}`,
        team: `<h3>Team</h3><div class="st-actions"><button id="stInvite">Create invite code</button><button id="stUsers">Manage people</button></div><div id="stOut"></div>`,
        account: `<h3>Account</h3>
          <div class="st-row"><div><b>${esc(S.me?.name || S.cfg.name || 'Not signed in')}</b><span class="dim">${esc(S.me?.role || '')} on ${esc(S.cfg.hubUrl || 'no hub')}</span></div><span class="conn ${S.conn === 'connected' ? 'on' : ''}">${esc(S.conn || 'offline')}</span></div>
          <div class="st-actions"><button class="danger" id="stOutBtn">Sign out</button></div>`,
      }[sec];
      body.innerHTML = `<div class="st-sec" data-sec="${sec}">${html}</div>`;
      const on = (id, ev, fn) => { const n = body.querySelector('#' + id); if (n) n[ev] = fn; };
      on('stAuto', 'onchange', (e) => save({ autosave: e.target.checked }));
      on('stReopen', 'onchange', (e) => localStorage.setItem('autoOpenLast', e.target.checked ? '1' : '0'));
      on('stNotify', 'onchange', (e) => localStorage.setItem('notify', e.target.checked ? '1' : '0'));
      on('stFolder', 'onclick', () => { close(); showWelcome(); });
      on('stSurface', 'onchange', (e) => save({ surface: e.target.value }));
      on('stCalm', 'onchange', (e) => save({ reduceMotion: e.target.checked }));
      on('stSide', 'onchange', (e) => setPanel('sidebar', e.target.checked));
      on('stTeam', 'onchange', (e) => setPanel('team', e.target.checked));
      on('stAgentsSave', 'onclick', async () => {
        let custom; try { custom = JSON.parse(body.querySelector('#stAgents').value || '[]'); if (!Array.isArray(custom)) throw new Error(); } catch { return toast('Custom agents must be a JSON list', 'bad'); }
        await save({ customAgents: custom });
        S.agents = await call('agents:list'); renderAgentPicker(); renderSessions(); toast('Agents saved', 'ok', 1800); draw('agents');
      });
      on('stCheck', 'onclick', async () => { try { await call('update:check'); } catch (e) { /* shown in the panel */ } S.update = await call('update:state'); draw('updates'); renderUpdateBadge(); });
      on('stUpdate', 'onclick', () => updateNow());
      on('stRestart', 'onclick', () => restartForUpdate());
      on('stAutoUpd', 'onchange', (e) => save({ autoUpdate: e.target.checked }));
      on('stOutBtn', 'onclick', async () => { if (!confirm('Sign out of the hub on this laptop?')) return; S.cfg = await call('auth:signout'); close(); showSignIn(); });
      on('stInvite', 'onclick', async () => {
        try { const r = await call('hub:request', { type: 'admin.invite' });
          body.querySelector('#stOut').innerHTML = `<p>Send this single-use code (valid 72 hours) to a teammate with the hub address:</p><pre>${esc(r.code)}</pre>`; } catch (e) { fail(e); }
      });
      on('stUsers', 'onclick', async () => {
        const out = body.querySelector('#stOut');
        const drawUsers = (users) => { out.innerHTML = users.map((u) => `<div class="agent-row"><span style="flex:1">${esc(u.name)} <span class="dim small">${esc(u.role)}${u.disabled ? ' · disabled' : ''}</span></span>${u.name !== S.me.name ? `<button data-uid="${u.id}" data-dis="${u.disabled ? '' : '1'}">${u.disabled ? 'Enable' : 'Disable'}</button>` : ''}</div>`).join(''); };
        try { drawUsers((await call('hub:request', { type: 'admin.users' })).users); } catch (e) { fail(e); }
        out.onclick = async (ev) => {
          const b = ev.target.closest('[data-uid]'); if (!b) return;
          try { drawUsers((await call('hub:request', { type: 'admin.disable', userId: b.dataset.uid, disabled: !!b.dataset.dis })).users); } catch (e) { fail(e); }
        };
      });
    };
    drawSettingsSection = (sec) => { if (body.isConnected) draw(sec); };
    box.querySelectorAll('.st-nav button').forEach((b) => b.onclick = () => draw(b.dataset.sec));
    draw(sections.some(([id]) => id === section) ? section : 'general');
  });
  return close;
}
$('tbSettings').onclick = () => openSettings();

// ---------------------------------------------------------------- command palette (Ctrl+Shift+P)
async function commandPalette() {
  const cmds = [
    ['Go to file…', 'Ctrl P', () => quickOpen()],
    ['Settings', 'Ctrl ,', () => openSettings()],
    ['Check for updates', '', () => openSettings('updates').then(() => call('update:check').catch(() => {}))],
    ['Team map', 'Ctrl M', () => activate(null)],
    ['Toggle terminal', 'Ctrl J', () => $('bottom').classList.toggle('min')],
    ['Toggle sidebar', 'Ctrl B', () => togglePanel('sidebar')],
    ['Toggle team panel', 'Ctrl Alt B', () => togglePanel('team')],
    ['Explorer', 'Ctrl ⇧ E', () => showView('files')],
    ['Search in files', 'Ctrl ⇧ F', () => showView('search')],
    ['Source control', 'Ctrl ⇧ G', () => showView('git')],
    ['Run an agent', '', () => { setPanel('team', true); selectTeamTab('session'); $('prompt').focus(); }],
    ['Agents', 'Alt 3', () => { setPanel('team', true); selectTeamTab('runs'); }],
    ['Approvals', 'Alt 4', () => { setPanel('team', true); selectTeamTab('approvals'); }],
    ['Deploys', 'Alt 2', () => { setPanel('team', true); selectTeamTab('deploys'); }],
    ['Pull latest dev', '', () => $('repoPullBtn').disabled ? toast('Nothing to pull right now', '', 2500) : $('repoPullBtn').click()],
    ['Open another folder…', '', () => showWelcome()],
    ['Switch to solid surfaces', '', () => call('config:set', { surface: S.cfg?.surface === 'solid' ? 'glass' : 'solid' }).then((c) => { S.cfg = c; applyAppearance(c); })],
    ['Reload window', '', () => location.reload()],
  ];
  let sel = 0;
  const close = modal('<input id="cpIn" placeholder="Type a command or a file name"><div id="cpList"></div>', (box) => {
    box.classList.add('palette');
    const i = box.querySelector('#cpIn'), list = box.querySelector('#cpList');
    const fuzzy = (txt, q) => { let k = 0; for (const ch of txt.toLowerCase()) if (ch === q[k]) k++; return k === q.length; };
    const match = () => { const q = i.value.toLowerCase().trim(); return cmds.filter(([n]) => fuzzy(n, q)).slice(0, 14); };
    const draw = () => {
      const m = match(); sel = Math.max(0, Math.min(sel, m.length - 1));
      list.innerHTML = m.length ? m.map(([n, k], j) => `<div class="qo cp-item ${j === sel ? 'sel' : ''}" data-j="${j}"><span class="cp-ic">›</span>${esc(n)}${k ? `<span class="cp-kind"><kbd>${esc(k)}</kbd></span>` : ''}</div>`).join('')
        : `<div class="cp-empty">No command matches. Press Enter to search files for "${esc(i.value)}".</div>`;
      return m;
    };
    const runCmd = (m) => { close(); try { m[2](); } catch (e) { fail(e); } };
    i.oninput = () => { sel = 0; draw(); };
    i.onkeydown = (e) => {
      const m = match();
      if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, m.length - 1); e.preventDefault(); }
      if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); e.preventDefault(); }
      if (e.key === 'Enter') { if (m[sel]) runCmd(m[sel]); else { close(); quickOpen(); } return; }
      if (e.key === 'Escape') { close(); return; }
      draw();
    };
    list.onclick = (e) => { const j = e.target.closest('[data-j]')?.dataset.j; if (j != null) runCmd(match()[+j]); };
    draw(); i.focus();
  });
}
$('tbCmd').onclick = () => commandPalette();
// ---------------------------------------------------------------- live timers (1 s tick without DOM teardown)
setInterval(() => {
  const now = Date.now();
  for (const node of document.querySelectorAll('[data-elapsed]')) {
    node.textContent = formatElapsed(+node.dataset.elapsed, now);
  }
  for (const node of document.querySelectorAll('[data-ago]')) {
    node.textContent = agoVerbose(+node.dataset.ago, now);
  }
  if (S.repo || (S.autoPulledAt && now - S.autoPulledAt < 25000)) {
    renderRepoStrip();
  }
}, 1000);

window.__tide = { S, openFile, editor, activate, tabById, monaco, canPull: (files) => checkCanPull(S.tabs, files), openRunChat, teamMap }; // inspection handle for the e2e test
boot().catch(fail);
