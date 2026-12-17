// Electron main process: window, IPC surface, and wiring of hub client, workspace and engine.
const { app, BrowserWindow, ipcMain, dialog, shell, Menu, screen } = require('electron');

// Never interrupt people with "A JavaScript error occurred in the main process" dialogs: keep the app
// running and write the error to ~/.config/teamide/errors.log (last 200 KB) for debugging.
let record = () => {};
{
  const fsx = require('node:fs'), px = require('node:path'), osx = require('node:os');
  const logFile = px.join(process.env.TEAMIDE_HOME || px.join(osx.homedir(), '.config', 'teamide'), 'errors.log');
  record = (kind, e) => {
    const line = `${new Date().toISOString()} ${kind}: ${(e && e.stack) || e}\n`;
    console.error(line.trim());
    try {
      if (fsx.existsSync(logFile) && fsx.statSync(logFile).size > 200 * 1024) fsx.renameSync(logFile, logFile + '.1');
      fsx.appendFileSync(logFile, line, { mode: 0o600 });
    } catch {}
  };
  process.on('uncaughtException', (e) => record('uncaughtException', e));
  process.on('unhandledRejection', (e) => record('unhandledRejection', e));
}
const crypto = require('node:crypto');
const path = require('node:path');
const fs = require('node:fs');
const config = require('./config');
const { HubClient, join } = require('./hub');
const { Workspace, Terminal } = require('./workspace');
const { Engine } = require('./engine');
const { listAgents } = require('./agents');
const { Updater } = require('./updater');
// Keep in step with src/renderer/themes.js.
const THEME_IDS = ['dark', 'mono', 'light', 'system', 'abyss', 'petri', 'nebula', 'halftone', 'aurora', 'horizon', 'phosphor', 'ember', 'frost'];

// Separate profiles let two teammates run side by side on one machine (used by the e2e test).
if (process.env.TEAMIDE_USERDATA) app.setPath('userData', process.env.TEAMIDE_USERDATA);
// Renamed to Podspace in 1.2: keep the old profile folder so theme, accent, layout and window state carry over.
else app.setPath('userData', path.join(app.getPath('appData'), 'ZENRES Development Hub'));
// One window per profile: opening the app again (or `zenres-dev-hub <folder>`) focuses it instead.
const PRIMARY = !!process.env.TEAMIDE_USERDATA || app.requestSingleInstanceLock();
if (!PRIMARY) app.quit();
// A transparent window lets the desktop compositor blur what is behind the app (true glass).
// It is read once at start, so changing it needs a restart.
const START_CFG = config.load();
const SEE_THROUGH = !!START_CFG.seeThrough && !process.env.TEAMIDE_USERDATA;
if (SEE_THROUGH) app.commandLine.appendSwitch('enable-transparent-visuals');

let win = null, ws = null, term = null, initialFolder = null;
const hub = new HubClient();
const pendingPulls = new Map();
function askRendererCanPull({ files }) {
  if (!win || win.isDestroyed() || win.webContents.isLoading()) return Promise.resolve({ ok: true });
  return new Promise((resolve) => {
    const id = crypto.randomUUID();
    const timer = setTimeout(() => { pendingPulls.delete(id); resolve({ ok: true }); }, 2000);
    pendingPulls.set(id, (answer) => { clearTimeout(timer); pendingPulls.delete(id); resolve(answer); });
    win.webContents.send('repo.canPull', { id, files });
  });
}
function acceptPullReply(event, answer) {
  if (!win || event.sender !== win.webContents || typeof answer?.id !== 'string') return { ok: true, value: false };
  const pending = pendingPulls.get(answer.id);
  if (!pending) return { ok: true, value: false };
  pending({ ok: answer.ok !== false, files: Array.isArray(answer.files) ? answer.files.map(String).slice(0, 100) : [] });
  return { ok: true, value: true };
}
ipcMain.handle('repo.canPull', acceptPullReply); // Renderer protocol, also used by older builds.
ipcMain.handle('repo.canPull:reply', acceptPullReply);
const engine = new Engine({ hub, getWorkspace: () => ws, getConfig: () => config.load(), canPull: askRendererCanPull });
const updater = new Updater({ app, getConfig: () => config.load() });
const toUI = (ch, data) => win && !win.isDestroyed() && win.webContents.send(ch, data);

hub.on('message', (m) => toUI('hub:msg', m));
hub.on('status', (s) => toUI('hub:status', s));
engine.on('changed', (runs) => toUI('runs:changed', runs));
engine.on('file', (f) => toUI('run:file', f));
engine.on('repo.local', (status) => toUI('repo.local', status));
engine.on('repo.pulled', (detail) => toUI('repo.pulled', detail));
updater.on('state', (s) => toUI('update:state', s));

function windowBounds() {
  const saved = config.load().window;
  const def = { width: 1500, height: 920 };
  if (!saved?.width) return def;
  // Only reuse a saved position that is still on a connected screen.
  const onScreen = screen.getAllDisplays().some(({ workArea: a }) => saved.x >= a.x - 40 && saved.y >= a.y - 40 && saved.x < a.x + a.width - 80 && saved.y < a.y + a.height - 80);
  return { width: Math.max(900, saved.width), height: Math.max(600, saved.height), ...(onScreen && saved.x != null && { x: saved.x, y: saved.y }) };
}
function createWindow() {
  win = new BrowserWindow({
    ...windowBounds(), minWidth: 900, minHeight: 600, frame: false, title: 'Podspace', icon: path.join(__dirname, 'icon.png'),
    ...(SEE_THROUGH ? { transparent: true, backgroundColor: '#00000000' } : { backgroundColor: '#0a0a0a' }),
    show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  if (config.load().window?.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());
  setTimeout(() => win && !win.isDestroyed() && !win.isVisible() && win.show(), 3000);
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('did-finish-load', () => { const z = Number(config.load().uiScale) || 1; win.webContents.setZoomFactor(Math.min(1.5, Math.max(0.8, z))); });

  // Window state: tell the UI (for the title bar controls) and remember size and position.
  const sendState = () => toUI('win:state', { maximized: win.isMaximized(), fullscreen: win.isFullScreen(), focused: win.isFocused() });
  for (const ev of ['maximize', 'unmaximize', 'enter-full-screen', 'leave-full-screen', 'focus', 'blur']) win.on(ev, sendState);
  let saveTimer;
  const saveBounds = () => {
    if (!win || win.isDestroyed()) return;
    const b = win.getNormalBounds();
    config.save({ window: { x: b.x, y: b.y, width: b.width, height: b.height, maximized: win.isMaximized() } });
  };
  const remember = () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveBounds, 500); };
  for (const ev of ['resize', 'move', 'maximize', 'unmaximize']) win.on(ev, remember);
  win.on('close', () => { clearTimeout(saveTimer); saveBounds(); }); // a resize right before closing still counts

  // If the page crashes, log it and bring the window back instead of leaving a blank screen.
  let crashes = 0;
  win.webContents.on('render-process-gone', (_e, details) => {
    record('render-process-gone', new Error(`${details.reason} (exit ${details.exitCode})`));
    if (details.reason === 'clean-exit' || ++crashes > 3) return;
    setTimeout(() => { if (win && !win.isDestroyed()) { win.webContents.reload(); win.webContents.once('did-finish-load', () => toUI('app:recovered', { reason: details.reason })); } }, 400);
  });
  win.webContents.on('unresponsive', () => record('unresponsive', new Error('The window stopped responding')));
}

async function openFolder(dir) {
  ws?.close();
  ws = new Workspace(dir);
  term = new Terminal(ws.root, (d) => toUI('term:data', d));
  ws.watch((rel) => toUI('fs:changed', rel));
  const project = await ws.project();
  const cfg = config.load();
  config.save({ recent: [ws.root, ...cfg.recent.filter((r) => r !== ws.root)].slice(0, 10) });
  if (cfg.token && cfg.hubUrl) hub.connect({ hubUrl: cfg.hubUrl, token: cfg.token, project });
  return { root: ws.root, name: ws.name, project, repo: await ws.isRepo() };
}

const need = () => { if (!ws) throw new Error('Open a folder first'); return ws; };
async function gitMutation(task) {
  const result = await task();
  await engine.repoStatus().catch(() => {});
  return result;
}
const handlers = {
  'config:get': () => config.publicView(),
  'config:set': (p) => config.publicView(config.save({
    ...(p.autosave != null && { autosave: !!p.autosave }),
    ...(Array.isArray(p.customAgents) && { customAgents: p.customAgents }),
    ...(p.autoUpdate != null && { autoUpdate: !!p.autoUpdate }),
    ...(['glass', 'solid'].includes(p.surface) && { surface: p.surface }),
    ...(p.reduceMotion != null && { reduceMotion: !!p.reduceMotion }),
    ...(THEME_IDS.includes(p.theme) && { theme: p.theme }),
    ...(p.animatedBg != null && { animatedBg: !!p.animatedBg }),
    ...(['ice', 'violet', 'mint', 'rose'].includes(p.accent) && { accent: p.accent }),
    ...(Number.isFinite(p.uiScale) && { uiScale: Math.min(1.5, Math.max(0.8, p.uiScale)) }),
    ...(Number.isFinite(p.editorFontSize) && { editorFontSize: Math.min(24, Math.max(10, Math.round(p.editorFontSize))) }),
    ...(p.minimap != null && { minimap: !!p.minimap }),
    ...(p.wordWrap != null && { wordWrap: !!p.wordWrap }),
    ...(p.seeThrough != null && { seeThrough: !!p.seeThrough }),
    ...(['stable', 'beta'].includes(p.updateChannel) && { updateChannel: p.updateChannel }),
    ...(Array.isArray(p.recent) && { recent: p.recent.filter((r) => typeof r === 'string').slice(0, 10) }),
  })),
  'auth:join': async ({ hubUrl, code, name }) => {
    const url = normalizeUrl(hubUrl);
    const { token, user } = await join(url, code.trim(), name.trim());
    config.save({ hubUrl: url, token, name: user.name });
    if (ws) hub.connect({ hubUrl: url, token, project: await ws.project() });
    return config.publicView();
  },
  'auth:token': async ({ hubUrl, token }) => {
    config.save({ hubUrl: normalizeUrl(hubUrl), token: token.trim() });
    if (ws) hub.connect({ hubUrl: normalizeUrl(hubUrl), token: token.trim(), project: await ws.project() });
    return config.publicView();
  },
  // Is there a hub at this address? Used by the sign-in screen while you type.
  'auth:probe': async (hubUrl) => {
    const url = normalizeUrl(hubUrl);
    let res;
    try { res = await fetch(new URL('/health', url), { signal: AbortSignal.timeout(5000) }); }
    catch (e) { throw new Error(e.name === 'TimeoutError' ? 'no answer' : 'not reachable'); }
    if (!res.ok) throw new Error(`answered ${res.status}`);
    return true;
  },
  'auth:signout': () => { hub.disconnect(); return config.publicView(config.save({ token: '' })); },

  'ws:pick': async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
    return r.canceled ? null : r.filePaths[0];
  },
  'ws:resolve': (dir) => {
    if (!fs.statSync(dir).isDirectory()) throw new Error('Choose a project folder');
    return fs.realpathSync(dir);
  },
  // Navigation from web content is blocked. Reload only the existing app document.
  'ws:switch': (dir) => {
    if (!fs.statSync(dir).isDirectory()) throw new Error('Choose a project folder');
    initialFolder = fs.realpathSync(dir);
    setImmediate(() => win?.webContents.reload());
    return true;
  },
  'ws:initial': () => { const dir = initialFolder; initialFolder = null; return dir; },
  'ws:open': (dir) => openFolder(dir),
  'ws:reconnect': async () => { const c = config.load(); if (ws && c.token) hub.connect({ hubUrl: c.hubUrl, token: c.token, project: await ws.project() }); },

  'fs:list': (rel) => need().list(rel),
  'fs:read': (rel) => need().read(rel),
  'fs:write': ({ path: p, content }) => need().write(p, content),
  'fs:create': ({ path: p, dir }) => need().create(p, dir),
  'fs:rename': ({ from, to }) => need().rename(from, to),
  'fs:remove': (rel) => need().remove(rel),
  'fs:search': ({ q, opts }) => need().search(q, opts),
  'fs:dataUrl': (rel) => {
    const a = need().abs(rel); const st = fs.statSync(a);
    if (st.size > 8 * 1024 * 1024) throw new Error('Image is larger than 8 MB');
    const ext = path.extname(a).slice(1).toLowerCase();
    const mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon', avif: 'image/avif', bmp: 'image/bmp' }[ext];
    if (!mime) throw new Error('Not an image');
    return { url: `data:${mime};base64,${fs.readFileSync(a).toString('base64')}`, size: st.size };
  },
  'fs:hash': (paths) => Object.fromEntries(paths.map((p) => [p, need().hash(p)])),

  'git:status': () => need().gitStatus(),
  'git:show': ({ ref, path: p }) => need().gitShow(ref, p),
  'git:stage': (paths) => need().gitStage(paths),
  'git:unstage': (paths) => need().gitUnstage(paths),
  'git:discard': (paths) => gitMutation(() => need().gitDiscard(paths)),
  'git:commit': (msg) => gitMutation(() => need().gitCommit(msg)),
  'git:log': () => need().gitLog(),
  'git:branches': () => need().gitBranches(),
  'git:checkout': ({ branch, create }) => gitMutation(() => need().gitCheckout(branch, create)),
  'git:pull': () => gitMutation(() => need().gitPull()),
  'git:push': () => need().gitPush(),
  'repo.status': () => engine.repoStatus(),
  'repo.pullNow': () => engine.repoPullNow(),

  'term:run': (cmd) => { if (!term) throw new Error('Open a folder first'); term.run(cmd); },
  'term:kill': () => term?.kill(),

  'hub:send': (m) => hub.send(m),
  'hub:request': (m) => hub.request(m),
  'hub:state': () => hub.state,

  'agents:list': () => listAgents(config.load().customAgents),
  'run:start': (o) => engine.start(o),
  // Pick files to attach to a prompt: any type (documents, PDFs, images, audio, video, ...).
  'run:pickAttachments': async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Attach files', properties: ['openFile', 'multiSelections'], filters: [
      { name: 'All files', extensions: ['*'] },
      { name: 'Documents', extensions: ['pdf', 'doc', 'docx', 'odt', 'rtf', 'txt', 'md', 'ppt', 'pptx', 'odp', 'xls', 'xlsx', 'ods', 'csv'] },
      { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif', 'heic'] },
      { name: 'Audio', extensions: ['mp3', 'wav', 'flac', 'ogg', 'opus', 'm4a', 'aac'] },
      { name: 'Video', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v'] },
    ] });
    if (r.canceled) return [];
    return r.filePaths.flatMap((p) => { try { const st = fs.statSync(p); return st.isFile() ? [{ path: p, name: path.basename(p), size: st.size }] : []; } catch { return []; } });
  },
  'run:followup': (o) => engine.followup(o),
  'run:stop': (id) => engine.stop(id),
  'run:list': () => engine.list(),
  'run:changes': (id) => engine.changes(id),
  'run:fileAt': ({ runId, path: p }) => engine.fileAt(runId, p),
  'run:merge': (id) => engine.merge(id),
  'run:discard': (id) => engine.discard(id),
  'run:revert': (id) => engine.revert(id),
  'run:context': async () => engine.buildContext(null),

  'app:info': () => ({ version: app.getVersion(), appImage: !!process.env.APPIMAGE, electron: process.versions.electron, chrome: process.versions.chrome,
    platform: process.platform, desktop: process.env.XDG_CURRENT_DESKTOP || '', seeThrough: SEE_THROUGH, logs: path.dirname(errorsLog()) }),
  'app:log': (e) => { record('renderer', `${String(e?.message || e).slice(0, 2000)}${e?.stack ? '\n' + String(e.stack).slice(0, 4000) : ''}`); },
  'app:openLogs': () => shell.openPath(path.dirname(errorsLog())),
  'app:zoom': (z) => { const f = Math.min(1.5, Math.max(0.8, Number(z) || 1)); win?.webContents.setZoomFactor(f); return f; },
  'app:relaunch': () => { app.relaunch(); app.quit(); },
  'win:minimize': () => win?.minimize(),
  'win:maximize': () => { if (!win) return; win.isMaximized() ? win.unmaximize() : win.maximize(); },
  'win:close': () => win?.close(),
  'win:fullscreen': () => win?.setFullScreen(!win.isFullScreen()),
  'win:state': () => ({ maximized: !!win?.isMaximized(), fullscreen: !!win?.isFullScreen(), focused: !!win?.isFocused() }),
  'update:state': () => updater.view(),
  'update:rollback': () => updater.rollback(),
  'update:check': () => updater.check(),
  'update:download': () => updater.download(),
  'update:restart': () => updater.restart(),
};
for (const [ch, fn] of Object.entries(handlers)) {
  ipcMain.handle(ch, async (_e, arg) => {
    try { return { ok: true, value: await fn(arg) }; } catch (e) { return { ok: false, error: e.message }; }
  });
}

function errorsLog() { return path.join(process.env.TEAMIDE_HOME || path.join(require('node:os').homedir(), '.config', 'teamide'), 'errors.log'); }

function normalizeUrl(u) {
  u = String(u || '').trim();
  if (!/^https?:\/\//.test(u)) u = 'https://' + u;
  const url = new URL(u);
  if (url.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error('Use https:// for a remote hub (plain http is only allowed for localhost)');
  }
  return url.origin;
}

app.on('second-instance', (_e, argv) => {
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
  const arg = argv.slice(1).find((a) => !a.startsWith('-') && fs.existsSync(a) && fs.statSync(a).isDirectory());
  if (arg) toUI('ws:request', path.resolve(arg));
});

// Older installs wrote an application-menu entry named "ZENRES Development Hub" with the old icon, and
// updates only replace the AppImage. Bring an existing entry up to date; never create one.
function refreshMenuEntry() {
  if (process.platform !== 'linux' || !process.env.APPIMAGE) return;
  const os = require('node:os');
  const share = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
  try {
    const file = path.join(share, 'applications', 'zenres-dev-hub.desktop');
    if (fs.existsSync(file)) {
      const text = fs.readFileSync(file, 'utf8');
      const next = text.replace(/^Name=.*$/m, 'Name=Podspace').replace(/^Comment=.*$/m, 'Comment=Code with your team and its AI agents');
      if (next !== text) fs.writeFileSync(file, next);
    }
  } catch {}
  try {
    const icon = path.join(share, 'icons', 'hicolor', '512x512', 'apps', 'zenres-dev-hub.png');
    const ours = fs.readFileSync(path.join(__dirname, 'icon.png'));
    if (fs.existsSync(icon) && !fs.readFileSync(icon).equals(ours)) fs.writeFileSync(icon, ours);
  } catch {}
}

app.whenReady().then(() => {
  if (!PRIMARY) return; // the running copy was focused instead; don't flash a second window
  createWindow();
  updater.start();
  setTimeout(refreshMenuEntry, 3000);
  // CLI: teamide /path/to/repo
  const arg = process.argv.slice(app.isPackaged ? 1 : 2).find((a) => !a.startsWith('-') && fs.existsSync(a) && fs.statSync(a).isDirectory());
  if (arg) initialFolder = path.resolve(arg);
});
app.on('before-quit', () => engine.stopAll());
app.on('window-all-closed', () => app.quit());
