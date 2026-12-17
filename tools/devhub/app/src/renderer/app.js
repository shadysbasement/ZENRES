// Podspace renderer: editor, side views, terminal, live repo/deploy sync and team panel.
import * as monaco from 'monaco-editor';
import * as Y from 'yjs';
import { MonacoBinding } from 'y-monaco';
import '@fontsource-variable/geist/index.css';
import '@fontsource-variable/geist-mono/index.css';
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
import { createAttachTray, handledDrops } from './attach-ui.js';
import { createOverview } from './overview.js';
import { createTeamMap } from './team-map.js';
import { THEMES, themeById, monacoTheme } from './themes.js';
import { createBackground, snapshot } from './backgrounds.js';
import {
  ic, avatarHtml, avatarSvg, fileIcon, IMAGE_EXT, showToast, onNotify, notifications, markRead, clearNotifications,
  menu, closeMenu, modal as uiModal, closeModal, confirmDialog, emptyState, splitter, fuzzy, tour, confetti, pixelMark,
} from './ui.js';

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
function toast(text, kind = '', ms = 4500, { agent = '', user = '', action = null, remember } = {}) {
  const iconHtml = agent ? agentLogoHtml(agent, { label: agentDisplayName(agent, S.agents), user, userColor: user ? colorOf(user) : '', size: 18, ringBg: '#17171b' }) : '';
  return showToast(text, kind, ms, { iconHtml, action, remember: remember ?? kind !== '' });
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

const modal = (html, onMount, opts) => uiModal(html, onMount, opts);
function ask(title, value = '', { multiline = false, placeholder = '' } = {}) {
  return new Promise((resolve) => {
    const close = modal(`<h3>${esc(title)}</h3>${multiline ? `<textarea rows="6" id="askIn" placeholder="${esc(placeholder)}"></textarea>` : `<input id="askIn" placeholder="${esc(placeholder)}">`}
      <div class="row"><button id="askNo">Cancel</button><button class="primary" id="askOk">OK</button></div>`, (box) => {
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
const ACCENTS = ['ice', 'violet', 'mint', 'rose'];
// Podspace 1.3 is monochrome: the accent setting is kept for old configs but no longer changes colours.
const systemDark = matchMedia('(prefers-color-scheme: dark)');
// The theme in effect: "system" follows the desktop between Podspace (dark) and Paper (light).
const activeTheme = (cfg = S.cfg) => {
  const id = cfg?.theme || 'dark';
  return themeById(id === 'system' ? (systemDark.matches ? 'dark' : 'light') : id);
};
const isLight = (cfg = S.cfg) => !!activeTheme(cfg).light;
const background = createBackground($('ambient'));
// Share one still across all banners. The animated canvas stays behind the app.
let bannerScene;
function setBanner(scene) {
  if (bannerScene === scene) return;
  bannerScene = scene;
  const style = document.body.style;
  if (!scene || scene === 'ember') {
    style.removeProperty('--banner-art');
    return;
  }
  const frame = document.createElement('canvas');
  frame.width = 1350;
  frame.height = 450;
  snapshot(scene, frame);
  style.setProperty('--banner-art', `url("${frame.toDataURL('image/webp', 0.92)}")`);
}
let themeVarKeys = [];
const motionOff = (cfg = S.cfg) => !!cfg?.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
function applyAppearance(cfg) {
  const b = document.body.classList, t = activeTheme(cfg);
  b.toggle('solid', cfg?.surface === 'solid');
  b.toggle('glass', cfg?.surface !== 'solid');
  b.toggle('calm', !!cfg?.reduceMotion);
  b.toggle('light', !!t.light);
  b.toggle('see-through', !!S.appInfo?.seeThrough);
  for (const a of ACCENTS) b.toggle(`accent-${a}`, a !== 'ice' && cfg?.accent === a);
  // Themed looks set their colours as variables on <body>; the plain ones use the stylesheet.
  for (const k of themeVarKeys) document.body.style.removeProperty(k);
  const vars = t.vars ? { ...t.vars, ...(cfg?.surface === 'solid' && { '--surface': t.vars['--surface-solid'] }) } : null;
  themeVarKeys = vars ? Object.keys(vars) : [];
  for (const k of themeVarKeys) document.body.style.setProperty(k, vars[k]);
  for (const x of THEMES) b.toggle(`theme-${x.id}`, x.id === t.id);
  b.toggle('themed', !!t.vars);
  b.toggle('has-scene', !!t.scene);
  setBanner(t.scene);
  background.set(S.appInfo?.seeThrough ? null : t.scene, { animated: cfg?.animatedBg !== false && !motionOff(cfg) });
  localStorage.setItem('reduceMotion', cfg?.reduceMotion ? '1' : '0');
  localStorage.setItem('theme', cfg?.theme || 'dark');
  localStorage.setItem('themeId', t.id);
  localStorage.setItem('themeLight', t.light ? '1' : '0');
  localStorage.setItem('themeVars', vars ? JSON.stringify(vars) : '');
  localStorage.setItem('accent', cfg?.accent || 'ice');
  if (typeof applyEditorPrefs === 'function') applyEditorPrefs();
  $('sbTheme').innerHTML = ic(isLight(cfg) ? 'sun' : 'moon');
}
systemDark.addEventListener('change', () => S.cfg?.theme === 'system' && applyAppearance(S.cfg));
// Pause decorative motion while the window is in the background.
const setIdle = () => document.body.classList.toggle('idle', document.hidden || !document.hasFocus());
addEventListener('blur', setIdle); addEventListener('focus', setIdle); document.addEventListener('visibilitychange', setIdle);
// View transitions between whole screens, when the browser has them.
// Screen changes run synchronously (callers wire up the new DOM right after), then fade the result in.
const transition = (fn) => {
  const r = fn();
  if (!motionOff()) {
    const target = !$('screen').hidden ? $('screen') : $('body');
    target.animate([{ opacity: 0, transform: 'scale(.988)' }, { opacity: 1, transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  return r;
};
async function boot() {
  bootStep('Loading editor', 45);
  renderRepoStrip();
  renderLiveNow();
  renderDeploys();
  S.appInfo = await call('app:info').catch(() => null);
  S.cfg = await call('config:get');
  applyAppearance(S.cfg);
  bootStep('Finding your agents', 70);
  S.agents = await call('agents:list');
  renderAgentPicker();
  S.update = await call('update:state').catch(() => null);
  renderUpdateBadge();
  renderStatusBar();
  call('win:state').then(onWinState).catch(() => {});
  bootStep('Almost there', 92);
  if (!S.cfg.signedIn) showSignIn();
  else {
    showHome();
    // Reopen the last project straight away; Home stays one click away for switching.
    const requested = sessionStorage.getItem('openFolder') || await call('ws:initial');
    sessionStorage.removeItem('openFolder');
    const last = requested || (localStorage.getItem('autoOpenLast') !== '0' && S.cfg.recent?.[0]);
    if (last) {
      bootStep('Opening ' + last.split('/').pop(), 96);
      await call('ws:open', last).then(opened).catch(fail);
    }
  }
  window.__bootDone?.();
  setTimeout(afterBoot, 1550);
}
// First start on 1.0: a short tour. After an update: what changed.
function afterBoot() {
  const v = S.appInfo?.version || '';
  const seen = localStorage.getItem('lastVersion');
  localStorage.setItem('lastVersion', v);
  if (!S.info || !$('modal').hidden || !$('screen').hidden) return;
  if (!localStorage.getItem('tour.v1')) startTour();
  else if (seen && seen !== v) showWhatsNew();
}
function showSignIn(err = '') {
  return showSignInV1(err);
}
function showWelcome() { return showHome(); }
// ---- sign in (1.0): hero on the left, two clear steps on the right
function setScreen(on) { $('screen').hidden = !on; document.body.classList.toggle('screen-on', on); }
function showSignInV1(err = '') {
  const s = $('screen');
  const mode = localStorage.getItem('signinMode') || 'inv';
  transition(() => {
    setScreen(true);
    s.innerHTML = `<div class="si">
      <section class="si-hero">
        ${pixelMark('pixmark')}
        <h1>One workspace.<br><em>Your whole team.</em></h1>
        <p>Write code together, give your agents a task, and review their changes before you ship.</p>
        <div class="si-scene" aria-hidden="true"></div>
        <div class="si-foot">${ic('shield')} Your AI tools stay signed in on this laptop with your own plan. The hub never sees those logins.</div>
      </section>
      <section class="si-form">
        <h2>Sign in to your team</h2>
        <p>Enter your hub address and an invite code or access token.</p>
        <div class="field"><label for="siHub">Hub address <span id="siProbe"></span></label>
          <div class="inp">${ic('server')}<input id="siHub" placeholder="hub.yourteam.com" value="${esc(S.cfg?.hubUrl || '')}" spellcheck="false" autocomplete="off"></div></div>
        <div class="seg" role="tablist"><button id="siModeInv" class="${mode === 'inv' ? 'active' : ''}" role="tab">Invite code</button><button id="siModeTok" class="${mode === 'tok' ? 'active' : ''}" role="tab">Access token</button></div>
        <div id="siInv" ${mode === 'inv' ? '' : 'hidden'} style="display:flex;flex-direction:column;gap:12px">
          <div class="field"><label for="siName">Your name</label><div class="inp">${ic('user')}<input id="siName" placeholder="letters, digits, - _ ." value="${esc(S.cfg?.name || '')}" spellcheck="false" autocomplete="off"></div></div>
          <div class="field"><label for="siCode">Invite code</label><div class="inp">${ic('ticket')}<input id="siCode" placeholder="from your admin" spellcheck="false" autocomplete="off"></div><span class="help">Codes work once and expire after 72 hours.</span></div>
        </div>
        <div id="siTok" ${mode === 'tok' ? '' : 'hidden'}>
          <div class="field"><label for="siToken">Access token</label><div class="inp">${ic('key')}<input id="siToken" type="password" placeholder="tide_…" spellcheck="false" autocomplete="off"><button class="icon reveal" id="siReveal" title="Show token" type="button">${ic('eye')}</button></div></div>
        </div>
        <div class="si-err" id="siErr">${esc(err)}</div>
        <button class="primary lg" id="siGo">Connect</button>
        <div class="si-note">${ic('info')}<span>Your hub address and access token are saved locally on this laptop.</span></div>
      </section></div>`;
  });
  const q = (id) => s.querySelector('#' + id);
  let m = mode;
  const setMode = (x) => { m = x; localStorage.setItem('signinMode', x); q('siInv').hidden = x !== 'inv'; q('siTok').hidden = x !== 'tok'; q('siModeInv').classList.toggle('active', x === 'inv'); q('siModeTok').classList.toggle('active', x === 'tok'); (x === 'inv' ? q('siName') : q('siToken')).focus(); };
  q('siModeInv').onclick = () => setMode('inv');
  q('siModeTok').onclick = () => setMode('tok');
  q('siReveal').onclick = () => { const t = q('siToken'); t.type = t.type === 'password' ? 'text' : 'password'; q('siReveal').innerHTML = ic(t.type === 'password' ? 'eye' : 'eyeOff'); };
  // Check the hub address as it is typed, so a typo shows up before Connect.
  let probeTimer;
  const probe = () => {
    clearTimeout(probeTimer);
    const v = q('siHub').value.trim(), out = q('siProbe');
    if (!v) { out.innerHTML = ''; return; }
    out.innerHTML = '<span class="wait">checking…</span>';
    probeTimer = setTimeout(async () => {
      try { await call('auth:probe', v); if (q('siHub')?.value.trim() === v) out.innerHTML = `<span class="ok">● reachable</span>`; }
      catch (e) { if (q('siHub')?.value.trim() === v) out.innerHTML = `<span class="bad">● ${esc(e.message)}</span>`; }
    }, 500);
  };
  q('siHub').oninput = probe; if (q('siHub').value) probe();
  const go = async () => {
    const btn = q('siGo'); btn.classList.add('busy'); q('siErr').textContent = '';
    try {
      S.cfg = m === 'inv'
        ? await call('auth:join', { hubUrl: q('siHub').value, code: q('siCode').value, name: q('siName').value })
        : await call('auth:token', { hubUrl: q('siHub').value, token: q('siToken').value });
      toast(`Signed in${S.cfg.name ? ` as ${S.cfg.name}` : ''}`, 'ok', 3000);
      if (S.info) { overview.load(); transition(() => setScreen(false)); }
      else {
        showHome();
        const dir = sessionStorage.getItem('openFolder') || await call('ws:initial');
        sessionStorage.removeItem('openFolder');
        if (dir) await openRecent(dir);
      }
    } catch (e) { q('siErr').textContent = e.message; btn.classList.remove('busy'); }
  };
  q('siGo').onclick = go;
  s.querySelectorAll('.si-form input').forEach((i) => { i.onkeydown = (e) => { if (e.key === 'Enter') go(); }; });
  setTimeout(() => (S.cfg?.hubUrl ? (mode === 'inv' ? q('siName') : q('siToken')) : q('siHub')).focus(), 60);
}

// ---- home: greeting, recent projects, what's new
const recentMeta = () => { try { return JSON.parse(localStorage.getItem('recentMeta') || '{}'); } catch { return {}; } };
function greeting() { const h = new Date().getHours(); return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
function showHome() {
  const s = $('screen');
  const name = S.cfg?.name || S.me?.name || '';
  const meta = recentMeta();
  const recent = (S.cfg?.recent || []);
  let host = ''; try { host = new URL(S.cfg.hubUrl).host; } catch {}
  transition(() => {
    setScreen(true);
    s.innerHTML = `<div class="home">
      <div class="home-hello scenery">
        <span class="overline">${ic('server')} ${esc(host || 'No hub')}</span>
        <h1>${greeting()}${name ? `, ${esc(name)}` : ''}</h1>
        <div class="home-actions">
          <button class="primary" id="hOpen">${ic('folderOpen')}Open project</button>
          ${S.info ? `<button id="hBack">${ic('undo')}Back to ${esc(S.info.name)}</button>` : recent.length ? `<button id="hLast">${ic('refresh')}Reopen ${esc(recent[0].split('/').pop())}</button>` : ''}
        </div>
      </div>
      <div class="home-main">
        <div class="home-h">Recent projects</div>
        <div class="projects">${recent.length ? recent.map((r, i) => {
          const nm = r.split('/').pop();
          const when = meta[r] ? agoVerbose(meta[r]) : '';
          return `<button class="proj ${i === 0 ? 'last' : ''}" data-i="${i}" style="animation-delay:${i * 40}ms">${avatarHtml(nm, colorOf(nm), 38)}<span class="pi"><b>${esc(nm)}</b><span>${esc(r)}</span>${when ? `<i>opened ${esc(when)}</i>` : ''}</span><span class="icon rm" data-rm="${i}" title="Remove from list">${ic('x')}</span></button>`;
        }).join('') : emptyState('note', 'No projects yet', 'Open your local clone of the team repository, or drop its folder onto this window.')}</div>
      </div>
      <aside class="home-side">
        <button class="home-update" id="hTour">${ic('stars')} What's new in ${esc(S.appInfo?.version || '1.5')} ${ic('chev')}</button>
        <div class="side-card"><h3>${ic('keyboard')} Handy keys</h3><div class="kbd-grid">
          <span><kbd>Ctrl K</kbd> Search everything</span><span><kbd>Ctrl P</kbd> Go to file</span><span><kbd>Ctrl /</kbd> All shortcuts</span><span><kbd>Ctrl Alt F</kbd> Focus mode</span></div></div>
        <div class="side-card"><h3>${ic('download')} Version ${esc(S.appInfo?.version || '')}</h3><span class="dim small">${esc(updateLine())}</span></div>
      </aside></div>`;
  });
  const q = (id) => s.querySelector('#' + id);
  q('hOpen').onclick = () => pickFolder();
  q('hBack') && (q('hBack').onclick = () => transition(() => setScreen(false)));
  q('hLast') && (q('hLast').onclick = () => openRecent(recent[0]));
  q('hTour').onclick = () => showWhatsNew();
  s.querySelectorAll('.proj').forEach((b) => { b.onclick = (e) => {
    const rm = e.target.closest('[data-rm]');
    if (rm) { e.stopPropagation(); const list = recent.filter((_, j) => j !== +rm.dataset.rm); call('config:set', { recent: list }).then((c) => { S.cfg = c; showHome(); }); return; }
    openRecent(recent[+b.dataset.i]);
  }; });
}
// Switch projects with fresh renderer state so tabs, collaborative documents and
// pending editor callbacks can never write to a different checkout.
const pickFolder = () => call('ws:pick').then(dir => dir && openRecent(dir)).catch(fail);
async function openRecent(dir) {
  try {
    const root = await call('ws:resolve', dir);
    if (!S.cfg?.signedIn) { sessionStorage.setItem('openFolder', root); return; }
    if (root === S.info?.root) return setScreen(false);
    if (!S.info) return opened(await call('ws:open', root));
    const dirty = S.tabs.find(t => t.dirty);
    if (dirty) {
      setScreen(false); activate(dirty.id);
      return toast('Save or close your edited files before switching projects.', 'warn');
    }
    if (S.localRuns.some(r => ['pending', 'running', 'stopping', 'awaiting-merge'].includes(r.status))) {
      return toast('Finish or stop local runs before leaving this project so they stay connected to their team.', 'warn');
    }
    if (outbox.length || chatSending || $('runBtn').disabled) return toast('Wait for pending messages or requests before switching projects.', 'warn');
    if (hasDrafts() && !await confirmDialog('Switch project?', 'This clears unsent drafts and attachments in this window.', { ok: 'Switch and clear drafts' })) return;
    if (S.tabs.some(t => t.dirty)) return toast('Save your edits first.', 'warn');
    await call('ws:switch', root);
  } catch (e) { fail(e); }
}
function updateLine() {
  const u = S.update || {};
  return { available: `Version ${u.latest?.version} is available.`, ready: `Version ${u.latest?.version} is ready: restart to use it.`, current: "You're up to date.", downloading: 'Downloading an update…', error: 'Update check failed.' }[u.status] || 'Updates install themselves automatically.';
}

async function opened(info) {
  S.info = info;
  S.localRuns = (await call('run:list')).filter(r => r.root === info.root);
  renderRuns();
  S.cfg.recent = [info.root, ...(S.cfg.recent || []).filter(r => r !== info.root)].slice(0, 10);
  overview.load();
  activate('__overview');
  transition(() => setScreen(false));
  const meta = recentMeta(); meta[info.root] = Date.now(); localStorage.setItem('recentMeta', JSON.stringify(meta));
  $('tbProject').hidden = false;
  $('tbProject').innerHTML = `${fileIcon('', true)}<span>${esc(info.name)}</span>${ic('chevDown', 'i caret')}`;
  S.fileIndex = null;
  S.repoLocal = null; S.gitStatus = null; S.repoUnsupported = false;
  S.autoPulledAt = 0; S.autoPulledSha = '';
  document.title = `${info.name} — Podspace`;
  if (!info.repo) toast('This folder is not a git repository. Editing works, but agents need git.', 'warn', 8000);
  renderRepoStrip();
  await renderTree();
  refreshGit();
  refreshRepoStatus();
  $('sbLeft').textContent = info.root.replace(/^\/home\/[^/]+/, '~');
  renderStatusBar();
}
api.on('ws:request', openRecent);

// ---------------------------------------------------------------- hub connection and messages
api.on('hub:status', (s) => {
  const was = S.conn;
  S.conn = s;
  const c = $('tbConn'); c.textContent = s; c.className = 'conn ' + (s === 'connected' ? 'on' : /unauth|error/.test(s) ? 'bad' : '');
  if (s === 'unauthorized') showSignIn('The hub rejected your access. Ask an admin for a new invite code or token.');
  renderNetBanner();
  renderStatusBar();
  if (was === 'connected' && s !== 'connected') { S.lostAt = Date.now(); setTimeout(renderNetBanner, 3100); }
  if (s === 'connected') { flushOutbox(); if (S.lostAt && Date.now() - S.lostAt > 4000) toast('Reconnected to the hub', 'ok', 2500, { remember: false }); S.lostAt = 0; S.hadConnected = true; }
  renderRepoStrip();
  renderLiveNow();
  refreshActiveChats();
});
api.on('hub:msg', onHub);
const announcedRecovered = new Set();
api.on('runs:changed', (runs) => {
  const fresh = runs.filter((r) => r.root === S.info?.root && r.recovered && !announcedRecovered.has(r.id));
  fresh.forEach((r) => announcedRecovered.add(r.id));
  const shippable = fresh.filter((r) => r.changed?.length && ['done', 'stopped', 'conflict'].includes(r.status));
  if (shippable.length) {
    toast(`Recovered ${shippable.length === 1 ? 'an agent run' : `${shippable.length} agent runs`} from before the restart. It's ready to review and ship in the Agents tab.`, 'ok', 12000);
    setPanel('team', true); selectTeamTab('runs');
  }
});
api.on('runs:changed', (runs) => { S.localRuns = runs.filter(r => r.root === S.info?.root); renderRuns(); renderLiveNow(); renderRepoStrip(); refreshMap(); teamMap.refreshDrawer(); renderStatusBar(); });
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
      renderUsers(); renderLiveNow(); renderSessions(); renderRuns(); renderApprovals(); renderNotes(); openSession(S.sid); refreshMap(); renderBell(); renderStatusBar();
      for (const t of S.tabs) if (t.kind === 'file') coeditStart(t); // (re)join live editing after (re)connect
      sendPresence();
      break;
    case 'presence': {
      S.users = m.users || [];
      const changed = recolor([...S.users.map((u) => u.name), ...S.runs.map((r) => r.user), ...(S.repo?.by ? [S.repo.by] : [])]);
      renderUsers(); renderLiveNow(); renderTreePresence(); refreshMap(); renderCrumbs(); renderCursorStatus();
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
    case 'approvals': {
      const before = new Set(S.approvals.map((a) => a.id));
      S.approvals = m.approvals || [];
      for (const a of S.approvals) if (!before.has(a.id) && a.requested_by !== S.me?.name) {
        const what = a.kind === 'merge' ? 'ship a change to production' : `${a.kind} an agent`;
        toast(`${a.requested_by} asks you to approve: ${what}`, 'warn', 10000, { action: { label: 'Review', run: () => { setPanel('team', true); selectTeamTab('approvals'); } } });
        notifyOS('Approval needed', `${a.requested_by} asks to ${what}`);
      }
      renderApprovals(); renderLiveNow(); renderFeed(); renderBell(); break;
    }
    case 'notes': S.notes = m.notes || []; renderNotes(); break;
    case 'approval.result': toast(`Your ${m.kind} request was ${m.status} by ${m.by}`, m.status === 'approved' ? 'ok' : 'warn'); break;
    case 'handoff': toast(`${m.from} handed off to you: ${m.title}`, 'ok', 9000, { action: { label: 'Open', run: () => { setPanel('team', true); selectTeamTab('memory'); } } }); notifyOS('Handoff', `${m.from}: ${m.title}`); break;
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
  // One avatar per person (they may be on several machines). Click someone to follow them.
  const people = [...new Map(S.users.map((u) => [u.name, u])).values()];
  $('tbUsers').innerHTML = people.slice(0, 7).map((u) => {
    const me = u.name === S.me?.name;
    return `<span class="avatar ${S.following === u.name ? 'following' : ''}" style="--c:${colorOf(u.name)}" data-user="${esc(u.name)}" title="${esc(u.name)}${me ? ' (you)' : ''}${u.file ? ' · in ' + esc(u.file) : ''}${me ? '' : '\nClick to follow'}">${avatarSvg(u.name, colorOf(u.name))}</span>`;
  }).join('') + (people.length > 7 ? `<span class="avatar" title="${people.length - 7} more">+${people.length - 7}</span>` : '');
  $('actMe').innerHTML = S.me?.name ? avatarSvg(S.me.name, colorOf(S.me.name)) : ic('user');
  $('actMe').title = S.me?.name ? `${S.me.name} · account` : 'Account';
  followTick();
}
$('tbUsers').onclick = (e) => {
  const n = e.target.closest('[data-user]')?.dataset.user;
  if (!n || n === S.me?.name) return;
  setFollow(S.following === n ? null : n);
};

// ---- follow a teammate: open what they open, go where they go
function setFollow(name) {
  S.following = name || null;
  const fb = $('followbar');
  $('center').classList.toggle('following', !!name);
  if (name) {
    $('center').style.setProperty('--follow', colorOf(name));
    fb.style.setProperty('--follow', colorOf(name));
    fb.hidden = false;
    fb.innerHTML = `${avatarHtml(name, colorOf(name), 18)}<span>Following <b>${esc(name)}</b></span><button id="fbStop">Stop <kbd>Esc</kbd></button>`;
    fb.querySelector('#fbStop').onclick = () => setFollow(null);
    toast(`Following ${name}. You'll jump to whatever they open.`, '', 3000, { remember: false });
    S.followLast = '';
    followTick();
  } else { fb.hidden = true; }
  renderUsers(); renderLiveNow();
}
function followTick(cursor) {
  if (!S.following) return;
  const u = S.users.find((x) => x.name === S.following && x.file) || S.users.find((x) => x.name === S.following);
  if (!u) { toast(`${S.following} went offline`, 'warn', 3000); return setFollow(null); }
  const file = cursor?.file || u.file, line = cursor?.line || u.line;
  if (!file) return;
  const key = `${file}:${line || ''}`;
  if (key === S.followLast) return;
  S.followLast = key;
  const t = tabById('f:' + file);
  if (t && S.active === t.id && line) { editor.revealLineInCenterIfOutsideViewport(line, 0); return; }
  openFile(file, line, { follow: true });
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
        const mineShipped = S.localRuns.find((r) => r.mergedSha && d.sha && (r.mergedSha.startsWith(d.sha) || d.sha.startsWith(r.mergedSha)));
        const msg = mineShipped ? `Your change is live: "${String(mineShipped.prompt || '').split('\n')[0].slice(0, 80)}"` : `Production deploy live (${d.branch} @ ${sha7})`;
        const site = d.urls?.public || d.urls?.app;
        toast(msg, 'ok', 9000, site ? { action: { label: 'Open site', run: () => window.open(site, '_blank') } } : {});
        if (mineShipped) confetti();
        notifyOS('ZENRES Production Deploy Live', msg, d.urls?.public || d.urls?.app || d.runUrl);
      }
    }
  }

  renderDeploys();
  if (S.localRuns.some((r) => r.status === 'merged') || tabById(S.active)?.kind === 'review') renderRuns();
}

function deployStepsHtml(d) {
  const activeIdx = Math.max(0, DEPLOY_STAGES.indexOf(d.stage));
  const parts = [];
  DEPLOY_STAGES.forEach((st, i) => {
    let cls = 'pending';
    let icon = '';
    if (i < activeIdx) { cls = 'passed'; icon = ic('check'); }
    else if (i === activeIdx) {
      cls = d.status;
      icon = d.status === 'passed' ? ic('check') : d.status === 'failed' ? ic('x') : '<span class="dep-dot"></span>';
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
    mini.innerHTML = `<span class="dm-ic">${ic('rocket')}</span><b>${esc(latest.branch)} @ ${esc(sha7)}</b><span>${esc(statusText)}</span><span class="deploy-mini-steps">${pips}</span>`;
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
  }).join('') || emptyState('rocket', 'No deploys yet', 'When a run ships to dev, its checks, production deploy and promotion show up here live.');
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
      ? m.openFiles.map((f) => `<button class="mate-file" data-open-file="${esc(f.file)}" ${f.line ? `data-line="${f.line}"` : ''} title="Open ${esc(f.file)}">${fileIcon(f.file.split('/').pop())}${esc(f.file)}${f.line ? `<span class="dim">:${f.line}</span>` : ''}</button>`).join('')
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

    return `<div class="mate-card" style="--mc:${col}">
      <div class="mate-head">
        ${avatarHtml(m.name, col, 22)}
        <span class="mate-name">${esc(m.name)}</span>
        ${m.isMe ? '<span class="mate-tag">you</span>' : ''}
        ${machineText}
        <span class="mate-presence ${m.online ? 'on' : ''}">${m.online ? 'online' : 'away'}</span>
        ${!m.isMe && m.online ? `<button class="mate-follow ${S.following === m.name ? 'on' : ''}" data-follow="${esc(m.name)}" title="Open what ${esc(m.name)} opens">${S.following === m.name ? 'Following' : 'Follow'}</button>` : ''}
      </div>
      ${fileHtml}
      ${agentsHtml}
    </div>`;
  }).join('') || `<div class="dim small" style="padding:4px 4px 8px">${S.conn === 'connected' ? 'Nobody else is online right now. Teammates who open this repository appear here.' : 'Connect to the hub to see teammates and running agents live.'}</div>`;
}

$('liveToggle').onclick = () => {
  const sec = $('liveNowSection');
  sec.classList.toggle('collapsed');
  localStorage.setItem('liveCollapsed', sec.classList.contains('collapsed') ? '1' : '0');
};
if (localStorage.getItem('liveCollapsed') === '1') $('liveNowSection').classList.add('collapsed');

$('liveNow').onclick = async (e) => {
  const fol = e.target.closest('[data-follow]');
  if (fol) return setFollow(S.following === fol.dataset.follow ? null : fol.dataset.follow);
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
  const gitMap = new Map((S.gitStatus?.files || []).map((f) => [f.path, f.index === '?' ? 'U' : (f.work !== ' ' ? f.work : f.index)]));
  const walk = async (rel, depth) => {
    let items; try { items = await call('fs:list', rel); } catch { return; }
    if (!rel) overview.setFiles(items);
    for (const it of items) {
      const open = it.dir && S.expanded.has(it.path);
      const g = !it.dir && gitMap.get(it.path);
      const row = el(`<div class="trow ${open ? 'open' : ''} ${g ? 'git-' + g : ''}" data-path="${esc(it.path)}" style="padding-left:${8 + depth * 12}px" draggable="false"><span class="tw">${it.dir ? ic('chev') : ''}</span>${fileIcon(it.name, it.dir, open)}<span class="nm">${esc(it.name)}</span><span class="who"></span>${g ? `<span class="st st-${g === 'U' ? 'A' : esc(g)}" title="${g === 'U' ? 'New, not yet in git' : 'Changed'}">${esc(g)}</span>` : ''}</div>`);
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
$('tree').oncontextmenu = (e) => {
  const row = e.target.closest('.trow'); e.preventDefault();
  const p = row?.dataset.path || '';
  const isDir = !!row?.dataset.dir;
  const base = isDir ? p : p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
  const items = [];
  if (p) items.push({ header: p });
  if (p && !isDir) items.push({ label: 'Open', icon: 'file', run: () => openFile(p) });
  items.push({ label: 'New file…', icon: 'plus', run: async () => { const n = await ask('New file path', base ? base + '/' : ''); if (n) call('fs:create', { path: n }).then(() => { renderTree(); openFile(n); }).catch(fail); } });
  items.push({ label: 'New folder…', icon: 'folder', run: async () => { const n = await ask('New folder path', base ? base + '/' : ''); if (n) call('fs:create', { path: n, dir: true }).then(renderTree).catch(fail); } });
  if (p) {
    items.push('-');
    items.push({ label: 'Rename or move…', icon: 'edit', kbd: 'F2', run: async () => { const to = await ask('New path', p); if (to && to !== p) call('fs:rename', { from: p, to }).then(renderTree).catch(fail); } });
    items.push({ label: 'Copy path', icon: 'copy', run: () => { navigator.clipboard.writeText(p); toast('Path copied', 'ok', 1500, { remember: false }); } });
    if (!isDir) items.push({ label: 'Pin a team note to this file', icon: 'pin', run: () => noteDialog({ files: [p] }) });
    items.push('-');
    items.push({ label: 'Delete', icon: 'trash', danger: true, run: async () => {
      if (await confirmDialog(`Delete ${p}?`, 'This cannot be undone here. Use git to restore files it tracks.', { ok: 'Delete', danger: true })) call('fs:remove', p).then(renderTree).catch(fail);
    } });
  }
  menu(e.clientX, e.clientY, items);
};
const parentDir = () => { const t = tabById(S.active); return t?.path?.includes('/') ? t.path.slice(0, t.path.lastIndexOf('/')) : ''; };
$('newFile').onclick = async () => { const p = await ask('New file path', parentDir() ? parentDir() + '/' : ''); if (p) call('fs:create', { path: p }).then(() => { renderTree(); openFile(p); }).catch(fail); };
$('newDir').onclick = async () => { const p = await ask('New folder path', parentDir() ? parentDir() + '/' : ''); if (p) call('fs:create', { path: p, dir: true }).then(renderTree).catch(fail); };
$('refreshTree').onclick = renderTree;
let treeTimer;
api.on('fs:changed', (rel) => {
  clearTimeout(treeTimer); treeTimer = setTimeout(() => { renderTree(); if (S.view === 'git' || S.active === '__overview') refreshGit(); }, 400);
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
  if (S.view === b.dataset.view && getComputedStyle($('sidebar')).visibility !== 'hidden') return setPanel('sidebar', false);
  showView(b.dataset.view);
});
// Sidebar and team panel can be hidden for more editor room; the choice is remembered.
function setPanel(which, show) {
  if (show) document.body.classList.toggle('prefer-files', which === 'sidebar');
  document.body.classList.toggle(`no-${which}`, !show);
  localStorage.setItem(`panel.${which}`, show ? '1' : '0');
}
const togglePanel = (which) => setPanel(which, getComputedStyle($(which)).visibility === 'hidden');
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
    const q = $('searchQ').value;
    let re = null;
    try { re = new RegExp($('searchRe').checked ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $('searchCase').checked ? 'g' : 'gi'); } catch {}
    const mark = (t) => {
      if (!re) return esc(t);
      let out = '', last = 0;
      t.replace(re, (m, ...rest) => { const at = rest[rest.length - 2]; if (!m) return m; out += esc(t.slice(last, at)) + `<mark>${esc(m)}</mark>`; last = at + m.length; return m; });
      return out + esc(t.slice(last));
    };
    const files = Object.keys(by).length;
    $('searchResults').innerHTML = (res.length ? `<div class="search-sum">${res.length}${res.length >= 2000 ? '+' : ''} result${res.length === 1 ? '' : 's'} in ${files} file${files === 1 ? '' : 's'}</div>` : '') + (Object.entries(by).map(([p, rs]) => `<div class="sfile">${fileIcon(p.split('/').pop())}${esc(p)} <span class="dim">${rs.length}</span></div>` +
      rs.map((r) => `<div class="sres" data-p="${esc(p)}" data-l="${r.line}"><span class="dim">${r.line}</span> ${mark(r.text.trim())}</div>`).join('')).join('') || emptyState('search', 'No results', `Nothing matches "${q}".`));
  } catch (err) { fail(err); }
};
$('searchResults').onclick = (e) => { const r = e.target.closest('.sres'); if (r) openFile(r.dataset.p, +r.dataset.l); };

// ---------------------------------------------------------------- git
async function refreshGit() {
  if (!S.info) return;
  try {
    const st = await call('git:status');
    S.gitStatus = st;
    overview.render();
    renderRepoStrip();
    if (!st.repo) { $('gitFiles').innerHTML = '<div class="pad dim">Not a git repository</div>'; $('tbBranch').textContent = ''; return; }
    $('tbBranch').textContent = `${st.branch}${st.ahead ? ` ↑${st.ahead}` : ''}${st.behind ? ` ↓${st.behind}` : ''}`;
    $('actGitCount').textContent = st.files.length ? (st.files.length > 99 ? '99+' : st.files.length) : '';
    renderStatusBar();
    const branches = await call('git:branches');
    $('gitBranch').innerHTML = branches.map((b) => `<option ${b === st.branch ? 'selected' : ''}>${esc(b)}</option>`).join('') + '<option value="__new">＋ New branch…</option>';
    const staged = st.files.filter((f) => f.index !== ' ' && f.index !== '?');
    const unstaged = st.files.filter((f) => f.work !== ' ' || f.index === '?');
    const row = (f, isStaged) => { const code = isStaged ? f.index : (f.index === '?' ? '?' : f.work);
      return `<div class="gitrow" data-p="${esc(f.path)}"><span class="nm" data-act="diff" title="${esc(f.path)} — click to see the diff">${fileIcon(f.path.split('/').pop())}${esc(f.path)}</span>
        ${isStaged ? `<button class="icon" data-act="unstage" title="Unstage">−</button>` : `<button class="icon" data-act="discard" title="Discard changes">↺</button><button class="icon" data-act="stage" title="Stage">＋</button>`}
        <span class="st st-${esc(code)}">${esc(code)}</span></div>`; };
    $('gitFiles').innerHTML = `<header>Staged (${staged.length})</header>${staged.map((f) => row(f, true)).join('')}<header>Changes (${unstaged.length})</header>${unstaged.map((f) => row(f, false)).join('')}`;
    $('gitLog').innerHTML = (await call('git:log')).map((c) => `<div class="logrow" title="${esc(c.hash)} ${esc(c.author)}"><span class="h">${esc(c.hash)}</span><span>${esc(c.subject)}</span> <span class="dim">· ${esc(c.author)}, ${esc(c.when)}</span></div>`).join('');
    renderTreeGit();
  } catch (e) { fail(e); }
}
// Colour changed files in the explorer once the git status is known (only when it changed).
function renderTreeGit() {
  const sig = (S.gitStatus?.files || []).map((f) => f.path + f.index + f.work).join('|');
  if (sig === S.treeGitSig) return;
  S.treeGitSig = sig; renderTree();
}
$('gitFiles').onclick = async (e) => {
  const act = e.target.closest('[data-act]')?.dataset.act; const p = e.target.closest('.gitrow')?.dataset.p; if (!act || !p) return;
  try {
    if (act === 'diff') return openDiff({ title: `${p} (working tree)`, path: p, original: await call('git:show', { ref: 'HEAD', path: p }), modified: await call('fs:read', p).catch(() => '') });
    if (act === 'stage') await call('git:stage', [p]);
    if (act === 'unstage') await call('git:unstage', [p]);
    const isNew = e.target.closest('.gitrow')?.querySelector('.st')?.textContent === '?';
    if (act === 'discard' && await confirmDialog(isNew ? `Delete ${p}?` : `Discard your changes to ${p}?`,
      isNew ? 'This file was never committed, so discarding it deletes it.' : 'Your edits to this file since the last commit are thrown away.', { ok: isNew ? 'Delete' : 'Discard', danger: true })) { await call('git:discard', [p]); refreshRepoStatus(); }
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
// Editor themes follow the app theme and accent: transparent background so the glass shows through.
const ACCENT_HEX = { ice: ['f4f3f1', 'a9a9b1'] };
function defineEditorThemes() {
  const [a1, a2] = ACCENT_HEX.ice;
  monaco.editor.defineTheme('zen-dark', { base: 'vs-dark', inherit: true,
    rules: [
      { token: 'comment', foreground: '6b6b73', fontStyle: 'italic' }, { token: 'keyword', foreground: 'f4f3f1', fontStyle: 'bold' },
      { token: 'string', foreground: 'a9c2a4' }, { token: 'number', foreground: 'c9a99b' }, { token: 'type', foreground: 'a7b4cc' },
      { token: 'type.identifier', foreground: 'a7b4cc' }, { token: 'identifier', foreground: 'd9d8d4' }, { token: 'delimiter', foreground: '8a8a92' },
      { token: 'tag', foreground: 'f4f3f1' }, { token: 'attribute.name', foreground: 'a7b4cc' }, { token: 'attribute.value', foreground: 'a9c2a4' },
      { token: 'regexp', foreground: 'c9a99b' }, { token: 'key', foreground: 'a7b4cc' },
    ],
    colors: {
      'editor.background': '#00000000', 'editorGutter.background': '#00000000', 'minimap.background': '#0a0c1440', 'editorOverviewRuler.background': '#ffffff03', 'editorOverviewRuler.border': '#00000000', 'scrollbar.shadow': '#00000000', 'minimap.foregroundOpacity': '#000000c0',
      'editor.lineHighlightBackground': '#ffffff08', 'editor.lineHighlightBorder': '#00000000',
      'editor.selectionBackground': `#${a1}2e`, 'editor.inactiveSelectionBackground': `#${a1}17`, 'editor.findMatchHighlightBackground': `#${a2}30`,
      'editorLineNumber.foreground': '#45454c', 'editorLineNumber.activeForeground': '#a9a9b1',
      'editorCursor.foreground': `#${a1}`, 'editorIndentGuide.background1': '#ffffff0d', 'editorIndentGuide.activeBackground1': '#ffffff26',
      'editorWidget.background': '#121214f7', 'editorWidget.border': '#ffffff1f', 'editorSuggestWidget.background': '#121214f7',
      'editorSuggestWidget.selectedBackground': `#${a1}26`, 'editorHoverWidget.background': '#121214f7', 'editorHoverWidget.border': '#ffffff1f',
      'scrollbarSlider.background': '#ffffff14', 'scrollbarSlider.hoverBackground': '#ffffff26', 'scrollbarSlider.activeBackground': '#ffffff33',
      'diffEditor.insertedTextBackground': '#5fd4a026', 'diffEditor.removedTextBackground': '#f2706f26',
      'diffEditor.insertedLineBackground': '#5fd4a012', 'diffEditor.removedLineBackground': '#f2706f12',
      'stickyScroll.background': '#0e0e10', 'editorStickyScrollHover.background': '#1a1a1c',
    } });
  monaco.editor.defineTheme('zen-light', { base: 'vs', inherit: true,
    rules: [
      { token: 'comment', foreground: '7a7a82', fontStyle: 'italic' }, { token: 'keyword', foreground: '0a0a0a', fontStyle: 'bold' },
      { token: 'string', foreground: '3f6b3a' }, { token: 'number', foreground: '8a4f3a' }, { token: 'type', foreground: '3d4f73' },
      { token: 'type.identifier', foreground: '3d4f73' }, { token: 'identifier', foreground: '1c1c20' }, { token: 'delimiter', foreground: '66666e' },
      { token: 'tag', foreground: '0a0a0a' }, { token: 'attribute.name', foreground: '3d4f73' }, { token: 'attribute.value', foreground: '3f6b3a' },
      { token: 'regexp', foreground: '8a4f3a' },
    ],
    colors: {
      'editor.background': '#00000000', 'editorGutter.background': '#00000000', 'minimap.background': '#ffffff40', 'editorOverviewRuler.background': '#ffffff03', 'editorOverviewRuler.border': '#00000000', 'scrollbar.shadow': '#00000000', 'minimap.foregroundOpacity': '#000000c0',
      'editor.lineHighlightBackground': '#10142408', 'editor.lineHighlightBorder': '#00000000',
      'editor.selectionBackground': '#0a0a0a24', 'editor.inactiveSelectionBackground': '#0a0a0a12',
      'editorLineNumber.foreground': '#a6abbb', 'editorLineNumber.activeForeground': '#2f3446',
      'editorCursor.foreground': '#0a0a0a', 'editorIndentGuide.background1': '#1014240f', 'editorIndentGuide.activeBackground1': '#10142429',
      'editorWidget.background': '#fffffff2', 'editorWidget.border': '#10142420', 'editorSuggestWidget.background': '#fffffff2',
      'editorHoverWidget.background': '#fffffff2', 'scrollbarSlider.background': '#10142418', 'scrollbarSlider.hoverBackground': '#1014242a',
      'diffEditor.insertedTextBackground': '#1f8a5c22', 'diffEditor.removedTextBackground': '#c63a3a1f',
      'stickyScroll.background': '#f4f3f1',
    } });
}
defineEditorThemes();
for (const t of THEMES) if (t.vars) monaco.editor.defineTheme(`pod-${t.id}`, monacoTheme(t));
const editorTheme = () => {
  const t = activeTheme();
  return t.vars ? `pod-${t.id}` : t.light ? 'zen-light' : 'zen-dark';
};
const editorFont = "'Geist Mono Variable', ui-monospace, Menlo, monospace";
const editor = monaco.editor.create($('editorHost'), { theme: editorTheme(), automaticLayout: true, fontSize: 13, minimap: { enabled: true, renderCharacters: false }, model: null, fontFamily: editorFont, fontLigatures: true, smoothScrolling: true, tabSize: 2,
  cursorBlinking: 'smooth', cursorSmoothCaretAnimation: 'on', bracketPairColorization: { enabled: true }, guides: { bracketPairs: 'active' }, padding: { top: 10 }, roundedSelection: true, renderLineHighlight: 'all', stickyScroll: { enabled: true },
  mouseWheelZoom: true, linkedEditing: true, scrollBeyondLastLine: false, fixedOverflowWidgets: true });
const diffEditor = monaco.editor.createDiffEditor($('diffHost'), { theme: editorTheme(), automaticLayout: true, readOnly: true, renderSideBySide: true, originalEditable: false, fontFamily: editorFont, fontLigatures: true });
// Settings that apply to every editor: size, minimap, wrapping, theme.
function applyEditorPrefs() {
  defineEditorThemes();
  monaco.editor.setTheme(editorTheme());
  const fontSize = Number(S.cfg?.editorFontSize) || 13;
  editor.updateOptions({ fontSize, minimap: { enabled: S.cfg?.minimap !== false, renderCharacters: false }, wordWrap: S.cfg?.wordWrap ? 'on' : 'off' });
  diffEditor.updateOptions({ fontSize });
  reviewDiff?.updateOptions({ fontSize });
}
let reviewDiff = null;
const overview = createOverview({ S, editor, openFile, ask, toast, commands: {
  find: quickOpen, new: () => $('newFile').click(),
  explore: () => showView('files'), git: () => showView('git'), agent: () => compose(),
} });
editor.onDidChangeCursorPosition(() => { renderCursorStatus(); overview.markStatus(); });
document.fonts?.ready.then(() => monaco.editor.remeasureFonts());
const tabById = (id) => S.tabs.find((t) => t.id === id);

async function openFile(path, line, { follow = false } = {}) {
  if (!follow && S.following) setFollow(null);
  if (IMAGE_EXT.test(path)) return openImage(path);
  let t = S.tabs.find((x) => x.kind === 'file' && x.path === path);
  if (!t) {
    let text; try { text = await call('fs:read', path); } catch (e) { return /Binary file/.test(e.message) ? toast(`${path.split('/').pop()} is a binary file, so it can't be opened in the editor`, 'warn') : fail(e); }
    const model = monaco.editor.createModel(text, undefined, monaco.Uri.file('/' + path));
    t = { id: 'f:' + path, kind: 'file', path, title: path.split('/').pop(), model, saved: text, dirty: false, viewState: null, decos: new Map() };
    model.onDidChangeContent(() => { if (t.reloading) return; const d = model.getValue() !== t.saved; if (d !== t.dirty) { t.dirty = d; renderTabs(); } if (S.cfg?.autosave) scheduleSave(t); });
    S.tabs.push(t);
    coeditStart(t);
  }
  activate(t.id);
  if (line) {
    line = Math.min(t.model.getLineCount(), Math.max(1, line));
    editor.revealLineInCenter(line); editor.setPosition({ lineNumber: line, column: 1 });
    overview.rememberLine(t);
    if (!follow) editor.focus();
  }
}
async function openImage(path) {
  const id = 'i:' + path;
  let t = tabById(id);
  if (!t) {
    let img; try { img = await call('fs:dataUrl', path); } catch (e) { return fail(e); }
    t = { id, kind: 'image', path, title: path.split('/').pop(), url: img.url, size: img.size };
    S.tabs.push(t);
  }
  activate(id);
}
function renderImage(t) {
  const host = $('imageHost');
  host.innerHTML = `<img alt="${esc(t.title)}" src="${t.url}"><div class="img-meta"></div>`;
  const img = host.querySelector('img');
  img.onload = () => { img.classList.toggle('pixelated', img.naturalWidth <= 64); host.querySelector('.img-meta').textContent = `${img.naturalWidth} × ${img.naturalHeight} px · ${t.size > 1e6 ? (t.size / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(t.size / 1e3)) + ' KB'}`; };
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
  if (prev?.kind === 'file') { overview.rememberLine(prev); prev.viewState = editor.saveViewState(); }
  S.active = id;
  const t = tabById(id);
  const dashboard = id === '__overview';
  $('overview').hidden = !dashboard;
  if (dashboard) { overview.render(); if (prev) refreshGit(); }
  const showMap = !t && !dashboard; $('teamMap').hidden = !showMap; showMap ? teamMap.show() : teamMap.hide();
  $('editorHost').hidden = t?.kind !== 'file';
  $('diffHost').hidden = t?.kind !== 'diff';
  $('reviewHost').hidden = t?.kind !== 'review';
  $('imageHost').hidden = t?.kind !== 'image';
  if (t?.kind === 'file') { editor.setModel(t.model); if (t.viewState) editor.restoreViewState(t.viewState); if (!S.following) editor.focus(); }
  if (t?.kind === 'diff') diffEditor.setModel({ original: t.original, modified: t.modified });
  if (t?.kind === 'review') renderReview(t);
  if (t?.kind === 'image') renderImage(t);
  overview.visit(t);
  renderBanner(); renderTabs(); renderCrumbs(); renderCursorStatus(); sendPresence();
  $('tabs').querySelector('.tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  for (const row of $('tree').children) row.classList.toggle('active', t?.path === row.dataset.path && t?.kind === 'file');
}
function renderTabs() {
  $('tabs').innerHTML = `<button class="tab ${S.active === '__overview' ? 'active' : ''}" data-id="__overview" role="tab" title="Project overview (Ctrl+Alt+O)">${ic('overview')}Overview</button>
    <button class="tab ${S.active === null ? 'active' : ''}" data-id="__map" role="tab" title="Live map of your team (Ctrl+M)">${ic('map')}Team Map</button>` + S.tabs.map((t) => {
    const prefix = t.kind === 'diff' || t.kind === 'review'
      ? (t.agent ? agentLogoHtml(t.agent, { label: agentDisplayName(t.agent, S.agents), user: t.user, userColor: t.user ? colorOf(t.user) : '', size: 14, ringBg: '#121215' }) : ic('diff'))
      : fileIcon(t.title);
    return `<div class="tab ${t.id === S.active ? 'active' : ''} ${t.dirty ? 'is-dirty' : ''}" data-id="${esc(t.id)}" role="tab" title="${esc(t.path || t.title)}">
    ${prefix}<span>${esc(t.title)}</span>${t.yd?.bound ? '<span class="live" title="Live: shared with teammates who have this file open"></span>' : ''}
    ${t.dirty ? '<span class="dirty" title="Unsaved"></span>' : ''}<span class="x" data-close="1" title="Close (Ctrl+W)">${ic('x')}</span></div>`;
  }).join('');
}
$('tabs').oncontextmenu = (e) => {
  const tab = e.target.closest('.tab'); if (!tab || !tabById(tab.dataset.id)) return; e.preventDefault();
  const t = tabById(tab.dataset.id);
  menu(e.clientX, e.clientY, [
    { label: 'Save tab set…', icon: 'layers', run: overview.saveSet },
    { label: 'Close', icon: 'x', kbd: 'Ctrl W', run: () => closeTab(t.id) },
    { label: 'Close others', run: async () => { for (const o of [...S.tabs]) if (o.id !== t.id) await closeTab(o.id); } },
    { label: 'Close all', run: async () => { for (const o of [...S.tabs]) await closeTab(o.id); } },
    ...(t.path ? ['-', { label: 'Copy path', icon: 'copy', run: () => navigator.clipboard.writeText(t.path) }, { label: 'Reveal in explorer', icon: 'folder', run: () => revealInTree(t.path) }] : []),
  ]);
};
function revealInTree(p) {
  const parts = p.split('/'); for (let i = 1; i < parts.length; i++) S.expanded.add(parts.slice(0, i).join('/'));
  localStorage.setItem('expanded', JSON.stringify([...S.expanded]));
  showView('files');
  renderTree().then(() => $('tree').querySelector(`[data-path="${CSS.escape(p)}"]`)?.scrollIntoView({ block: 'center' }));
}
// Breadcrumbs: the path of the open file, who else is in it, and team notes pinned to it.
function renderCrumbs() {
  const t = tabById(S.active); const c = $('crumbs');
  $('refBtn').hidden = t?.kind !== 'file';
  if (!t || !['file', 'image'].includes(t.kind)) { c.hidden = true; return; }
  c.hidden = false;
  const segs = t.path.split('/');
  const here = S.users.filter((u) => u.file === t.path && u.name !== S.me?.name);
  const notes = S.notes.filter((n) => Object.keys(n.files || {}).includes(t.path));
  c.innerHTML = segs.map((sg, i) => `<span class="c ${i === segs.length - 1 ? 'last' : ''}" data-seg="${esc(segs.slice(0, i + 1).join('/'))}">${esc(sg)}</span>`).join(`<span class="sep">${ic('chev')}</span>`)
    + `<span class="crumb-right">${notes.length ? `<span class="crumb-chip notes" data-notes="1" title="Team notes pinned to this file">${ic('note')} ${notes.length} note${notes.length > 1 ? 's' : ''}</span>` : ''}${here.map((u) => `<span class="crumb-chip" data-follow="${esc(u.name)}" title="${esc(u.name)} is here${u.line ? ' (line ' + u.line + ')' : ''}. Click to follow.">${avatarHtml(u.name, colorOf(u.name), 14)}${esc(u.name)}</span>`).join('')}</span>`;
  if (t.kind === 'file') {
    c.insertAdjacentHTML('beforeend', `<button class="icon" id="markLine">${ic('bookmark')}</button>
      <button class="icon" id="askCode" title="Add file and line reference to agent prompt (Ctrl+Alt+I)">${ic('stars')}</button>`);
    overview.markStatus();
    $('markLine').onclick = overview.toggleMark;
    $('askCode').onclick = addReference;
  }
}
$('crumbs').onclick = (e) => {
  const f = e.target.closest('[data-follow]'); if (f) return setFollow(f.dataset.follow);
  if (e.target.closest('[data-notes]')) { setPanel('team', true); selectTeamTab('memory'); return; }
  const s = e.target.closest('[data-seg]'); if (s) revealInTree(s.dataset.seg);
};
$('tabs').onclick = (e) => { const tab = e.target.closest('.tab'); if (!tab) return; if (tab.dataset.id === '__map') return activate(null); e.target.dataset.close ? closeTab(tab.dataset.id) : activate(tab.dataset.id); };
$('tabs').onauxclick = (e) => { const tab = e.target.closest('.tab'); if (tab && e.button === 1) closeTab(tab.dataset.id); };
async function closeTab(id) {
  const t = tabById(id); if (!t) return;
  if (t.kind === 'file' && t.dirty && !S.cfg?.autosave && !(await confirmDialog(`Close ${t.title} without saving?`, 'Your unsaved changes to this file will be lost.', { ok: 'Close without saving', danger: true }))) return;
  if (t.kind === 'file' && t.dirty && S.cfg?.autosave) { await save(t); if (t.dirty) return; }
  if (!S.tabs.includes(t)) return;
  overview.rememberClosed(t);
  if (t.kind === 'file') { coeditStop(t); t.model.dispose(); }
  if (t.kind === 'diff') { if (S.active === id) diffEditor.setModel(null); t.original.dispose(); t.modified.dispose(); }
  if (t.kind === 'review') { if (S.active === id) { reviewDiff?.setModel(null); } for (const m of t.models || []) m.dispose(); t.models = []; }
  const i = S.tabs.indexOf(t); S.tabs.splice(i, 1);
  if (S.active === id) { S.active = null; const n = S.tabs[i] || S.tabs[i - 1]; n ? activate(n.id) : activate('__overview'); }
  renderTabs(); overview.render();
}
async function save(t) {
  if (t.kind !== 'file') return;
  const v = t.model.getValue();
  try {
    await call('fs:write', { path: t.path, content: v });
    t.saved = v; t.dirty = !t.model.isDisposed() && t.model.getValue() !== v; renderTabs();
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
let presLine = 0;
editor.onDidChangeCursorSelection((e) => {
  const ln = e.selection.positionLineNumber;
  if (Math.abs(ln - presLine) >= 3) { presLine = ln; sendPresence(); } // lets followers keep up
  clearTimeout(curTimer);
  curTimer = setTimeout(() => {
    const t = tabById(S.active); if (t?.kind !== 'file' || S.conn !== 'connected') return;
    const s = e.selection;
    call('hub:send', { type: 'cursor', file: t.path, sel: [s.selectionStartLineNumber, s.selectionStartColumn, s.positionLineNumber, s.positionColumn] }).catch(() => {});
  }, 60);
});
const cursorStyles = new Set();
function onRemoteCursor(m) {
  if (m.name === S.following) followTick({ file: m.file, line: m.sel?.[2] });
  const t = S.tabs.find((x) => x.kind === 'file' && x.path === m.file); if (!t) return;
  const cls = 'rc-' + m.from.replace(/[^a-z0-9]/gi, '') + colorOf(m.name).slice(1);
  if (!cursorStyles.has(cls)) {
    cursorStyles.add(cls);
    const c = colorOf(m.name);
    document.head.append(el(`<style>.${cls}{border-left:2px solid ${c}}.${cls}::after{content:"${m.name.replace(/[^\w .-]/g, '')}";position:absolute;transform:translateY(-100%);background:${c};color:#0f111b;font:600 10px 'Geist Variable',sans-serif;padding:0 5px;border-radius:4px;white-space:nowrap;pointer-events:none}.${cls}-sel{background:${c}33}</style>`));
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
  followUp: (runId, text, attachments) => sendFollowUp(runId, text, attachments),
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
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (e.key === 'Escape') {
    if (!$('modal').hidden) { closeModal(); return; }
    if (document.querySelector('.notif-panel')) { closeNotifPanel(); return; }
    if (S.following) { setFollow(null); return; }
    if (document.body.classList.contains('focus') && !document.activeElement?.closest('.monaco-editor')) { setFocusMode(false); return; }
  }
  if (mod && S.info && $('screen').hidden && $('modal').hidden) {
    const actions = { o: () => activate('__overview'), l: overview.toggleMark, i: addReference };
    const fn = e.altKey && !e.shiftKey ? actions[k] : e.shiftKey && !e.altKey && k === 't' ? overview.reopen : null;
    if (fn) { e.preventDefault(); fn(); return; }
  }
  if (mod && !e.shiftKey && k === 's') { e.preventDefault(); const t = tabById(S.active); if (t?.kind === 'file') save(t).then(() => !t.dirty && toast('Saved', 'ok', 1200, { remember: false })); }
  else if (mod && !e.shiftKey && !e.altKey && k === 'p') { e.preventDefault(); commandPalette(''); }
  else if (mod && !e.shiftKey && !e.altKey && k === 'k') { e.preventDefault(); commandPalette(''); }
  else if (mod && e.shiftKey && k === 'p') { e.preventDefault(); commandPalette('>'); }
  else if (mod && !e.shiftKey && k === 'm') { e.preventDefault(); if (S.active !== null) { S.lastTab = S.active; activate(null); } else activate(tabById(S.lastTab)?.id || '__overview'); }
  else if (mod && !e.shiftKey && (k === '`' || k === 'j')) { e.preventDefault(); toggleTerminal(); }
  else if (mod && k === ',') { e.preventDefault(); openSettings(); }
  else if (mod && (k === '/' || k === '?')) { e.preventDefault(); showShortcuts(); }
  else if (mod && !e.shiftKey && !e.altKey && k === 'b') { e.preventDefault(); togglePanel('sidebar'); }
  else if (mod && e.altKey && (k === 'b' || k === '∫')) { e.preventDefault(); togglePanel('team'); }
  else if (mod && e.altKey && (k === 'f' || k === 'ƒ')) { e.preventDefault(); setFocusMode(!document.body.classList.contains('focus')); }
  else if (mod && !e.shiftKey && k === 'g' && tabById(S.active)?.kind === 'file') { e.preventDefault(); commandPalette(':'); }
  else if (mod && e.shiftKey && ['e', 'f', 'g'].includes(k)) { e.preventDefault(); showView({ e: 'files', f: 'search', g: 'git' }[k]); }
  else if (e.altKey && !mod && /^[1-5]$/.test(e.key)) { e.preventDefault(); setPanel('team', true); selectTeamTab(['session', 'deploys', 'runs', 'approvals', 'memory'][+e.key - 1]); }
  else if (mod && !e.shiftKey && k === 'w') { e.preventDefault(); if (S.active) closeTab(S.active); }
  else if (mod && e.key === 'Tab') { e.preventDefault(); cycleTab(e.shiftKey ? -1 : 1); }
  else if (mod && (k === '=' || k === '+')) { e.preventDefault(); setUiScale((Number(S.cfg?.uiScale) || 1) + 0.05); }
  else if (mod && k === '-') { e.preventDefault(); setUiScale((Number(S.cfg?.uiScale) || 1) - 0.05); }
  else if (mod && k === '0' && !e.altKey) { e.preventDefault(); setUiScale(1); }
  else if (e.key === 'F11') { e.preventDefault(); call('win:fullscreen'); }
  else if (e.key === 'F2' && S.view === 'files' && tabById(S.active)?.path) { e.preventDefault(); const p = tabById(S.active).path; ask('New path', p).then((to) => to && to !== p && call('fs:rename', { from: p, to }).then(renderTree).catch(fail)); }
});
function cycleTab(d) {
  const ids = ['__overview', null, ...S.tabs.map((t) => t.id)];
  const i = ids.indexOf(S.active);
  activate(ids[(i + d + ids.length) % ids.length]);
}
function toggleTerminal(show) {
  const b = $('bottom'); const min = show === undefined ? !b.classList.contains('min') : !show;
  b.classList.toggle('min', min); localStorage.setItem('termMin', min ? '1' : '0');
  $('termToggle').title = (min ? 'Show' : 'Hide') + ' terminal (Ctrl+J)';
  if (!min) $('termCmd').focus();
}
if (localStorage.getItem('termMin') !== '0') $('bottom').classList.add('min');
$('termLabel').innerHTML = ic('terminal') + ' Terminal <kbd>Ctrl J</kbd>';
$('termLabel').onclick = () => toggleTerminal();
async function setUiScale(z) {
  z = Math.round(Math.min(1.5, Math.max(0.8, z)) * 100) / 100;
  await call('app:zoom', z); S.cfg = await call('config:set', { uiScale: z });
  toast(`Interface size ${Math.round(z * 100)}%`, '', 1200, { remember: false });
}
function setFocusMode(on) {
  document.body.classList.toggle('focus', on);
  $('actFocus').classList.toggle('active', on);
  if (on) toast('Focus mode: just the editor. Press Ctrl+Alt+F (or Esc) to come back.', '', 3500, { remember: false });
}
// Layouts: quick arrangements of the panels for what you are doing.
function layout(name) {
  setFocusMode(false);
  if (name === 'code') { setPanel('sidebar', true); setPanel('team', true); toggleTerminal(false); }
  if (name === 'review') { setPanel('sidebar', false); setPanel('team', true); selectTeamTab('runs'); document.documentElement.style.setProperty('--team-w', `${Math.round(innerWidth * 0.34)}px`); }
  if (name === 'terminal') { setPanel('sidebar', true); toggleTerminal(true); document.documentElement.style.setProperty('--term-h', `${Math.round(innerHeight * 0.45)}px`); }
  if (name === 'focus') setFocusMode(true);
}
async function walkFiles() {
  if (S.fileIndex && Date.now() - S.fileIndex.at < 30000) return S.fileIndex.files;
  const files = [];
  const walk = async (rel, d) => { if (d > 8 || files.length > 8000) return; for (const it of await call('fs:list', rel).catch(() => [])) { if (it.dir) await walk(it.path, d + 1); else files.push(it.path); } };
  if (S.info) await walk('', 0);
  S.fileIndex = { at: Date.now(), files };
  return files;
}
function quickOpen() { return commandPalette(''); }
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
  if (cls === 'exit' && /\[exit [^0]/.test(text)) cls = 'exit bad';
  const o = $('termOut'); const s = document.createElement('span'); if (cls) s.className = cls; s.textContent = text; o.append(s);
  while (o.childNodes.length > 3000) o.firstChild.remove();
  o.scrollTop = o.scrollHeight;
}
api.on('term:data', (d) => d.kind === 'exit' ? termWrite(`[exit ${d.code}]\n`, 'exit') : termWrite(d.text, d.kind === 'err' ? 'err' : ''));
$('termKill').onclick = () => call('term:kill');
$('termClear').onclick = () => { $('termOut').innerHTML = ''; };
$('termToggle').onclick = () => toggleTerminal();
$('bottom').querySelector('.bar').ondblclick = (e) => { if (!e.target.closest('button')) toggleTerminal(); };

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
  switchDraft(sid);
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
      case 'chat': node = el(`<div class="ev chat ${ev.user === S.me?.name ? 'mine' : ''}">${avatarHtml(ev.user, colorOf(ev.user), 24)}<div class="ev-body"><div class="meta"><b style="color:var(--text)">${esc(ev.user)}</b><span>${time(ev.t)}</span></div><div class="ev-text"></div></div></div>`); node.querySelector('.ev-text').textContent = ev.text; break;
      case 'run.start': {
        const icon = agentLogoHtml(ev.agent, { label: agentDisplayName(ev.agent, S.agents), user: ev.user, userColor: colorOf(ev.user), size: 15, ringBg: '#0c0c0e' });
        const helper = ev.parent ? ` ${renderHelperChip({ parent: ev.parent, user: ev.user }, '#0c0c0e')}` : '';
        node = el(`<div class="ev sys"><span class="ev-ic acc">${ic('play')}</span>${icon} <b>${esc(ev.user)}</b> started <b>${esc(agentDisplayName(ev.agent, S.agents))}</b>${ev.machine ? ` on ${esc(ev.machine)}` : ''}${helper}: <span style="color:var(--text)"></span></div>`);
        node.lastChild.textContent = (ev.prompt || '').split('\n')[0].slice(0, 300);
        break;
      }
      case 'run.status': {
        const icon = agentLogoHtml(ev.agent, { label: agentDisplayName(ev.agent, S.agents), user: ev.user, userColor: colorOf(ev.user), size: 15, ringBg: '#0c0c0e' });
        const filesNote = Array.isArray(ev.files) && ev.files.length ? ` (${ev.files.map(esc).join(', ')})` : '';
        node = el(`<div class="ev sys"><span class="ev-ic ${['done', 'merged'].includes(ev.status) ? 'ok' : ['failed', 'conflict'].includes(ev.status) ? 'bad' : ''}">${ic(ev.status === 'merged' ? 'rocket' : ['failed', 'conflict'].includes(ev.status) ? 'alert' : 'check')}</span>${icon} <b>${esc(ev.user)}</b>'s ${esc(agentDisplayName(ev.agent, S.agents))} <span class="badge ${esc(ev.status)}">${esc(ev.status)}</span> ${ev.diffstat ? esc(ev.diffstat) : ''}${ev.status === 'conflict' && ev.summary ? ` ${esc(ev.summary)}` : ''}${filesNote}</div>`);
        break;
      }
      case 'run.followup': {
        const icon = agentLogoHtml(ev.agent, { label: agentDisplayName(ev.agent, S.agents), user: ev.user, userColor: colorOf(ev.user), size: 15, ringBg: '#0c0c0e' });
        node = el(`<div class="ev sys"><span class="ev-ic">${ic('chat')}</span>${icon} <b>${esc(ev.user)}</b> → <b>${esc(agentDisplayName(ev.agent, S.agents))}</b>: <span style="color:var(--text)"></span></div>`);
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
        node = el(`<div class="ev sys"><span class="ev-ic ${ev.status === 'approved' ? 'ok' : 'bad'}">${ic(ev.status === 'approved' ? 'check' : 'x')}</span>${icon} ${esc(ev.kind)} ${esc(ev.status)} by ${esc(ev.user)}</div>`);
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
        node = el(`<div class="ev sys"><span class="ev-ic">${ic('chat')}</span>${icon} <b>${esc(ev.fromUser)}</b> → <b>${esc(targetLabel)}</b>: <span style="color:var(--text)"></span></div>`);
        node.lastChild.textContent = String(ev.text || '').slice(0, 260);
        break;
      }
      case 'handoff': node = el(`<div class="ev sys"><span class="ev-ic acc">${ic('chev')}</span>${who(ev.user)} handed off to <b>${esc(ev.to)}</b>: ${esc(ev.title)}</div>`); break;
      case 'note': node = el(`<div class="ev sys"><span class="ev-ic">${ic('note')}</span>${who(ev.user)} added memory: ${esc(ev.title)}</div>`); break;
      case 'policy': node = el(`<div class="ev sys"><span class="ev-ic">${ic('shield')}</span>${esc(ev.user)} changed the session rules</div>`); break;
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
          <div class="ev-tl-top">${ic('up')}${byHtml}<span>pushed <b>${esc(r.branch || 'dev')}</b> @ <code>${esc(sha7)}</code></span>${ev.t ? `<span class="ev-tl-time">${esc(time(ev.t))}</span>` : ''}</div>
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
        const icon = ic(d.status === 'failed' ? 'x' : d.status === 'passed' ? 'check' : 'rocket');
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
const composerAttach = createAttachTray({ tray: $('attachTray'), button: $('attachBtn'), dropTarget: $('composer'), input: $('prompt'), onError: (m) => toast(m, 'bad', 6000) });
// Unsent work stays in memory, keyed by session. Never persist pasted images or prompts.
const drafts = new Map();
let draftSid;
function switchDraft(sid) {
  if (draftSid === sid) return;
  if (draftSid) {
    const attachments = composerAttach.take();
    const prompt = $('prompt').value, chat = $('chatIn').value;
    if (attachments.length || prompt || chat) drafts.set(draftSid, { prompt, chat, attachments });
    const next = drafts.get(sid);
    $('prompt').value = next?.prompt || '';
    $('chatIn').value = next?.chat || '';
    composerAttach.restore(next?.attachments || []);
    drafts.delete(sid);
  }
  draftSid = sid;
}
const hasDrafts = () => $('prompt').value || $('chatIn').value || composerAttach.count ||
  [...drafts.values()].some(d => d.prompt || d.chat || d.attachments.length);

function compose(text = '') {
  if (document.body.classList.contains('focus')) setFocusMode(false);
  setPanel('team', true); selectTeamTab('session');
  const input = $('prompt');
  if (text) input.value += (input.value ? '\n' : '') + text;
  input.focus(); input.setSelectionRange(input.value.length, input.value.length);
  input.scrollTop = input.scrollHeight;
}
function addReference() {
  const t = tabById(S.active);
  if (t?.kind !== 'file') return toast('Open a text file first.');
  const sel = editor.getSelection();
  const start = sel.startLineNumber, end = Math.max(start, sel.endLineNumber - (sel.endColumn === 1 ? 1 : 0));
  compose(`${t.path}:${start}${end > start ? '-' + end : ''} `);
}
const recipes = [
  ['map', 'Map the codebase', 'Explain the project structure, main entry points and how data moves through the app. Cite file paths. Do not edit files.'],
  ['diff', 'Review the latest commit', 'Review the latest commit for regressions and missing tests. Rank findings by impact and cite files and lines. Do not edit files.'],
  ['shield', 'Find test gaps', 'Find three important behaviors that lack test coverage. Suggest a minimal test for each and where it belongs. Do not edit files.'],
  ['layers', 'Plan a change', 'Outline an implementation plan, affected files, risks and verification steps. Wait for feedback before editing. The change is: '],
];
$('recipeBtn').innerHTML = ic('stars');
$('refBtn').innerHTML = ic('code');
$('refBtn').onclick = addReference;
$('recipeBtn').onclick = e => {
  const r = e.currentTarget.getBoundingClientRect();
  menu(r.left, r.top - 182, [{ header: 'Insert a prompt' }, ...recipes.map(([icon, label, text]) => ({ icon, label, run: () => compose(text) }))]);
};
$('starters').innerHTML = `<div class="starter-title">${ic('stars')} Prompt starters</div>
  ${recipes.slice(0, 3).map(([icon, label, text], i) => `<button data-recipe="${i}" title="${esc(text)}">${ic(icon)}${label}${ic('chev')}</button>`).join('')}`;
$('starters').onclick = e => {
  const b = e.target.closest('[data-recipe]');
  if (b) compose(recipes[+b.dataset.recipe][2]);
};
async function runAgent() {
  const prompt = $('prompt').value.trim(); if (!prompt || $('runBtn').disabled) return;
  const sid = S.sid;
  if (!sid) return toast('Choose a session first.', 'warn');
  if (S.conn !== 'connected') return toast('Not connected to the hub', 'bad');
  const agentId = $('agentSel').value;
  if (!agentId) return toast('No agent selected', 'warn');
  $('runBtn').disabled = true;
  const n = composerAttach.count;
  if (n) $('runHint').textContent = `Preparing ${n} attachment${n > 1 ? 's' : ''}…`;
  const submitted = $('prompt').value;
  try {
    await call('run:start', { sid, agentId, prompt, attachments: composerAttach.items });
    if (sid === S.sid && $('prompt').value === submitted) { $('prompt').value = ''; composerAttach.clear(); }
    else if (drafts.get(sid)?.prompt === submitted) Object.assign(drafts.get(sid), { prompt: '', attachments: [] });
  } catch (e) { fail(e); }
  finally { $('runBtn').disabled = false; renderSessions(); }
}
$('runBtn').onclick = runAgent;
$('prompt').onkeydown = (e) => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); runAgent(); } };
// Team chat waits for the hub to confirm, so a message is never silently lost: on failure the
// text stays in the box and the reason is shown.
// While offline, messages wait in an outbox and go out by themselves on reconnect.
let chatSending = false;
const outbox = [];
function renderOutbox() { const q = $('chatQueued'); q.hidden = !outbox.length; q.textContent = outbox.length ? `${outbox.length} queued` : ''; }
async function flushOutbox() {
  while (outbox.length && S.conn === 'connected') {
    const m = outbox[0];
    try { await call('hub:request', { type: 'chat', sid: m.sid, text: m.text }); outbox.shift(); }
    catch (e) { toast(`Queued message not sent: ${e.message || e}`, 'bad', 8000); break; }
  }
  renderOutbox();
}
const sendChat = async () => {
  const box = $('chatIn'), t = box.value.trim();
  if (!t || chatSending) return;
  if (S.conn !== 'connected' && S.sid) { outbox.push({ sid: S.sid, text: t }); box.value = ''; renderOutbox(); toast("You're offline. The message is queued and will send when the hub is back.", 'warn', 4000, { remember: false }); return; }
  if (!S.sid) return toast('No session yet: wait until the app is connected to the hub', 'bad');
  chatSending = true; $('chatBtn').disabled = true;
  try {
    const sid = S.sid;
    await call('hub:request', { type: 'chat', sid, text: t });
    if (S.sid === sid && box.value.trim() === t) box.value = '';
    else if (drafts.get(sid)?.chat.trim() === t) drafts.get(sid).chat = '';
  } catch (e) {
    toast(`Message not sent: ${e.message || e}`, 'bad', 8000);
  } finally { chatSending = false; $('chatBtn').disabled = false; box.focus(); }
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

async function sendFollowUp(runId, text, attachments = []) {
  const clean = String(text || '').trim();
  if (!clean) return { ok: false, error: 'Message cannot be empty.' };
  if (clean.length > 8000) return { ok: false, error: 'Message must be 8000 characters or fewer.' };
  const r = findRun(runId);
  try {
    await call('run:followup', { runId, text: clean, attachments });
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
    if (b.dataset.run === 'changes') await openReview(id);
    if (b.dataset.run === 'revert') {
      const r = findRun(id);
      if (!(await confirmDialog('Revert this shipped change?', `A new commit that undoes "${String(r?.prompt || '').split('\n')[0].slice(0, 120)}" is pushed to dev, and production redeploys without it. History is kept, so you can ship it again later.`, { ok: 'Revert and redeploy', danger: true }))) return;
      b.disabled = true; b.textContent = 'Reverting…';
      await call('run:revert', id);
      toast('Reverted. Production is redeploying without that change.', 'ok', 7000);
      refreshGit(); refreshRepoStatus();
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
      b.disabled = true; b.classList.add('busy');
      if (!needsTeammate) toast('Shipping to dev and production…', '', 3000, { remember: false });
      const ok = await call('run:merge', id);
      if (ok) {
        toast('Shipped to dev. Checks and the production deploy are starting; follow them on the run card.', 'ok', 6000, { action: { label: 'Show', run: () => { setPanel('team', true); selectTeamTab('runs'); } } });
        refreshGit(); renderTree(); refreshRepoStatus();
      } else {
        const after = S.localRuns.find((x) => x.id === id) || S.runs.find((x) => x.id === id);
        if (after?.status === 'conflict' || /conflict|failed|unavailable/i.test(after?.summary || '')) {
          toast(after.summary || 'Ship failed due to conflict or git error', 'bad', 9000, { agent: after?.agent || '', user: after?.user || '' });
        }
        renderRuns(); renderLiveNow();
      }
    }
    if (b.dataset.run === 'discard' && await confirmDialog('Discard this run?', "Its branch and worktree are deleted. This can't be undone.", { ok: 'Discard', danger: true })) await call('run:discard', id);
  } catch (err) { fail(err); renderRuns(); renderLiveNow(); }
}

function renderRuns() {
  const mine = new Map(S.localRuns.map((r) => [r.id, r]));
  const active = S.runs.filter((r) => ['pending', 'running', 'awaiting-merge', 'conflict'].includes(r.status)).length;
  $('cntRuns').textContent = active || '';
  $('actAgentsCount').textContent = active || '';
  renderStatusBar();
  const rv = tabById(S.active); if (rv?.kind === 'review') renderReview(rv);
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
          onSend: async ({ run, text, mode, attachments }) => {
            if (mode === 'followup') return await sendFollowUp(run.id, text, attachments);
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
  const all = [...S.runs, ...S.localRuns.filter((l) => !S.runs.some((h) => h.id === l.id)).map((l) => ({ ...l, user: l.user || S.me?.name }))];
  const isActive = (r) => ['pending', 'running', 'stopping', 'awaiting-merge', 'conflict'].includes(r.status) || (r.user === S.me?.name && mine.get(r.id)?.changed?.length && ['done', 'stopped'].includes(r.status));
  const card = (r) => {
    const local = mine.get(r.id);
    const isMine = r.user === S.me?.name && local;
    const sess = S.sessions.find((s) => s.id === (r.sid || r.session_id));
    const approveMerge = sess ? !!sess.policy?.approveMerge && !sess.policy?.allowSelfApprove : false;
    const touched = r.touched || [];
    const conflicts = r.status === 'conflict' ? extractConflictFiles(r, S.conflictFiles) : [];
    const label = agentDisplayName(r.agent, S.agents);
    const turns = Number(r.turns || 0);
    const ready = isMine && ['done', 'stopped', 'conflict'].includes(r.status) && (local.changed?.length || r.status === 'conflict');
    const acts = [];
    if (ready) acts.push(`<button class="primary" data-run="merge" data-id="${r.id}">${ic('rocket')}${r.status === 'conflict' ? 'Retry ship' : (approveMerge ? 'Request approval to ship' : 'Ship to production')}</button>`);
    if (isMine && ['done', 'stopped', 'awaiting-merge', 'failed', 'conflict'].includes(r.status) && (local.changed?.length || r.status === 'conflict')) acts.push(`<button data-run="changes" data-id="${r.id}">${ic('diff')}Review</button>`);
    if (r.status === 'running') acts.push(`<button data-run="watch" data-id="${r.id}">${ic('eye')}${S.watching.has(r.id) ? 'Stop watching' : 'Watch live'}</button>`);
    if (['pending', 'running'].includes(r.status)) acts.push(`<button data-run="stop" data-id="${r.id}">${ic('stop')}Stop</button>`);
    acts.push(`<button data-chat-run="${esc(r.id)}">${ic('chat')}Chat</button>`);
    if (isMine && r.status === 'merged' && local?.mergedSha) acts.push(`<button class="danger push-right" data-run="revert" data-id="${r.id}" title="Undo this change on dev and redeploy">${ic('undo')}Revert</button>`);
    if (isMine && ['done', 'stopped', 'failed', 'conflict'].includes(r.status)) acts.push(`<button class="danger ghost push-right" data-run="discard" data-id="${r.id}" title="Delete the branch and worktree">${ic('trash')}</button>`);
    const diffstat = local?.diffstat || r.diffstat || '';
    const prompt = String(r.prompt || '').trim();
    // Say why a finished run has no Ship or approval button instead of leaving the card silent.
    const finished = ['done', 'stopped'].includes(r.status);
    const noChanges = finished && (isMine ? !local.changed?.length : (diffstat === 'no changes' || (!diffstat && !touched.length)));
    const hint = noChanges ? 'No file changes, so there is nothing to review or ship. Chat with the agent to ask it to make the change.'
      : finished && r.user !== S.me?.name ? `Only ${r.user} can ship this run: its branch is on their machine.`
      : finished && r.user === S.me?.name && !local ? 'This run finished on another machine. Ship it from there.' : '';
    return `<div class="card run-card ${r.status === 'failed' ? 'bad' : r.status === 'conflict' ? 'conflict' : r.status === 'merged' ? 'shipped' : ''}">
      <div class="rc-top">${agentLogoHtml(r.agent, { label, user: r.user, userColor: colorOf(r.user), size: 20, ringBg: '#17171b' })}<span class="rc-who"><b>${esc(r.user)}</b>${esc(label)}</span>${statusBadge(r.status)}${local?.recovered ? '<span class="badge recovered" title="Brought back after the app restarted">recovered</span>' : ''}${turns > 1 ? `<span class="turns-pill">${turns} turns</span>` : ''}${r.parent ? renderHelperChip(r, '#17171b') : ''}<span class="rc-when" ${r.status === 'running' && r.started ? `data-elapsed="${parseTime(r.started) ?? ''}"` : ''} title="${r.started ? esc(new Date(parseTime(r.started) ?? r.started).toLocaleString()) : ''}">${r.status === 'running' && r.started ? esc(formatElapsed(parseTime(r.started))) : esc(ago(r.started))}</span></div>
      <div class="rc-prompt" title="${esc(prompt)}">${esc(prompt.slice(0, 400))}</div>
      <div class="rc-meta">${r.branch ? `<span>${ic('branch', 'i')}</span><code title="${esc(r.branch)}">${esc(r.branch.split('/').pop())}</code>` : ''}${diffstat ? `<span>${esc(diffstat)}</span>` : touched.length ? `<span>${touched.length} file${touched.length === 1 ? '' : 's'} touched</span>` : ''}</div>
      ${conflicts.length ? `<div class="conflict-files">Conflicted files: ${conflicts.map(esc).join(', ')}</div>` : ''}
      ${r.summary && !['merged', 'reverted'].includes(r.status) ? `<div class="rc-summary">${esc(r.summary.slice(0, 600))}</div>` : ''}
      ${['merged', 'reverted'].includes(r.status) ? shipTrackHtml(r) : ''}
      ${hint ? `<div class="rc-hint">${esc(hint)}</div>` : ''}
      <div class="acts">${acts.join('')}</div></div>`;
  };
  const now = all.filter(isActive), rest = all.filter((r) => !isActive(r));
  tabRuns.innerHTML = all.length
    ? `${now.length ? `<div class="run-group">Needs attention · ${now.length}</div>${now.map(card).join('')}` : ''}${rest.length ? `<div class="run-group">Recent</div>${rest.map(card).join('')}` : ''}`
    : emptyState('bot', 'No agent runs yet', 'Describe a task in the Session tab and an agent works on it in its own branch. You review and ship the result here.', '<button class="primary" data-goto="compose">Start an agent</button>');
  renderTreePresence();
}
const STATUS_LABEL = { pending: 'starting', 'awaiting-merge': 'awaiting approval', done: 'finished', merged: 'shipped', reverted: 'reverted' };
const statusBadge = (st) => `<span class="badge ${esc(st)}">${esc(STATUS_LABEL[st] || st)}</span>`;

// ---- ship tracker: pushed → checks → deploy → live, from the deploy that carries the merge commit
function shipSha(r) {
  const local = S.localRuns.find((x) => x.id === r.id);
  if (local?.mergedSha) return local.mergedSha;
  for (const [sha, rep] of S.repoHistory) if (rep.runId === r.id && !/^Revert/.test(rep.summary || '')) return sha;
  return String(r.summary || '').match(/Pushed ([0-9a-f]{7,40})/)?.[1] || '';
}
const deployFor = (sha) => (sha ? S.deploys.find((d) => d.sha && (d.sha.startsWith(sha) || sha.startsWith(d.sha))) || null : null);
function shipTrackHtml(r) {
  const sha = shipSha(r), d = deployFor(sha);
  // No deploy has ever been reported for this project: it has no pipeline, so don't show checks as running.
  if (!d && !S.deploys.length && r.status !== 'reverted') {
    return `<div class="ship-track" title="${sha ? `Commit ${esc(shortSha(sha))} on dev` : ''}"><span class="st-step done"><span class="k">${ic('check')}</span>Pushed to dev</span></div>
    <div class="ship-live" style="color:var(--dim)">This project has no deploy pipeline, so nothing goes to production automatically.</div>`;
  }
  const steps = [['Pushed', 'done']];
  const labels = { checks: 'Checks', deploy: 'Deploy', promote: 'Live' };
  const idx = d ? DEPLOY_STAGES.indexOf(d.stage) : -1;
  DEPLOY_STAGES.forEach((st, i) => {
    let state = '';
    if (!d) state = i === 0 ? 'run' : '';
    else if (i < idx) state = 'done';
    else if (i === idx) state = d.status === 'passed' ? 'done' : d.status === 'failed' ? 'fail' : 'run';
    steps.push([labels[st], state]);
  });
  const html = steps.map(([l, st], i) => `${i ? `<span class="st-line ${st === 'done' ? 'done' : st === 'run' || st === 'fail' ? 'run' : ''}"></span>` : ''}<span class="st-step ${st}"><span class="k">${st === 'done' ? ic('check') : st === 'fail' ? ic('x') : ''}</span>${l}</span>`).join('');
  const live = d && d.stage === 'promote' && d.status === 'passed';
  const links = d ? deployLinks(d) : [];
  return `<div class="ship-track" title="${sha ? `Commit ${esc(shortSha(sha))} on dev` : ''}">${html}</div>
    ${r.status === 'reverted' ? `<div class="ship-live" style="color:var(--warn-ink)">${ic('undo')} Reverted${r.summary ? `: ${esc(r.summary)}` : ''}</div>` : live ? `<div class="ship-live">${ic('check')} Live in production ${links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`).join('')}</div>`
      : d?.status === 'failed' ? `<div class="ship-live" style="color:var(--bad-ink)">${ic('alert')} Failed at ${esc(d.stage)}${d.message ? `: ${esc(d.message)}` : ''} ${d.runUrl ? `<a href="${esc(d.runUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--bad-ink);border-color:rgb(240 96 106 / .35);background:rgb(240 96 106 / .08)">Logs ↗</a>` : ''}</div>`
      : `<div class="ship-live" style="color:var(--dim)">${d ? `${esc(labels[d.stage])} ${esc(d.status)}…` : 'Waiting for the deploy pipeline to pick it up…'}</div>`}`;
}

// ---- review: every file an agent changed, side by side, with Ship one click away
async function openReview(runId) {
  const r = findRun(runId); if (!r) return;
  const id = 'r:' + runId;
  let t = tabById(id);
  if (!t) {
    let files; try { files = await call('run:changes', runId); } catch (e) { return fail(e); }
    t = { id, kind: 'review', runId, title: `Review: ${agentShortName(r.agent, S.agents)}`, agent: r.agent, user: r.user, files, sel: -1, models: [], cache: new Map() };
    S.tabs.push(t);
  }
  activate(id);
  if (t.sel < 0 && t.files.length) selectReviewFile(t, 0);
}
function reviewBar(add, del) {
  const tot = (add || 0) + (del || 0); if (!tot) return '';
  const a = Math.round((add / tot) * 5);
  return `<span class="rv-bar">${[0, 1, 2, 3, 4].map((i) => `<i class="${i < a ? 'a' : 'd'}"></i>`).join('')}</span>`;
}
function renderReview(t) {
  const host = $('reviewHost');
  if (!host.querySelector('.rv-diff')) {
    host.innerHTML = '<div class="rv-head"></div><div class="rv-files" tabindex="0" aria-label="Changed files"></div><div class="rv-diff"><div id="rvDiffHost"></div></div>';
    reviewDiff = monaco.editor.createDiffEditor(host.querySelector('#rvDiffHost'), { theme: editorTheme(), automaticLayout: true, readOnly: true, originalEditable: false, renderSideBySide: localStorage.getItem('reviewInline') !== '1', fontFamily: editorFont, fontLigatures: true, fontSize: Number(S.cfg?.editorFontSize) || 13, renderOverviewRuler: true, hideUnchangedRegions: { enabled: true } });
    host.querySelector('.rv-files').onkeydown = (e) => {
      const tt = tabById(S.active); if (tt?.kind !== 'review') return;
      if (['ArrowDown', 'j'].includes(e.key)) { e.preventDefault(); selectReviewFile(tt, Math.min(tt.files.length - 1, tt.sel + 1)); }
      if (['ArrowUp', 'k'].includes(e.key)) { e.preventDefault(); selectReviewFile(tt, Math.max(0, tt.sel - 1)); }
    };
  }
  const r = findRun(t.runId) || {};
  const local = S.localRuns.find((x) => x.id === t.runId);
  const add = t.files.reduce((n, f) => n + (f.add || 0), 0), del = t.files.reduce((n, f) => n + (f.del || 0), 0);
  const sess = S.sessions.find((s) => s.id === (r.sid || r.session_id));
  const needsTeammate = sess ? !!sess.policy?.approveMerge && !sess.policy?.allowSelfApprove : false;
  const canShip = local && ['done', 'stopped', 'conflict'].includes(r.status);
  host.querySelector('.rv-head').innerHTML = `${agentLogoHtml(r.agent, { label: agentDisplayName(r.agent, S.agents), user: r.user, userColor: colorOf(r.user || ''), size: 26, ringBg: '#17171b' })}
    <div class="rv-title"><b title="${esc(r.prompt || '')}">${esc(String(r.prompt || '').split('\n')[0].slice(0, 160))}</b>
    <span>${esc(r.user || '')} · ${esc(agentDisplayName(r.agent, S.agents))} ${statusBadge(r.status)} <span class="rv-stat">${t.files.length} file${t.files.length === 1 ? '' : 's'} · <span class="rv-add">+${add}</span> <span class="rv-del">−${del}</span></span></span></div>
    <div class="rv-acts">
      <button class="ghost" id="rvMode" title="Switch between side by side and inline">${localStorage.getItem('reviewInline') === '1' ? 'Side by side' : 'Inline'}</button>
      <button data-chat-run="${esc(t.runId)}">${ic('chat')}Chat</button>
      ${canShip ? `<button class="danger ghost" data-run="discard" data-id="${esc(t.runId)}" title="Delete the branch and worktree">${ic('trash')}Discard</button>
      <button class="primary" data-run="merge" data-id="${esc(t.runId)}">${ic('rocket')}${r.status === 'conflict' ? 'Retry ship' : needsTeammate ? 'Request approval to ship' : 'Ship to production'}</button>` : ''}
    </div>
    ${['merged', 'reverted'].includes(r.status) ? `<div style="flex-basis:100%">${shipTrackHtml(r)}</div>` : ''}`;
  host.querySelector('.rv-head').style.flexWrap = 'wrap';
  host.querySelector('.rv-files').innerHTML = `<div class="rv-hint">↑ ↓ to move between files</div>` + t.files.map((f, i) => {
    const st = (f.status || '?')[0];
    return `<div class="rv-file ${i === t.sel ? 'sel' : ''}" data-i="${i}" title="${esc(f.path)}"><span class="st st-${esc(st)}">${esc(st)}</span>${fileIcon(f.path.split('/').pop())}<span class="p">${esc(f.path)}</span><span class="n"><span class="rv-add">+${f.add ?? '·'}</span> <span class="rv-del">−${f.del ?? '·'}</span></span></div>`;
  }).join('');
}
$('reviewHost').addEventListener('click', (e) => {
  const t = tabById(S.active); if (t?.kind !== 'review') return;
  const f = e.target.closest('.rv-file'); if (f) return selectReviewFile(t, +f.dataset.i);
  if (e.target.closest('#rvMode')) { const inline = localStorage.getItem('reviewInline') !== '1'; localStorage.setItem('reviewInline', inline ? '1' : '0'); reviewDiff.updateOptions({ renderSideBySide: !inline }); renderReview(t); return; }
  const chat = e.target.closest('[data-chat-run]'); if (chat) return openRunChat(chat.dataset.chatRun);
  const b = e.target.closest('[data-run]'); if (b) handleRunAction(b).then(() => tabById(S.active)?.kind === 'review' && renderReview(tabById(S.active)));
});
async function selectReviewFile(t, i) {
  const f = t.files[i]; if (!f) return;
  t.sel = i;
  $('reviewHost').querySelectorAll('.rv-file').forEach((n) => n.classList.toggle('sel', +n.dataset.i === i));
  $('reviewHost').querySelector('.rv-file.sel')?.scrollIntoView({ block: 'nearest' });
  let pair = t.cache.get(f.path);
  if (!pair) { try { pair = await call('run:fileAt', { runId: t.runId, path: f.path }); } catch (e) { return fail(e); } t.cache.set(f.path, pair); }
  if (t.sel !== i || S.active !== t.id) return;
  const uri = monaco.Uri.file('/' + f.path);
  const prev = t.models;
  const original = monaco.editor.createModel(pair.base, undefined, uri.with({ scheme: 'rvorig', query: t.id + i }));
  const modified = monaco.editor.createModel(pair.head, undefined, uri.with({ scheme: 'rvmod', query: t.id + i }));
  t.models = [original, modified];
  reviewDiff.setModel({ original, modified });
  for (const m of prev) m.dispose();
}
$('tab-runs').onclick = (e) => {
  if (e.target.closest('[data-goto="compose"]')) { selectTeamTab('session'); return $('prompt').focus(); }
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
    || emptyState('check', 'All clear', 'Nothing is waiting for approval. Requests from teammates show up here, and on the bell.');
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
  }).join('') || emptyState('note', 'No team memory yet', 'Notes and handoffs pinned to files help every teammate and agent. Agents can add them too.');
  renderCrumbs();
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
  if (busy && !(await confirmDialog('Restart now?', `${busy} agent run${busy > 1 ? 's are' : ' is'} still working. Restarting stops ${busy > 1 ? 'them' : 'it'}. Finished work stays on its branch and comes back after the restart.`, { ok: 'Restart' }))) return;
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
  if (u.status === 'ready' && was !== 'ready') toast(`Podspace v${u.latest?.version} is downloaded. Click "Restart to update" in the title bar.`, 'ok', 10000);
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
  const sections = [['general', 'General', 'gear'], ['appearance', 'Appearance', 'palette'], ['editor', 'Editor', 'file'], ['agents', 'Agents', 'bot'], ['updates', 'Updates', 'download'],
    ...(isAdmin ? [['team', 'Team', 'users']] : []), ['account', 'Account', 'user'], ['about', 'About', 'info']];
  const close = modal(`<nav class="st-nav"><div class="st-title">SETTINGS</div>${sections.map(([id, label, icon]) => `<button data-sec="${id}">${ic(icon)}${label}${id === 'updates' && ['available', 'ready'].includes(S.update?.status) ? '<span class="st-dot"></span>' : ''}</button>`).join('')}</nav><div class="st-body" id="stBody"></div>`, (box) => {
    const body = box.querySelector('#stBody');
    const toggleRow = (id, title, sub, on) => `<label class="st-row"><div><b>${title}</b><span class="dim">${sub}</span></div><input type="checkbox" id="${id}" ${on ? 'checked' : ''}></label>`;
    const save = async (patch) => { S.cfg = await call('config:set', patch); applyAppearance(S.cfg); };
    const draw = (sec) => {
      box.querySelectorAll('.st-nav button').forEach((b) => b.classList.toggle('on', b.dataset.sec === sec));
      const navOn = box.querySelector('.st-nav button.on');
      if (!document.activeElement || document.activeElement === document.body || box.querySelector('.st-nav').contains(document.activeElement)) requestAnimationFrame(() => navOn?.focus({ focusVisible: false }));
      const u = S.update || {};
      const theme = S.cfg.theme || 'dark', accent = S.cfg.accent || 'ice';
      const html = {
        general: `<h3>General</h3>
          ${toggleRow('stReopen', 'Reopen last project on start', 'Skip Home and open the most recent folder.', localStorage.getItem('autoOpenLast') !== '0')}
          ${toggleRow('stNotify', 'Desktop notifications', 'Deploy results, approvals and messages that need you.', localStorage.getItem('notify') !== '0')}
          <div class="st-row"><div><b>Project</b><span class="dim">${esc(S.info?.root || 'No folder open')}</span></div><button id="stFolder">Switch project</button></div>
          <div class="st-row"><div><b>Guided tour</b><span class="dim">A one-minute walk through the main parts of the app.</span></div><button id="stTour">Start tour</button></div>`,
        appearance: `<h3>Appearance</h3>
          <h4>Theme</h4>
          <div class="theme-grid">${THEMES.map((t) => `<button class="theme-card ${theme === t.id ? 'on' : ''}" data-theme="${t.id}" aria-pressed="${theme === t.id}">
            <span class="theme-prev" style="background:${t.preview || t.vars?.['--bg'] || '#0a0a0a'}">${t.scene ? `<canvas data-scene="${t.scene}" width="240" height="132"></canvas>` : ''}
              <span class="theme-chips">${(t.dots || [t.vars['--acc'], t.vars['--acc2'], t.vars['--acc3']].map((c) => `rgb(${c})`)).map((c) => `<i style="background:${c}"></i>`).join('')}</span>
              ${t.scene ? '<span class="theme-live">Live</span>' : ''}</span>
            <span class="theme-name">${esc(t.name)}</span><span class="theme-blurb">${esc(t.blurb)}</span></button>`).join('')}</div>
          ${toggleRow('stAnimBg', 'Animated background', 'Let the background of themes like Abyss, Nebula and Aurora move. It pauses while Podspace is in the background.', S.cfg.animatedBg !== false)}
          <h4>Window</h4>
          <div class="st-row"><div><b>Surfaces</b><span class="dim">Glass lets animated backgrounds show through panels. Solid is plainer and lightest on the graphics card.</span></div>
            <div class="seg" style="flex:none"><button data-surface="glass" class="${S.cfg.surface !== 'solid' ? 'on' : ''}">Glass</button><button data-surface="solid" class="${S.cfg.surface === 'solid' ? 'on' : ''}">Solid</button></div></div>
          ${toggleRow('stSee', 'See-through window', `Lets your desktop's own blur show behind the app (Hyprland, KDE, GNOME with blur). Takes effect after a restart.${S.appInfo?.seeThrough ? ' On now.' : ''}`, !!S.cfg.seeThrough)}
          <div class="st-row"><div><b>Interface size</b><span class="dim">Also Ctrl + and Ctrl −. Ctrl 0 resets.</span></div><div class="range"><input type="range" id="stScale" min="0.8" max="1.5" step="0.05" value="${Number(S.cfg.uiScale) || 1}"><span id="stScaleV">${Math.round((Number(S.cfg.uiScale) || 1) * 100)}%</span></div></div>
          ${toggleRow('stCalm', 'Reduce motion', 'Stills the theme backgrounds, the boot animation and transitions.', S.cfg.reduceMotion)}
          <h4>Layout</h4>
          ${toggleRow('stSide', 'Show sidebar', 'Explorer, search and source control (Ctrl+B).', !document.body.classList.contains('no-sidebar'))}
          ${toggleRow('stTeam', 'Show team panel', 'Live now, session, deploys, agents, approvals (Ctrl+Alt+B).', !document.body.classList.contains('no-team'))}
          <div class="st-actions"><button id="stResetLayout">Reset panel sizes</button></div>`,
        editor: `<h3>Editor</h3>
          <div class="st-row"><div><b>Font size</b><span class="dim">Geist Mono. Ctrl + mouse wheel zooms the editor only.</span></div><div class="range"><input type="range" id="stFont" min="10" max="22" step="1" value="${Number(S.cfg.editorFontSize) || 13}"><span id="stFontV">${Number(S.cfg.editorFontSize) || 13}px</span></div></div>
          ${toggleRow('stAuto', 'Autosave', 'Keeps your disk in sync with live edits.', S.cfg.autosave)}
          ${toggleRow('stMini', 'Minimap', 'The code overview on the right edge.', S.cfg.minimap !== false)}
          ${toggleRow('stWrap', 'Wrap long lines', 'Wrap instead of scrolling sideways.', !!S.cfg.wordWrap)}`,
        agents: `<h3>Agents on this laptop</h3>
          ${S.agents.map((a) => `<div class="agent-row">${agentLogoHtml(a.id, { label: a.label, size: 18 })}<span>${esc(a.label)} <span class="dim small">${esc(a.command)}</span></span>${a.installed ? '<span class="ok">Installed</span>' : '<span class="no">Not found</span>'}</div>`).join('')}
          <p class="dim small">Sign in to each CLI once in a normal terminal (claude, codex, agy) with your own plan. Add other CLI agents as JSON, e.g. [{"id":"aider","label":"Aider","command":"aider","args":["--yes","--message","{prompt}"]}]</p>
          <textarea id="stAgents" rows="5" style="font-family:var(--mono);font-size:12px">${esc(JSON.stringify(S.cfg.customAgents || [], null, 1))}</textarea>
          <div class="st-actions"><button class="primary" id="stAgentsSave">Save agents</button></div>`,
        updates: `<h3>Updates</h3>
          <div class="upd-hero is-${esc(u.status || 'idle')}">${pixelMark('pixmark')}
            <div style="flex:1;min-width:0"><div class="upd-ver">v${esc(S.appInfo?.version || u.current || '?')}</div>
            <div class="upd-state">${{
              idle: 'Not checked yet.', checking: 'Checking the hub for a new version…',
              current: `You're on the latest version.${u.checkedAt ? ` Checked ${agoVerbose(u.checkedAt)}.` : ''}`,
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
            ${u.previous?.version ? `<button id="stRollback" title="Go back to the version you had before the last update">${ic('undo')}Go back to v${esc(u.previous.version)}</button>` : ''}
          </div>
          ${u.canInstall === false ? '<p class="dim small">This copy runs from source, so it can check for updates but not install them. Install the AppImage to update in one click.</p>' : ''}
          ${toggleRow('stAutoUpd', 'Install updates automatically', 'Checks every few hours and downloads new versions in the background. You choose when to restart; running agents are never interrupted.', S.cfg.autoUpdate !== false)}
          <div class="st-row"><div><b>Update channel</b><span class="dim">Beta gets new versions first, for testing. Stable is for everyday work.</span></div>
            <div class="seg" style="flex:none"><button data-chan="stable" class="${(S.cfg.updateChannel || 'stable') === 'stable' ? 'on' : ''}">Stable</button><button data-chan="beta" class="${S.cfg.updateChannel === 'beta' ? 'on' : ''}">Beta</button></div></div>`,
        team: `<h3>Team</h3><div class="st-actions"><button id="stInvite">${ic('ticket')}Create invite code</button><button id="stUsers">${ic('users')}Manage people</button></div><div id="stOut"></div>`,
        account: `<h3>Account</h3>
          <div class="st-row">${avatarHtml(S.me?.name || S.cfg.name || '?', colorOf(S.me?.name || S.cfg.name || '?'), 40)}<div><b>${esc(S.me?.name || S.cfg.name || 'Not signed in')}</b><span class="dim">${esc(S.me?.role || '')} on ${esc(S.cfg.hubUrl || 'no hub')}</span></div><span class="conn ${S.conn === 'connected' ? 'on' : ''}">${esc(S.conn || 'offline')}</span></div>
          <div class="st-actions"><button class="danger" id="stOutBtn">${ic('logout')}Sign out</button></div>`,
        about: `<h3>About</h3>
          <div class="upd-hero">${pixelMark('pixmark')}<div><div class="upd-ver">Podspace</div><div class="upd-state">Version ${esc(S.appInfo?.version || '?')}${S.update?.channel === 'beta' ? ' · beta channel' : ''}</div></div></div>
          <div class="about-grid"><span>Electron</span><span>${esc(S.appInfo?.electron || '')}</span><span>Chromium</span><span>${esc(S.appInfo?.chrome || '')}</span><span>Desktop</span><span>${esc(S.appInfo?.desktop || S.appInfo?.platform || '')}</span><span>Hub</span><span>${esc(S.cfg.hubUrl || '—')}</span><span>Logs</span><span>${esc(S.appInfo?.logs || '')}</span></div>
          <div class="st-actions"><button id="stNews">${ic('sparkle')}What's new</button><button id="stKeys">${ic('keyboard')}Keyboard shortcuts</button><button id="stLogs">${ic('folder')}Open logs folder</button><button id="stDiag">${ic('copy')}Copy diagnostics</button></div>`,
      }[sec];
      body.innerHTML = `<div class="st-sec" data-sec="${sec}">${html}</div>`;
      const on = (id, ev, fn) => { const n = body.querySelector('#' + id); if (n) n[ev] = fn; };
      on('stAuto', 'onchange', (e) => save({ autosave: e.target.checked }));
      on('stMini', 'onchange', (e) => save({ minimap: e.target.checked }));
      on('stWrap', 'onchange', (e) => save({ wordWrap: e.target.checked }));
      on('stFont', 'oninput', (e) => { body.querySelector('#stFontV').textContent = `${e.target.value}px`; editor.updateOptions({ fontSize: +e.target.value }); });
      on('stFont', 'onchange', (e) => save({ editorFontSize: +e.target.value }));
      on('stReopen', 'onchange', (e) => localStorage.setItem('autoOpenLast', e.target.checked ? '1' : '0'));
      on('stNotify', 'onchange', (e) => localStorage.setItem('notify', e.target.checked ? '1' : '0'));
      on('stFolder', 'onclick', () => { close(); showHome(); });
      on('stTour', 'onclick', () => { close(); startTour(); });
      body.querySelectorAll('[data-theme]').forEach((b) => { b.onclick = async () => { await save({ theme: b.dataset.theme }); draw('appearance'); }; });
      body.querySelectorAll('canvas[data-scene]').forEach((c) => { try { snapshot(c.dataset.scene, c); } catch {} });
      on('stAnimBg', 'onchange', (e) => save({ animatedBg: e.target.checked }));
      body.querySelectorAll('[data-accent]').forEach((b) => { b.onclick = async () => { await save({ accent: b.dataset.accent }); draw('appearance'); }; });
      body.querySelectorAll('[data-surface]').forEach((b) => { b.onclick = async () => { await save({ surface: b.dataset.surface }); draw('appearance'); }; });
      body.querySelectorAll('[data-chan]').forEach((b) => { b.onclick = async () => { await save({ updateChannel: b.dataset.chan }); call('update:check').catch(() => {}).finally(async () => { S.update = await call('update:state'); draw('updates'); renderUpdateBadge(); }); }; });
      on('stSee', 'onchange', async (e) => {
        await save({ seeThrough: e.target.checked });
        if (await confirmDialog('Restart to apply?', 'The see-through window takes effect after the app restarts. Running agents are stopped; finished work comes back.', { ok: 'Restart now', cancel: 'Later' })) call('app:relaunch');
      });
      on('stScale', 'oninput', (e) => { body.querySelector('#stScaleV').textContent = `${Math.round(e.target.value * 100)}%`; });
      on('stScale', 'onchange', (e) => setUiScale(+e.target.value));
      on('stCalm', 'onchange', (e) => save({ reduceMotion: e.target.checked }));
      on('stSide', 'onchange', (e) => setPanel('sidebar', e.target.checked));
      on('stTeam', 'onchange', (e) => setPanel('team', e.target.checked));
      on('stResetLayout', 'onclick', () => { for (const k of ['size.side', 'size.team', 'size.term']) localStorage.removeItem(k); location.reload(); });
      on('stAgentsSave', 'onclick', async () => {
        let custom; try { custom = JSON.parse(body.querySelector('#stAgents').value || '[]'); if (!Array.isArray(custom)) throw new Error(); } catch { return toast('Custom agents must be a JSON list', 'bad'); }
        await save({ customAgents: custom });
        S.agents = await call('agents:list'); renderAgentPicker(); renderSessions(); toast('Agents saved', 'ok', 1800); draw('agents');
      });
      on('stCheck', 'onclick', async () => { try { await call('update:check'); } catch (e) { /* shown in the panel */ } S.update = await call('update:state'); draw('updates'); renderUpdateBadge(); });
      on('stUpdate', 'onclick', () => updateNow());
      on('stRestart', 'onclick', () => restartForUpdate());
      on('stRollback', 'onclick', async () => {
        if (!(await confirmDialog(`Go back to v${u.previous.version}?`, 'The app restarts into the version you had before the last update. Automatic updates will offer the newer version again later; turn them off first if you want to stay.', { ok: 'Go back and restart' }))) return;
        call('update:rollback').catch(fail);
      });
      on('stAutoUpd', 'onchange', (e) => save({ autoUpdate: e.target.checked }));
      on('stOutBtn', 'onclick', async () => { if (!(await confirmDialog('Sign out of the hub on this laptop?', 'You can sign in again with an invite code or token.', { ok: 'Sign out', danger: true }))) return; S.cfg = await call('auth:signout'); close(); showSignIn(); });
      on('stNews', 'onclick', () => showWhatsNew());
      on('stKeys', 'onclick', () => showShortcuts());
      on('stLogs', 'onclick', () => call('app:openLogs'));
      on('stDiag', 'onclick', () => {
        const d = { version: S.appInfo?.version, electron: S.appInfo?.electron, desktop: S.appInfo?.desktop, conn: S.conn, hub: S.cfg.hubUrl, project: S.info?.project, update: { status: S.update?.status, channel: S.update?.channel, error: S.update?.error }, theme: S.cfg.theme, surface: S.cfg.surface };
        navigator.clipboard.writeText(JSON.stringify(d, null, 2)); toast('Diagnostics copied (no tokens or code included)', 'ok', 2500, { remember: false });
      });
      on('stInvite', 'onclick', async () => {
        try { const r = await call('hub:request', { type: 'admin.invite' });
          body.querySelector('#stOut').innerHTML = `<p>Send this single-use code (valid 72 hours) to a teammate with the hub address:</p><pre>${esc(r.code)}</pre><button id="stCopyInv">${ic('copy')}Copy</button>`;
          body.querySelector('#stCopyInv').onclick = () => { navigator.clipboard.writeText(r.code); toast('Invite code copied', 'ok', 1500, { remember: false }); };
        } catch (e) { fail(e); }
      });
      on('stUsers', 'onclick', async () => {
        const out = body.querySelector('#stOut');
        const drawUsers = (users) => { out.innerHTML = users.map((u) => `<div class="agent-row">${avatarHtml(u.name, colorOf(u.name), 22)}<span style="flex:1">${esc(u.name)} <span class="dim small">${esc(u.role)}${u.disabled ? ' · disabled' : ''}</span></span>${u.name !== S.me.name ? `<button data-uid="${u.id}" data-dis="${u.disabled ? '' : '1'}">${u.disabled ? 'Enable' : 'Disable'}</button>` : ''}</div>`).join(''); };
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
  }, { cls: 'settings' });
  return close;
}
$('tbSettings').onclick = () => openSettings();
$('sbTheme').onclick = () => call('config:set', { theme: isLight() ? 'dark' : 'light' }).then((c) => { S.cfg = c; applyAppearance(c); });

// ---------------------------------------------------------------- command palette: one box for everything (Ctrl+K)
// Prefixes: > commands · @ people · # sessions · ! agent runs · : go to line. No prefix: everything.
const recentCmds = () => { try { return JSON.parse(localStorage.getItem('recentCmds') || '[]'); } catch { return []; } };
function paletteCommands() {
  const C = (label, icon, kbd, run, sub = '') => ({ group: 'Commands', label, icon, kbd, run, sub });
  return [
    ...(S.info ? [
      C('Project overview', 'overview', 'Ctrl Alt O', () => activate('__overview')),
      C('Focus sprint', 'clock', '', overview.sprint.show),
      C('Reopen closed file', 'undo', 'Ctrl ⇧ T', overview.reopen),
      C('Save tab set…', 'layers', '', overview.saveSet),
      C('Toggle line bookmark', 'bookmark', 'Ctrl Alt L', overview.toggleMark),
      C('Reference code in agent prompt', 'code', 'Ctrl Alt I', addReference),
    ] : []),
    C('Settings', 'gear', 'Ctrl ,', () => openSettings()),
    C('Appearance: theme and size', 'palette', '', () => openSettings('appearance')),
    C('Toggle light / dark theme', 'sun', '', () => $('sbTheme').click()),
    ...THEMES.map((t) => C(`Theme: ${t.name}`, 'palette', '', () => call('config:set', { theme: t.id }).then((c) => { S.cfg = c; applyAppearance(c); }), t.blurb)),
    C('Check for updates', 'download', '', () => openSettings('updates').then(() => call('update:check').catch(() => {}))),
    C('Team map', 'map', 'Ctrl M', () => activate(null)),
    C('Home: switch project', 'folderOpen', '', () => showHome()),
    C('Open folder…', 'folder', '', () => pickFolder()),
    C('Toggle terminal', 'terminal', 'Ctrl J', () => toggleTerminal()),
    C('Toggle sidebar', 'sidebar', 'Ctrl B', () => togglePanel('sidebar')),
    C('Toggle team panel', 'panel', 'Ctrl Alt B', () => togglePanel('team')),
    C('Focus mode', 'focus', 'Ctrl Alt F', () => setFocusMode(!document.body.classList.contains('focus'))),
    C('Layout: coding', 'layers', '', () => layout('code')),
    C('Layout: reviewing agents', 'layers', '', () => layout('review')),
    C('Layout: terminal', 'layers', '', () => layout('terminal')),
    C('Explorer', 'file', 'Ctrl ⇧ E', () => showView('files')),
    C('Search in files', 'search', 'Ctrl ⇧ F', () => showView('search')),
    C('Source control', 'branch', 'Ctrl ⇧ G', () => showView('git')),
    C('Run an agent', 'bot', '', () => { setPanel('team', true); selectTeamTab('session'); $('prompt').focus(); }),
    C('Agents: review and ship', 'rocket', 'Alt 3', () => { setPanel('team', true); selectTeamTab('runs'); }),
    C('Approvals', 'shield', 'Alt 4', () => { setPanel('team', true); selectTeamTab('approvals'); }),
    C('Deploys', 'globe', 'Alt 2', () => { setPanel('team', true); selectTeamTab('deploys'); }),
    C('Team memory and handoffs', 'note', 'Alt 5', () => { setPanel('team', true); selectTeamTab('memory'); }),
    C('New team note or handoff', 'pin', '', () => noteDialog({})),
    C('Pull latest dev', 'download', '', () => ($('repoPullBtn').disabled ? toast('Nothing to pull right now', '', 2500) : $('repoPullBtn').click())),
    C('Notifications', 'bell', '', () => toggleNotifPanel()),
    C('Keyboard shortcuts', 'keyboard', 'Ctrl /', () => showShortcuts()),
    C("What's new", 'sparkle', '', () => showWhatsNew()),
    C('Take the tour', 'sparkle', '', () => startTour()),
    C('Bigger interface', 'plus', 'Ctrl +', () => setUiScale((Number(S.cfg?.uiScale) || 1) + 0.05)),
    C('Smaller interface', 'plus', 'Ctrl −', () => setUiScale((Number(S.cfg?.uiScale) || 1) - 0.05)),
    C('Full screen', 'monitor', 'F11', () => call('win:fullscreen')),
    C('Reload window', 'refresh', '', () => location.reload()),
    ...(S.following ? [C(`Stop following ${S.following}`, 'eyeOff', 'Esc', () => setFollow(null))] : []),
  ];
}
async function commandPalette(prefix = '') {
  let sel = 0, items = [];
  const files = S.info ? await walkFiles() : [];
  const close = modal(`<div class="cp-input">${ic('search')}<input id="cpIn" placeholder="Search files, commands, agents, people…" spellcheck="false" autocomplete="off"></div>
    <div class="cp-tip"><span><b>&gt;</b> commands</span><span><b>@</b> people</span><span><b>!</b> agent runs</span><span><b>#</b> sessions</span><span><b>:</b> go to line</span><span style="margin-left:auto">↑ ↓ to choose · ↵ to open</span></div>
    <div id="cpList" role="listbox"></div>`, (box) => {
    const i = box.querySelector('#cpIn'), list = box.querySelector('#cpList');
    i.value = prefix;
    const build = () => {
      const raw = i.value; const p = /^[>@#!:]/.test(raw) ? raw[0] : ''; const q = (p ? raw.slice(1) : raw).trim();
      if (p === ':') {
        const n = parseInt(q, 10); const t = tabById(S.active);
        return t?.kind === 'file' ? [{ group: 'Go to line', label: n ? `Go to line ${n}` : 'Type a line number', icon: 'chev', run: () => n && (activate(t.id), editor.revealLineInCenter(n), editor.setPosition({ lineNumber: n, column: 1 }), editor.focus()) }] : [];
      }
      const out = [];
      const add = (arr, limit) => { const scored = arr.map((it) => ({ it, m: fuzzy(it.label, q) })).filter((x) => x.m).sort((a, b) => b.m.score - a.m.score).slice(0, limit); for (const { it, m } of scored) out.push({ ...it, html: m.html }); };
      if (!p || p === '>') {
        const cmds = paletteCommands(); const rec = recentCmds();
        if (!q && !p) add(cmds.filter((c) => rec.includes(c.label)).sort((a, b) => rec.indexOf(a.label) - rec.indexOf(b.label)).map((c) => ({ ...c, group: 'Recent' })), 5);
        add(cmds, p ? 40 : q ? 8 : 6);
      }
      if (!p && S.info) {
        add(overview.palette(), 8);
        const fl = files.map((f) => ({ group: 'Files', label: f, icon: null, fileIcon: f.split('/').pop(), run: () => openFile(f) }));
        // Rank by file name first, then path.
        const scored = fl.map((it) => ({ it, m: fuzzy(it.label.split('/').pop(), q) || fuzzy(it.label, q) })).filter((x) => x.m).sort((a, b) => b.m.score - a.m.score).slice(0, q ? 30 : 8);
        for (const { it } of scored) out.push({ ...it, html: fuzzy(it.label, q)?.html || esc(it.label) });
      }
      if (!p || p === '!') {
        const runs = [...S.runs].slice(0, 40).map((r) => ({ group: 'Agent runs', label: `${String(r.prompt || '').split('\n')[0].slice(0, 90)}`, sub: `${r.user} · ${agentShortName(r.agent, S.agents)} · ${STATUS_LABEL[r.status] || r.status}`, agentIcon: r, run: () => (S.localRuns.some((l) => l.id === r.id && l.changed?.length) && ['done', 'stopped', 'conflict', 'merged'].includes(r.status) ? openReview(r.id) : openRunChat(r.id)) }));
        add(runs, p ? 30 : q ? 5 : 3);
      }
      if (!p || p === '@') {
        const people = [...new Set(S.users.map((u) => u.name))].filter((n) => n !== S.me?.name).map((n) => ({ group: 'People', label: n, sub: S.users.find((u) => u.name === n)?.file || 'online', person: n, run: () => setFollow(n) }));
        add(people, 10);
      }
      if (!p || p === '#') add(S.sessions.map((s) => ({ group: 'Sessions', label: `# ${s.name}`, icon: 'hash', run: () => { setPanel('team', true); selectTeamTab('session'); openSession(s.id); } })), p ? 20 : 3);
      return out;
    };
    const draw = () => {
      items = build(); sel = Math.max(0, Math.min(sel, items.length - 1));
      let g = '';
      list.innerHTML = items.length ? items.map((it, j) => {
        const head = it.group !== g ? `<div class="cp-group">${esc((g = it.group))}</div>` : '';
        const lead = it.fileIcon ? fileIcon(it.fileIcon) : it.person ? avatarHtml(it.person, colorOf(it.person), 24) : it.agentIcon ? agentLogoHtml(it.agentIcon.agent, { label: agentDisplayName(it.agentIcon.agent, S.agents), user: it.agentIcon.user, userColor: colorOf(it.agentIcon.user), size: 20, ringBg: '#151823' }) : `<span class="cp-ic">${ic(it.icon || 'cmd')}</span>`;
        return `${head}<div class="qo cp-item ${j === sel ? 'sel' : ''}" data-j="${j}" role="option">${lead}<span class="cp-main"><span>${it.html || esc(it.label)}</span>${it.sub ? `<span class="cp-sub">${esc(it.sub)}</span>` : ''}</span>${it.kbd ? `<span class="cp-kind"><kbd>${esc(it.kbd)}</kbd></span>` : ''}</div>`;
      }).join('') : `<div class="cp-empty">Nothing matches "${esc(i.value)}".</div>`;
      list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
    };
    const runItem = (it) => {
      if (!it) return;
      if (it.group === 'Commands' || it.group === 'Recent') localStorage.setItem('recentCmds', JSON.stringify([it.label, ...recentCmds().filter((x) => x !== it.label)].slice(0, 8)));
      close(); try { it.run(); } catch (e) { fail(e); }
    };
    i.oninput = () => { sel = 0; draw(); };
    i.onkeydown = (e) => {
      if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, items.length - 1); e.preventDefault(); draw(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); e.preventDefault(); draw(); }
      else if (e.key === 'Enter') { e.preventDefault(); runItem(items[sel]); }
      else if (e.key === 'Escape') { close(); }
    };
    list.onclick = (e) => { const j = e.target.closest('[data-j]')?.dataset.j; if (j != null) runItem(items[+j]); };
    list.onmousemove = (e) => { const j = e.target.closest('[data-j]')?.dataset.j; if (j != null && +j !== sel) { sel = +j; list.querySelectorAll('.cp-item').forEach((n) => n.classList.toggle('sel', +n.dataset.j === sel)); } };
    draw(); i.focus(); i.setSelectionRange(i.value.length, i.value.length);
  }, { cls: 'palette' });
  return close;
}
$('tbCmd').onclick = () => commandPalette('');

// ---------------------------------------------------------------- notification center
let notifPanel = null;
function closeNotifPanel() { notifPanel?.remove(); notifPanel = null; }
function toggleNotifPanel() {
  if (notifPanel) return closeNotifPanel();
  notifPanel = document.createElement('div'); notifPanel.className = 'notif-panel';
  document.body.append(notifPanel);
  const r = $('tbBell').getBoundingClientRect();
  notifPanel.style.right = `${Math.max(8, innerWidth - r.right - 8)}px`;
  drawNotifs();
  markRead(); renderBell();
}
function drawNotifs() {
  if (!notifPanel) return;
  const { list } = notifications();
  const pend = S.approvals.filter((a) => a.requested_by !== S.me?.name);
  const kindIc = { ok: 'check', bad: 'alert', warn: 'alert', '': 'info' };
  notifPanel.innerHTML = `<div class="np-head"><b>Notifications</b><button id="npClear">Clear</button></div><div class="np-list">
    ${pend.map((a) => `<div class="np-item warn click unread" data-goto="approvals"><span class="n-ic">${ic('shield')}</span><div class="n-body">${esc(a.requested_by)} asks to ${a.kind === 'merge' ? 'ship to production' : esc(a.kind)}<div class="n-time">waiting for approval · ${esc(agoVerbose(a.created))}</div></div></div>`).join('')}
    ${list.map((n, i) => `<div class="np-item ${esc(n.kind)} ${n.read ? '' : 'unread'} ${n.action ? 'click' : ''}" data-n="${i}"><span class="n-ic">${n.iconHtml || ic(kindIc[n.kind] || 'info')}</span><div class="n-body">${esc(n.text)}<div class="n-time">${esc(time(n.at))}</div></div></div>`).join('')}
    ${!pend.length && !list.length ? emptyState('check', "You're all caught up", 'Deploy results, approvals and messages for you show up here.') : ''}</div>`;
  notifPanel.querySelector('#npClear').onclick = () => { clearNotifications(); drawNotifs(); };
  notifPanel.onclick = (e) => {
    const g = e.target.closest('[data-goto]'); if (g) { closeNotifPanel(); setPanel('team', true); selectTeamTab(g.dataset.goto); return; }
    const n = e.target.closest('[data-n]'); const item = n && notifications().list[+n.dataset.n];
    if (item?.action) { closeNotifPanel(); item.action.run(); }
  };
}
function renderBell() {
  const pend = S.approvals.filter((a) => a.requested_by !== S.me?.name).length;
  const n = notifications().unread + pend;
  $('bellCount').textContent = n ? (n > 9 ? '9+' : n) : '';
}
onNotify(() => { renderBell(); drawNotifs(); });
$('tbBell').onclick = (e) => { e.stopPropagation(); toggleNotifPanel(); };
document.addEventListener('pointerdown', (e) => { if (notifPanel && !notifPanel.contains(e.target) && !$('tbBell').contains(e.target)) closeNotifPanel(); });

// ---------------------------------------------------------------- what's new, shortcuts, tour
function showWhatsNew() {
  const items = [
    ['overview', 'Project overview', 'Open recent files, check the branch or start an agent. Ctrl Alt O brings you back here.'],
    ['clock', 'Focus sprints', 'Pick a goal and a timer. When you finish, turn the files you visited into a tab set.'],
    ['layers', 'Tab sets', 'Save open files with their line numbers. Pick a set from Overview or search by name with Ctrl K.'],
    ['bookmark', 'Line bookmarks', 'Press Ctrl Alt L to mark a line in the explorer. Ctrl Shift T reopens a closed file.'],
    ['stars', 'Prompt starters', 'Start with an editable prompt or use Ctrl Alt I to reference selected lines. Drafts stay with each session until you leave the project.'],
    ['palette', 'Orbit', 'A new midnight workspace and editor. Prefer the previous palette? Choose Monochrome in Appearance.'],
  ];
  modal(`<div class="wn-hero scenery"><div><h2>Podspace ${esc(S.appInfo?.version || '1.5')}</h2><p>Welcome to Orbit</p></div></div>
    <div class="wn-list">${items.map(([i, t, d]) => `<div class="wn-item"><span class="fic">${ic(i)}</span><div><b>${esc(t)}</b><span>${esc(d)}</span></div></div>`).join('')}</div>
    <div class="wn-foot"><button id="wnTour">Take the tour</button><button class="primary" id="wnOk">Let's go</button></div>`, (box, close) => {
    box.querySelector('#wnOk').onclick = close;
    box.querySelector('#wnTour').onclick = () => { close(); setTimeout(startTour, 200); };
  }, { cls: 'whatsnew' });
}
function showShortcuts() {
  const groups = {
    General: [['Search everything', 'Ctrl K'], ['Commands', 'Ctrl ⇧ P'], ['Go to file', 'Ctrl P'], ['Settings', 'Ctrl ,'], ['Shortcuts', 'Ctrl /'], ['Full screen', 'F11'], ['Bigger / smaller', 'Ctrl + / −']],
    Editor: [['Bookmark line', 'Ctrl Alt L'], ['Reopen file', 'Ctrl ⇧ T'], ['Ask about code', 'Ctrl Alt I'], ['Save', 'Ctrl S'], ['Close tab', 'Ctrl W'], ['Next tab', 'Ctrl Tab'], ['Go to line', 'Ctrl G'], ['Rename file', 'F2'], ['Zoom editor', 'Ctrl wheel']],
    Layout: [['Overview', 'Ctrl Alt O'], ['Sidebar', 'Ctrl B'], ['Team panel', 'Ctrl Alt B'], ['Terminal', 'Ctrl J'], ['Focus mode', 'Ctrl Alt F'], ['Team map', 'Ctrl M'], ['Explorer / Search / Git', 'Ctrl ⇧ E F G']],
    Team: [['Session, Deploys, Agents, Approvals, Memory', 'Alt 1–5'], ['Run the agent', 'Ctrl ↵'], ['Stop following', 'Esc'], ['Next file in review', '↓ or J']],
  };
  modal(`<h3>Keyboard shortcuts</h3><div class="keys">${Object.entries(groups).map(([g, ks]) => `<h4>${g}</h4>${ks.map(([l, k]) => `<div><span>${esc(l)}</span><kbd>${esc(k)}</kbd></div>`).join('')}`).join('')}</div>`);
}
function startTour() {
  localStorage.setItem('tour.v1', '1');
  if (!S.info) return toast('Open a project first, then take the tour.', '', 3000);
  setFocusMode(false); setPanel('sidebar', true); setPanel('team', true);
  tour([
    { el: '#tbCmd', title: 'One box for everything', text: 'Press Ctrl K to find files, commands, agent runs, people and sessions. Start with > for commands or @ for people.' },
    { el: '#activity', title: 'Your views', text: 'Explorer, search and source control, the live team map, and every agent run. The corner button hides everything but the editor.' },
    { el: '#composer', title: 'Hand work to an agent', text: 'Describe a task and press Ctrl+Enter. The agent works in its own branch, so your checkout stays untouched.', before: () => selectTeamTab('session') },
    { el: '#teamTabs [data-tab=runs]', title: 'Review, then ship', text: "When it's done, Review shows every change side by side. Ship to production is one click, and the card follows the deploy until it's live." },
    { el: '#tbUsers', title: 'Work together', text: 'Everyone online is up here. Click a teammate to follow them around the code.' },
    { el: '#splitTeam', title: 'Make it yours', text: 'Drag any panel edge to resize it. Themes and interface size are in Settings under Appearance.' },
  ]);
}

// ---------------------------------------------------------------- window, status bar, connection
function onWinState(w) { document.body.classList.toggle('maximized', !!w?.maximized); document.body.classList.toggle('blurred', w && !w.focused); $('winMax').title = w?.maximized ? 'Restore' : 'Maximize'; }
onOptional('win:state', onWinState);
$('winMin').onclick = () => call('win:minimize');
$('winMax').onclick = () => call('win:maximize');
$('winClose').onclick = () => call('win:close');
$('titlebar').ondblclick = (e) => { if (!e.target.closest('button, .pill, #tbUsers, .conn')) call('win:maximize'); };
$('tbProject').onclick = (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  menu(r.left, r.bottom + 6, [
    { header: S.info?.root || '' },
    ...(S.cfg?.recent || []).filter((p) => p !== S.info?.root).slice(0, 6).map((p) => ({ label: p.split('/').pop(), icon: 'folder', run: () => openRecent(p) })),
    '-',
    { label: 'Open folder…', icon: 'folderOpen', run: () => pickFolder() },
    { label: 'Home', icon: 'layers', run: () => showHome() },
  ]);
};
$('actAgents').onclick = () => { setPanel('team', true); selectTeamTab('runs'); };
$('actFocus').onclick = () => setFocusMode(!document.body.classList.contains('focus'));
$('actMe').onclick = (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  menu(r.right + 8, r.top - 120, [
    { header: S.me?.name ? `${S.me.name} · ${S.me.role || ''}` : 'Not signed in' },
    { label: 'Account', icon: 'user', run: () => openSettings('account') },
    { label: 'Appearance', icon: 'palette', run: () => openSettings('appearance') },
    { label: 'Keyboard shortcuts', icon: 'keyboard', kbd: 'Ctrl /', run: () => showShortcuts() },
    { label: "What's new", icon: 'sparkle', run: () => showWhatsNew() },
  ]);
};
$('sbConn').onclick = () => (S.conn === 'connected' ? openSettings('account') : call('ws:reconnect'));
$('sbBranch').onclick = () => showView('git');
$('sbAgents').onclick = () => { setPanel('team', true); selectTeamTab('runs'); };
$('sbCursor').onclick = () => commandPalette(':');
$('sbLive').onclick = () => { const u = S.users.find((x) => x.file === tabById(S.active)?.path && x.name !== S.me?.name); if (u) setFollow(u.name); };
$('netRetry').onclick = () => { call('ws:reconnect').catch(fail); $('netText').textContent = 'Reconnecting to the hub…'; };
function renderNetBanner() {
  const off = !!S.info && S.cfg?.signedIn && S.hadConnected && !['connected', 'unauthorized'].includes(S.conn) && S.lostAt && Date.now() - S.lostAt > 3000;
  $('netbanner').hidden = !off;
  if (off) $('netText').textContent = `Lost the connection to the hub (${S.conn}). Reconnecting… Your edits are saved to disk, and messages wait in the outbox.`;
}
function renderStatusBar() {
  const c = $('sbConn');
  let host = ''; try { host = new URL(S.cfg?.hubUrl).host; } catch {}
  c.innerHTML = `<span class="sb-dot ${S.conn === 'connected' ? 'on' : /unauth|error/.test(S.conn) ? 'bad' : ''}"></span><span>${S.conn === 'connected' ? esc(host || 'connected') : esc(S.conn)}</span>`;
  const st = S.gitStatus;
  $('sbBranch').hidden = !st?.repo;
  if (st?.repo) $('sbBranch').innerHTML = `${ic('branch')}${esc(st.branch)}${st.files.length ? ` · ${st.files.length} changed` : ''}`;
  const running = [...S.runs, ...S.localRuns].filter((r, i, a) => a.findIndex((x) => x.id === r.id) === i && r.status === 'running').length;
  $('sbAgents').hidden = !running;
  $('sbAgents').innerHTML = `${ic('bot')}${running} agent${running === 1 ? '' : 's'} running`;
}
function renderCursorStatus() {
  const t = tabById(S.active);
  const isFile = t?.kind === 'file';
  $('sbCursor').hidden = !isFile; $('sbLang').hidden = !isFile;
  const live = isFile ? S.users.filter((u) => u.file === t.path && u.name !== S.me?.name) : [];
  $('sbLive').hidden = !live.length;
  if (live.length) $('sbLive').innerHTML = `${ic('live')}${live.length === 1 ? esc(live[0].name) : `${live.length} people`} here`;
  if (!isFile) return;
  const p = editor.getPosition(); const sel = editor.getSelection();
  const selLen = sel && !sel.isEmpty() ? t.model.getValueInRange(sel).length : 0;
  $('sbCursor').textContent = p ? `Ln ${p.lineNumber}, Col ${p.column}${selLen ? ` (${selLen} selected)` : ''}` : '';
  $('sbLang').textContent = t.model.getLanguageId();
}

// Resizable panels.
splitter($('splitSide'), { cssVar: '--side-w', min: 180, max: () => Math.min(520, innerWidth * 0.35), initial: () => Math.round(Math.max(180, Math.min(250, innerWidth * .165))), storeKey: 'size.side' });
splitter($('splitTeam'), { cssVar: '--team-w', min: 300, max: () => Math.min(720, innerWidth * 0.5), initial: () => Math.round(Math.min(450, Math.max(340, innerWidth * 0.27))), invert: true, storeKey: 'size.team' });
splitter($('termSplit'), { cssVar: '--term-h', min: 90, max: () => innerHeight * 0.7, initial: () => 210, invert: true, axis: 'y', storeKey: 'size.term' });

// Drop a folder anywhere to open it.
let dragDepth = 0, dropzone = null;
addEventListener('dragenter', (e) => { if (![...(e.dataTransfer?.types || [])].includes('Files')) return; e.preventDefault(); if (++dragDepth === 1) { dropzone = el('<div class="dropzone">Drop a folder to open it<small>Drop files on the agent prompt box to attach them</small></div>'); document.body.append(dropzone); } });
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; dropzone?.remove(); } });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault(); dragDepth = 0; dropzone?.remove();
  if (handledDrops.has(e)) return; // attached to a prompt
  const f = e.dataTransfer?.files?.[0]; if (!f) return;
  const p = api.pathForFile?.(f);
  if (p) openRecent(p);
});

// Errors: never silent. Log them for debugging and tell the person if something they did failed.
addEventListener('error', (e) => call('app:log', { message: e.message, stack: e.error?.stack }).catch(() => {}));
addEventListener('unhandledrejection', (e) => call('app:log', { message: String(e.reason?.message || e.reason), stack: e.reason?.stack }).catch(() => {}));
onOptional('app:recovered', () => setTimeout(() => toast('The window stopped unexpectedly and was restored. Your agents kept running.', 'warn', 9000), 2500));
function showCrash(err) {
  window.__bootDone?.();
  const s = $('screen'); setScreen(true);
  s.innerHTML = `<div class="crash"><h2>Something went wrong while starting</h2><p class="dim">The details were saved to the log. Reloading usually fixes it.</p><pre></pre><div class="row"><button id="crLogs">${ic('folder')}Open logs</button><button class="primary" id="crReload">Reload</button></div></div>`;
  s.querySelector('pre').textContent = String(err?.stack || err);
  s.querySelector('#crReload').onclick = () => location.reload();
  s.querySelector('#crLogs').onclick = () => call('app:openLogs');
  call('app:log', { message: String(err?.message || err), stack: err?.stack }).catch(() => {});
}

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

window.__tide = { S, openFile, editor, activate, tabById, monaco, canPull: (files) => checkCanPull(S.tabs, files), openRunChat, teamMap, openReview, commandPalette, openSettings, applyAppearance, showHome, showSignIn, showWhatsNew, startTour, setFollow, renderStatusBar }; // inspection handle for tests // inspection handle for the e2e test
boot().catch(showCrash);
