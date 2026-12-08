// Electron main process: window, IPC surface, and wiring of hub client, workspace and engine.
const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');

// Never interrupt people with "A JavaScript error occurred in the main process" dialogs: keep the app
// running and write the error to ~/.config/teamide/errors.log (last 200 KB) for debugging.
{
  const fsx = require('node:fs'), px = require('node:path'), osx = require('node:os');
  const logFile = px.join(process.env.TEAMIDE_HOME || px.join(osx.homedir(), '.config', 'teamide'), 'errors.log');
  const record = (kind, e) => {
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

// Separate profiles let two teammates run side by side on one machine (used by the e2e test).
if (process.env.TEAMIDE_USERDATA) app.setPath('userData', process.env.TEAMIDE_USERDATA);

let win = null, ws = null, term = null;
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

function createWindow() {
  win = new BrowserWindow({
    width: 1500, height: 920, minWidth: 900, minHeight: 600, backgroundColor: '#07080c', title: 'ZENRES Development Hub', icon: path.join(__dirname, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  Menu.setApplicationMenu(null);
  win.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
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
  'auth:signout': () => { hub.disconnect(); return config.publicView(config.save({ token: '' })); },

  'ws:pick': async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'] });
    return r.canceled ? null : openFolder(r.filePaths[0]);
  },
  'ws:open': (dir) => openFolder(dir),
  'ws:reconnect': async () => { const c = config.load(); if (ws && c.token) hub.connect({ hubUrl: c.hubUrl, token: c.token, project: await ws.project() }); },

  'fs:list': (rel) => need().list(rel),
  'fs:read': (rel) => need().read(rel),
  'fs:write': ({ path: p, content }) => need().write(p, content),
  'fs:create': ({ path: p, dir }) => need().create(p, dir),
  'fs:rename': ({ from, to }) => need().rename(from, to),
  'fs:remove': (rel) => need().remove(rel),
  'fs:search': ({ q, opts }) => need().search(q, opts),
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
  'run:followup': (o) => engine.followup(o),
  'run:stop': (id) => engine.stop(id),
  'run:list': () => engine.list(),
  'run:changes': (id) => engine.changes(id),
  'run:fileAt': ({ runId, path: p }) => engine.fileAt(runId, p),
  'run:merge': (id) => engine.merge(id),
  'run:discard': (id) => engine.discard(id),
  'run:context': async () => engine.buildContext(null),

  'app:info': () => ({ version: app.getVersion(), appImage: !!process.env.APPIMAGE, electron: process.versions.electron }),
  'update:state': () => updater.view(),
  'update:check': () => updater.check(),
  'update:download': () => updater.download(),
  'update:restart': () => updater.restart(),
};
for (const [ch, fn] of Object.entries(handlers)) {
  ipcMain.handle(ch, async (_e, arg) => {
    try { return { ok: true, value: await fn(arg) }; } catch (e) { return { ok: false, error: e.message }; }
  });
}

function normalizeUrl(u) {
  u = String(u || '').trim();
  if (!/^https?:\/\//.test(u)) u = 'https://' + u;
  const url = new URL(u);
  if (url.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw new Error('Use https:// for a remote hub (plain http is only allowed for localhost)');
  }
  return url.origin;
}

app.whenReady().then(() => {
  createWindow();
  updater.start();
  // CLI: teamide /path/to/repo
  const arg = process.argv.slice(app.isPackaged ? 1 : 2).find((a) => !a.startsWith('-') && fs.existsSync(a));
  if (arg) win.webContents.once('did-finish-load', () => openFolder(path.resolve(arg)).then((info) => toUI('ws:opened', info)).catch(() => {}));
});
app.on('before-quit', () => engine.stopAll());
app.on('window-all-closed', () => app.quit());
