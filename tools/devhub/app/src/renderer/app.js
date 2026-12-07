// ZENRES Development Hub renderer: editor, side views, terminal and the team panel.
import * as monaco from 'monaco-editor';
import * as Y from 'yjs';
import { MonacoBinding } from 'y-monaco';
import '@fontsource/michroma/index.css';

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
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const b64 = { enc: (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); },
              dec: (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)) };
const PALETTE = ['#ff8a8a', '#7fd99a', '#8aa4ff', '#f5c86a', '#c79bff', '#6fd6d6', '#ffad6b', '#ff8ccf', '#a3e635', '#f472b6', '#60a5fa', '#e2b07a'];
// Each person has a usual colour (from their name); among the people online, no two share one.
const hashIdx = (name) => { let h = 0x811c9dc5; for (const c of String(name)) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h % PALETTE.length; };
let colorMap = new Map();
function recolor(names) { // returns true when someone's colour changed
  const before = JSON.stringify([...colorMap]);
  colorMap = new Map(); const used = new Set();
  for (const n of [...new Set(names)].sort()) {
    let i = hashIdx(n);
    while (used.has(i) && used.size < PALETTE.length) i = (i + 1) % PALETTE.length;
    used.add(i); colorMap.set(n, PALETTE[i]);
  }
  return JSON.stringify([...colorMap]) !== before;
}
const colorOf = (name) => colorMap.get(name) || PALETTE[hashIdx(name)];
const ago = (t) => { const s = (Date.now() - t) / 1000; return s < 60 ? 'now' : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`; };
const time = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
function el(html) { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }

// ---------------------------------------------------------------- state
const S = {
  cfg: null, info: null, conn: 'offline', hub: null, me: null,
  users: [], sessions: [], sid: localStorage.getItem('sid'), runs: [], localRuns: [], notes: [], approvals: [],
  events: {}, agents: [], tabs: [], active: null, expanded: new Set(JSON.parse(localStorage.getItem('expanded') || '[]')),
  watching: new Set(), view: 'files', teamTab: 'session',
};

// ---------------------------------------------------------------- toasts, modals
function toast(text, kind = '', ms = 4500) {
  const t = el(`<div class="toast ${kind}"></div>`); t.textContent = text;
  $('toasts').append(t); setTimeout(() => t.remove(), ms);
}
const fail = (e) => toast(e.message || String(e), 'bad', 7000);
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
async function boot() {
  S.cfg = await call('config:get');
  S.agents = await call('agents:list');
  if (!S.cfg.signedIn) return showSignIn();
  showWelcome();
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
  $('tbProject').textContent = info.project;
  document.title = `${info.name} — ZENRES Development Hub`;
  if (!info.repo) toast('This folder is not a git repository. Editing works, but agents need git.', 'warn', 8000);
  await renderTree(); refreshGit();
  $('sbLeft').textContent = info.root;
}
api.on('ws:opened', opened);

// ---------------------------------------------------------------- hub connection and messages
api.on('hub:status', (s) => {
  S.conn = s;
  const c = $('tbConn'); c.textContent = s; c.className = 'conn ' + (s === 'connected' ? 'on' : /unauth|error/.test(s) ? 'bad' : '');
  if (s === 'unauthorized') showSignIn('The hub rejected your token. Ask an admin for a new invite or token.');
});
api.on('hub:msg', onHub);
api.on('runs:changed', (runs) => { S.localRuns = runs; renderRuns(); });
api.on('run:file', onRunFile);

function onHub(m) {
  switch (m.type) {
    case 'state':
      S.me = m.you; S.users = m.users; recolor([...m.users.map((u) => u.name), ...m.runs.map((r) => r.user)]); S.sessions = m.sessions; S.runs = m.runs; S.notes = m.notes; S.approvals = m.approvals;
      if (!S.sessions.some((s) => s.id === S.sid)) S.sid = S.sessions[0]?.id;
      renderUsers(); renderSessions(); renderRuns(); renderApprovals(); renderNotes(); openSession(S.sid);
      for (const t of S.tabs) if (t.kind === 'file') coeditStart(t); // (re)join live editing after (re)connect
      sendPresence();
      break;
    case 'presence': {
      S.users = m.users;
      const changed = recolor([...m.users.map((u) => u.name), ...S.runs.map((r) => r.user)]);
      renderUsers(); renderTreePresence();
      if (changed) { renderRuns(); if (S.sid) renderFeed(); }
      break;
    }
    case 'sessions': S.sessions = m.sessions; renderSessions(); break;
    case 'session.created': S.sid = m.sid; renderSessions(); openSession(m.sid); break;
    case 'session.history': S.events[m.sid] = m.events; if (m.sid === S.sid) renderFeed(); break;
    case 'event': (S.events[m.sid] ||= []).push(m.ev); if (m.sid === S.sid) appendEvent(m.ev, true); break;
    case 'runs': S.runs = m.runs; renderRuns(); break;
    case 'approvals': S.approvals = m.approvals; renderApprovals(); renderFeed(); break;
    case 'notes': S.notes = m.notes; renderNotes(); break;
    case 'approval.result': toast(`Your ${m.kind} request was ${m.status} by ${m.by}`, m.status === 'approved' ? 'ok' : 'warn'); break;
    case 'handoff': toast(`${m.from} handed off to you: ${m.title}`, 'ok', 9000); break;
    case 'collision':
      for (const h of m.hits) toast(m.reason === 'agent' ? `${m.by}'s agent is editing ${h.file}, which ${h.by === S.me?.name + ' (editing)' ? 'you have open' : h.by + ' touches'}` : `Heads up: ${h.by} is touching ${h.file}`, 'warn', 9000);
      break;
    case 'run.stop': break; // handled by the engine
    case 'run.file': onRunFile(m); break;
    case 'cursor': onRemoteCursor(m); break;
    case 'y.state': coeditState(m); break;
    case 'y.update': coeditUpdate(m); break;
    case 'error': if (!m.reqId) toast(m.message, 'bad'); break;
  }
}

function renderUsers() {
  $('tbUsers').innerHTML = S.users.map((u) => `<span class="avatar" style="background:${colorOf(u.name)}" title="${esc(u.name)} on ${esc(u.machine)}${u.file ? ' · ' + esc(u.file) : ''}">${esc(u.name)}${u.file ? ' · ' + esc(u.file.split('/').pop()) : ''}</span>`).join('');
}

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
    const agents = S.runs.filter((r) => r.status === 'running' && r.touched.includes(p)).map((r) => `<span title="${esc(r.user)}'s ${esc(r.agent)} agent" style="font-size:10px">🤖</span>`);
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
document.querySelectorAll('#activity button').forEach((b) => b.onclick = () => {
  S.view = b.dataset.view;
  document.querySelectorAll('#activity button').forEach((x) => x.classList.toggle('active', x === b));
  for (const v of ['files', 'search', 'git']) $(`view-${v}`).hidden = v !== S.view;
  if (S.view === 'git') refreshGit();
  if (S.view === 'search') $('searchQ').focus();
});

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
    if (act === 'discard' && confirm(`Discard your changes to ${p}?`)) await call('git:discard', [p]);
    refreshGit();
  } catch (err) { fail(err); }
};
$('commitBtn').onclick = () => { const m = $('commitMsg').value.trim(); if (!m) return toast('Write a commit message', 'warn'); call('git:commit', m).then(() => { $('commitMsg').value = ''; refreshGit(); toast('Committed', 'ok'); }).catch(fail); };
$('gitBranch').onchange = async (e) => {
  let b = e.target.value, create = false;
  if (b === '__new') { b = await ask('New branch name'); create = true; if (!b) return refreshGit(); }
  call('git:checkout', { branch: b, create }).then(() => { refreshGit(); renderTree(); }).catch((err) => { fail(err); refreshGit(); });
};
$('gitPull').onclick = () => call('git:pull').then(() => { toast('Pulled', 'ok'); refreshGit(); }).catch(fail);
$('gitPush').onclick = () => call('git:push').then(() => { toast('Pushed', 'ok'); refreshGit(); }).catch(fail);
$('gitRefresh').onclick = refreshGit;

// ---------------------------------------------------------------- editor + tabs
monaco.editor.defineTheme('tide', { base: 'vs-dark', inherit: true, rules: [], colors: { 'editor.background': '#0c0c0e', 'editorGutter.background': '#0c0c0e' } });
const editor = monaco.editor.create($('editorHost'), { theme: 'tide', automaticLayout: true, fontSize: 13, minimap: { enabled: true }, model: null, fontFamily: 'JetBrains Mono, ui-monospace, monospace', smoothScrolling: true, tabSize: 2 });
const diffEditor = monaco.editor.createDiffEditor($('diffHost'), { theme: 'tide', automaticLayout: true, readOnly: true, renderSideBySide: true, originalEditable: false });
const tabById = (id) => S.tabs.find((t) => t.id === id);

async function openFile(path, line) {
  let t = S.tabs.find((x) => x.kind === 'file' && x.path === path);
  if (!t) {
    let text; try { text = await call('fs:read', path); } catch (e) { return fail(e); }
    const model = monaco.editor.createModel(text, undefined, monaco.Uri.file('/' + path));
    t = { id: 'f:' + path, kind: 'file', path, title: path.split('/').pop(), model, saved: text, dirty: false, viewState: null, decos: new Map() };
    model.onDidChangeContent(() => { const d = model.getValue() !== t.saved; if (d !== t.dirty) { t.dirty = d; renderTabs(); } if (S.cfg.autosave) scheduleSave(t); });
    S.tabs.push(t);
    coeditStart(t);
  }
  activate(t.id);
  if (line) { editor.revealLineInCenter(line); editor.setPosition({ lineNumber: line, column: 1 }); editor.focus(); }
}
function openDiff({ title, path, original, modified, id, live }) {
  id ||= 'd:' + title;
  let t = tabById(id);
  if (!t) {
    const lang = monaco.Uri.file('/' + (path || title));
    t = { id, kind: 'diff', title, path, live,
      original: monaco.editor.createModel(original, undefined, lang.with({ scheme: 'orig', query: id })),
      modified: monaco.editor.createModel(modified, undefined, lang.with({ scheme: 'mod', query: id })) };
    S.tabs.push(t);
  } else { if (t.original.getValue() !== original) t.original.setValue(original); if (t.modified.getValue() !== modified) t.modified.setValue(modified); }
  activate(t.id);
  return t;
}
function activate(id) {
  const prev = tabById(S.active);
  if (prev?.kind === 'file') prev.viewState = editor.saveViewState();
  S.active = id;
  const t = tabById(id);
  $('emptyEditor').hidden = !!t;
  $('editorHost').hidden = t?.kind !== 'file';
  $('diffHost').hidden = t?.kind !== 'diff';
  if (t?.kind === 'file') { editor.setModel(t.model); if (t.viewState) editor.restoreViewState(t.viewState); editor.focus(); }
  if (t?.kind === 'diff') diffEditor.setModel({ original: t.original, modified: t.modified });
  renderBanner(); renderTabs(); sendPresence();
  for (const row of $('tree').children) row.classList.toggle('active', t?.path === row.dataset.path && t?.kind === 'file');
}
function renderTabs() {
  $('tabs').innerHTML = S.tabs.map((t) => `<div class="tab ${t.id === S.active ? 'active' : ''}" data-id="${esc(t.id)}" title="${esc(t.path || t.title)}">
    ${t.kind === 'diff' ? '<span class="dim">⇄</span>' : ''}${esc(t.title)}${t.yd?.bound ? ' <span class="live" title="Live: shared with teammates who have this file open">●</span>' : ''}
    ${t.dirty ? '<span class="dirty">●</span>' : ''}<span class="x" data-close="1">✕</span></div>`).join('');
}
$('tabs').onclick = (e) => { const tab = e.target.closest('.tab'); if (!tab) return; e.target.dataset.close ? closeTab(tab.dataset.id) : activate(tab.dataset.id); };
$('tabs').onauxclick = (e) => { const tab = e.target.closest('.tab'); if (tab && e.button === 1) closeTab(tab.dataset.id); };
async function closeTab(id) {
  const t = tabById(id); if (!t) return;
  if (t.kind === 'file' && t.dirty && !S.cfg.autosave && !confirm(`${t.path} has unsaved changes. Close anyway?`)) return;
  if (t.kind === 'file') { if (t.dirty && S.cfg.autosave) await save(t); coeditStop(t); t.model.dispose(); }
  if (t.kind === 'diff') { if (S.active === id) diffEditor.setModel(null); t.original.dispose(); t.modified.dispose(); }
  const i = S.tabs.indexOf(t); S.tabs.splice(i, 1);
  if (S.active === id) { S.active = null; const n = S.tabs[i] || S.tabs[i - 1]; n ? activate(n.id) : activate(null); }
  renderTabs();
}
async function save(t) {
  if (t.kind !== 'file') return;
  const v = t.model.getValue();
  try { await call('fs:write', { path: t.path, content: v }); t.saved = v; t.dirty = false; renderTabs(); } catch (e) { fail(e); }
}
const saveTimers = new Map();
function scheduleSave(t) { clearTimeout(saveTimers.get(t.id)); saveTimers.set(t.id, setTimeout(() => t.dirty && S.tabs.includes(t) && save(t), 900)); }
function renderBanner() {
  const t = tabById(S.active); const b = $('banner');
  if (t?.kind === 'file' && t.yd?.differs) {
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
  Y.applyUpdate(doc, b64.dec(m.update), 'remote');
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
  const cls = 'rc-' + m.from.replace(/[^a-z0-9]/gi, '') + colorOf(m.name).slice(1); // colour in the name: restyles if it changes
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
  const r = S.runs.find((x) => x.id === m.runId);
  const t = tabById(id);
  if (!S.watching.has(m.runId) && !t) return; // only runs you chose to watch open new tabs
  if (t && S.active !== id) { // update in the background, keep focus where it is
    if (t.original.getValue() !== m.base) t.original.setValue(m.base);
    if (t.modified.getValue() !== m.content) t.modified.setValue(m.content);
    return;
  }
  openDiff({ id, title: `🤖 ${m.path.split('/').pop()}`, path: m.path, original: m.base, modified: m.content, live: `${r?.user || ''}'s ${r?.agent || 'agent'} editing ${m.path}` });
}

// ---------------------------------------------------------------- keyboard
window.addEventListener('keydown', (e) => {
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key === 's') { e.preventDefault(); const t = tabById(S.active); if (t) save(t).then(() => toast('Saved', 'ok', 1200)); }
  if (mod && e.key === 'p') { e.preventDefault(); quickOpen(); }
  if (mod && e.key === '`') { e.preventDefault(); $('bottom').classList.toggle('min'); $('termCmd').focus(); }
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
document.querySelectorAll('#teamTabs button').forEach((b) => b.onclick = () => {
  S.teamTab = b.dataset.tab;
  document.querySelectorAll('#teamTabs button').forEach((x) => x.classList.toggle('active', x === b));
  for (const p of ['session', 'runs', 'approvals', 'memory']) $(`tab-${p}`).hidden = p !== S.teamTab;
});
function renderSessions() {
  $('sessionSel').innerHTML = S.sessions.map((s) => `<option value="${s.id}" ${s.id === S.sid ? 'selected' : ''}># ${esc(s.name)}</option>`).join('');
  $('agentSel').innerHTML = S.agents.map((a) => `<option value="${esc(a.id)}" ${a.installed ? '' : 'disabled'}>${esc(a.label)}${a.installed ? '' : ` (${esc(a.command)} not installed)`}</option>`).join('');
  const s = S.sessions.find((x) => x.id === S.sid);
  $('runHint').textContent = s ? [s.policy.approveStart && 'start needs approval', s.policy.approveMerge && 'merge needs approval', s.policy.sandbox && 'sandboxed'].filter(Boolean).join(' · ') : '';
}
$('sessionSel').onchange = (e) => openSession(e.target.value);
$('sessionNew').onclick = async () => { const n = await ask('New session name', '', { placeholder: 'e.g. auth-refactor' }); if (n) call('hub:send', { type: 'session.create', name: n }); };
$('sessionPolicy').onclick = () => {
  const s = S.sessions.find((x) => x.id === S.sid); if (!s) return;
  const P = [['approveStart', 'A teammate approves before an agent starts'], ['approveMerge', "A teammate approves before an agent's branch is merged"],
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

// ---- feed
let lastOut = null;
function renderFeed() { $('feed').innerHTML = ''; lastOut = null; for (const ev of S.events[S.sid] || []) appendEvent(ev, false); $('feed').scrollTop = $('feed').scrollHeight; }
function appendEvent(ev, live) {
  const f = $('feed'); const stick = f.scrollHeight - f.scrollTop - f.clientHeight < 60;
  const who = (n) => `<span class="dot" style="background:${colorOf(n)}"></span><b>${esc(n)}</b>`;
  let node = null;
  if (ev.type === 'run.output') {
    if (!lastOut || lastOut.dataset.run !== ev.runId) { lastOut = el(`<div class="out" data-run="${esc(ev.runId)}"></div>`); f.append(lastOut); }
    const line = document.createElement('div'); line.className = 'k-' + ev.kind; line.textContent = (ev.kind === 'tool' ? '› ' : '') + ev.text; lastOut.append(line);
    if (lastOut.childNodes.length > 400) lastOut.firstChild.remove();
    lastOut.scrollTop = lastOut.scrollHeight;
  } else {
    lastOut = null;
    switch (ev.type) {
      case 'chat': node = el(`<div class="ev"><div class="meta">${who(ev.user)}<span>${time(ev.t)}</span></div><div></div></div>`); node.lastChild.textContent = ev.text; break;
      case 'run.start': node = el(`<div class="ev sys">▶ ${who(ev.user)} started <b>${esc(ev.agent)}</b>${ev.machine ? ` on ${esc(ev.machine)}` : ''}: <span style="color:var(--text)"></span></div>`); node.lastChild.textContent = ev.prompt.split('\n')[0].slice(0, 300); break;
      case 'run.status': node = el(`<div class="ev sys">■ ${esc(ev.user)}'s ${esc(ev.agent)} <span class="badge ${esc(ev.status)}">${esc(ev.status)}</span> ${ev.diffstat ? esc(ev.diffstat) : ''}</div>`); break;
      case 'approval.request': {
        const pending = S.approvals.some((a) => a.id === ev.approvalId);
        node = el(`<div class="card warn"><h4>Approval: ${esc(ev.kind)}</h4><div class="small"></div><div class="dim small">requested by ${esc(ev.user)}</div>${pending ? `<div class="acts"><button class="primary" data-appr="${ev.approvalId}" data-ok="1">Approve</button><button data-appr="${ev.approvalId}" data-ok="">Deny</button></div>` : ''}</div>`);
        node.querySelector('.small').textContent = ev.detail; break;
      }
      case 'approval.resolved': node = el(`<div class="ev sys">${ev.status === 'approved' ? '✔' : '✖'} ${esc(ev.kind)} ${esc(ev.status)} by ${esc(ev.user)}</div>`); break;
      case 'collision': node = el(`<div class="card warn small">⚠ ${esc(ev.user)}'s ${esc(ev.agent)} touched ${ev.hits.map((h) => `${esc(h.file)} (also ${esc(h.by)})`).join(', ')}</div>`); break;
      case 'handoff': node = el(`<div class="ev sys">⇢ ${who(ev.user)} handed off to <b>${esc(ev.to)}</b>: ${esc(ev.title)}</div>`); break;
      case 'note': node = el(`<div class="ev sys">✎ ${who(ev.user)} added memory: ${esc(ev.title)}</div>`); break;
      case 'policy': node = el(`<div class="ev sys">⛨ ${esc(ev.user)} changed the session rules</div>`); break;
      case 'run.stop.requested': node = el(`<div class="ev sys">${esc(ev.user)} asked to stop a ${esc(ev.agent)} run</div>`); break;
    }
    if (node) f.append(node);
  }
  if (stick || !live) f.scrollTop = f.scrollHeight;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-appr]'); if (!b) return;
  call('hub:request', { type: 'approval.resolve', approvalId: b.dataset.appr, approved: !!b.dataset.ok }).catch(fail);
});

// ---- composer
async function runAgent() {
  const prompt = $('prompt').value.trim(); if (!prompt) return;
  if (S.conn !== 'connected') return toast('Not connected to the hub', 'bad');
  $('runBtn').disabled = true;
  try { await call('run:start', { sid: S.sid, agentId: $('agentSel').value, prompt }); $('prompt').value = ''; }
  catch (e) { fail(e); } finally { $('runBtn').disabled = false; }
}
$('runBtn').onclick = runAgent;
$('prompt').onkeydown = (e) => { if (e.key === 'Enter' && e.ctrlKey) runAgent(); };
const sendChat = () => { const t = $('chatIn').value.trim(); if (!t) return; call('hub:send', { type: 'chat', sid: S.sid, text: t }); $('chatIn').value = ''; };
$('chatBtn').onclick = sendChat;
$('chatIn').onkeydown = (e) => e.key === 'Enter' && sendChat();
$('ctxPreview').onclick = async () => {
  try { const ctx = await call('run:context'); modal(`<h3>Context your agent will receive</h3><pre></pre>`, (box) => { box.querySelector('pre').textContent = ctx; }); } catch (e) { fail(e); }
};

// ---- runs
function renderRuns() {
  const mine = new Map(S.localRuns.map((r) => [r.id, r]));
  const active = S.runs.filter((r) => ['pending', 'running', 'awaiting-merge'].includes(r.status)).length;
  $('cntRuns').textContent = active || '';
  $('tab-runs').innerHTML = S.runs.map((r) => {
    const local = mine.get(r.id);
    const isMine = r.user === S.me?.name && local;
    const acts = [];
    if (['pending', 'running'].includes(r.status)) acts.push(`<button data-run="stop" data-id="${r.id}">Stop</button>`);
    if (r.status === 'running') acts.push(`<button data-run="watch" data-id="${r.id}">${S.watching.has(r.id) ? 'Stop watching' : 'Watch live'}</button>`);
    if (isMine && ['done', 'stopped', 'awaiting-merge', 'failed'].includes(r.status) && local.changed?.length) acts.push(`<button data-run="changes" data-id="${r.id}">Review changes</button>`);
    if (isMine && ['done', 'stopped'].includes(r.status) && local.changed?.length) acts.push(`<button class="primary" data-run="merge" data-id="${r.id}">Merge into my branch</button>`);
    if (isMine && ['done', 'stopped', 'failed'].includes(r.status)) acts.push(`<button class="danger" data-run="discard" data-id="${r.id}">Discard</button>`);
    return `<div class="card ${r.status === 'failed' ? 'bad' : ''}"><h4><span class="dot" style="background:${colorOf(r.user)}"></span>${esc(r.user)} · ${esc(r.agent)} <span class="badge ${esc(r.status)}">${esc(r.status)}</span><span class="dim small" style="margin-left:auto">${ago(r.started)}</span></h4>
      <div>${esc(r.prompt.split('\n')[0].slice(0, 240))}</div>
      ${r.branch ? `<div class="dim small">branch ${esc(r.branch)}</div>` : ''}
      ${r.touched.length ? `<div class="dim small">touched: ${r.touched.slice(0, 12).map(esc).join(', ')}${r.touched.length > 12 ? '…' : ''}</div>` : ''}
      ${r.summary ? `<div class="small" style="margin-top:4px">${esc(r.summary.slice(0, 400))}</div>` : ''}
      <div class="acts">${acts.join('')}</div></div>`;
  }).join('') || '<div class="pad dim">No agent runs yet. Start one from the Session tab.</div>';
  renderTreePresence();
}
$('tab-runs').onclick = async (e) => {
  const b = e.target.closest('[data-run]'); if (!b) return;
  const id = b.dataset.id;
  try {
    if (b.dataset.run === 'stop') { S.localRuns.some((r) => r.id === id) ? await call('run:stop', id) : await call('hub:send', { type: 'run.stop', runId: id }); }
    if (b.dataset.run === 'watch') {
      const on = !S.watching.has(id); on ? S.watching.add(id) : S.watching.delete(id);
      await call('hub:send', { type: 'run.watch', runId: id, on }); renderRuns();
      if (on) toast('Watching: files this agent edits will open as live diffs', 'ok');
    }
    if (b.dataset.run === 'changes') {
      const files = await call('run:changes', id);
      modal(`<h3>Changes from this run</h3>${files.map((f) => `<div class="qo" data-f="${esc(f.path)}"><span class="st st-${esc(f.status[0])}">${esc(f.status[0])}</span> ${esc(f.path)}</div>`).join('')}`, (box, close) => {
        box.onclick = async (ev) => { const p = ev.target.closest('.qo')?.dataset.f; if (!p) return; close(); const { base, head } = await call('run:fileAt', { runId: id, path: p }); openDiff({ title: `${p.split('/').pop()} (agent)`, path: p, original: base, modified: head }); };
      });
    }
    if (b.dataset.run === 'merge') { b.disabled = true; const ok = await call('run:merge', id); if (ok) { toast('Merged', 'ok'); refreshGit(); renderTree(); } }
    if (b.dataset.run === 'discard' && confirm('Delete this run\'s branch and worktree?')) await call('run:discard', id);
  } catch (err) { fail(err); renderRuns(); }
};

// ---- approvals
function renderApprovals() {
  $('cntAppr').textContent = S.approvals.length || '';
  $('tab-approvals').innerHTML = S.approvals.map((a) => `<div class="card warn"><h4>${esc(a.kind)} <span class="dim small" style="margin-left:auto">${ago(a.created)}</span></h4>
    <div class="small" style="white-space:pre-wrap">${esc(a.detail)}</div><div class="dim small">requested by ${esc(a.requested_by)}</div>
    <div class="acts"><button class="primary" data-appr="${a.id}" data-ok="1">Approve</button><button data-appr="${a.id}" data-ok="">Deny</button></div></div>`).join('')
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
    if (b.dataset.note === 'agent') { document.querySelector('#teamTabs [data-tab=session]').click(); $('prompt').value = `Handoff from ${n.author}: ${n.title}\n\n${n.body}`; $('prompt').focus(); }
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

// ---------------------------------------------------------------- settings
$('tbSettings').onclick = async () => {
  S.cfg = await call('config:get');
  const isAdmin = S.me?.role === 'admin';
  modal(`<h3>Settings</h3>
    <div>Signed in to <b>${esc(S.cfg.hubUrl)}</b>${S.me ? ` as <b>${esc(S.me.name)}</b> (${esc(S.me.role)})` : ''}</div>
    <label class="chk"><input type="checkbox" id="stAuto" ${S.cfg.autosave ? 'checked' : ''}> Autosave (keeps your disk in sync with live edits)</label>
    <h3>Agents on this laptop</h3>
    ${S.agents.map((a) => `<div class="small">${a.installed ? '✔' : '✖'} ${esc(a.label)} <span class="dim">(${esc(a.command)})</span></div>`).join('')}
    <p class="dim small">Sign in to each CLI once in a normal terminal (claude, codex, agy) with your own plan. Add other CLI agents below as JSON, e.g. [{"id":"aider","label":"Aider","command":"aider","args":["--yes","--message","{prompt}"]}]</p>
    <textarea id="stAgents" rows="4">${esc(JSON.stringify(S.cfg.customAgents || [], null, 1))}</textarea>
    ${isAdmin ? '<h3>Team</h3><div class="row"><button id="stInvite">Create invite code</button><button id="stUsers">Manage people</button></div><div id="stOut"></div>' : ''}
    <div class="row"><button class="primary" id="stSave">Save</button><button id="stFolder">Open another folder</button><button class="danger" id="stOutBtn">Sign out</button></div>`, (box, close) => {
    box.querySelector('#stSave').onclick = async () => {
      let custom; try { custom = JSON.parse(box.querySelector('#stAgents').value || '[]'); if (!Array.isArray(custom)) throw new Error(); } catch { return toast('Custom agents must be a JSON list', 'bad'); }
      S.cfg = await call('config:set', { autosave: box.querySelector('#stAuto').checked, customAgents: custom });
      S.agents = await call('agents:list'); renderSessions(); close();
    };
    box.querySelector('#stFolder').onclick = () => { close(); showWelcome(); };
    box.querySelector('#stOutBtn').onclick = async () => { if (!confirm('Sign out of the hub on this laptop?')) return; S.cfg = await call('auth:signout'); close(); showSignIn(); };
    if (isAdmin) {
      box.querySelector('#stInvite').onclick = async () => {
        try { const r = await call('hub:request', { type: 'admin.invite' });
          box.querySelector('#stOut').innerHTML = `<p>Send this single-use code (valid 72 hours) to a teammate with the hub address:</p><pre>${esc(r.code)}</pre>`; } catch (e) { fail(e); }
      };
      box.querySelector('#stUsers').onclick = async () => {
        const draw = (users) => { box.querySelector('#stOut').innerHTML = users.map((u) => `<div class="row small"><span style="flex:1">${esc(u.name)} · ${esc(u.role)}${u.disabled ? ' · disabled' : ''}</span>${u.name !== S.me.name ? `<button data-uid="${u.id}" data-dis="${u.disabled ? '' : '1'}">${u.disabled ? 'Enable' : 'Disable'}</button>` : ''}</div>`).join(''); };
        try { draw((await call('hub:request', { type: 'admin.users' })).users); } catch (e) { fail(e); }
        box.querySelector('#stOut').onclick = async (ev) => {
          const b = ev.target.closest('[data-uid]'); if (!b) return;
          try { draw((await call('hub:request', { type: 'admin.disable', userId: b.dataset.uid, disabled: !!b.dataset.dis })).users); } catch (e) { fail(e); }
        };
      };
    }
  });
};

window.__tide = { S, openFile, editor, activate, tabById, monaco }; // inspection handle for the e2e test
boot().catch(fail);
