// Visual check: starts a hub and one headless app, walks through the main screens and saves a
// screenshot of each. With --compare, each screenshot is compared to test/visual/baseline/<name>.png
// and the run fails when one differs by more than a few percent of pixels; --update refreshes them.
// Usage: node test/visual.mjs [outdir] [--compare|--update] [--only=name,name]
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(ROOT, 'app', 'package.json'));
const WebSocket = require('ws');
const args = process.argv.slice(2);
const OUT = path.resolve(args.find((a) => !a.startsWith('--')) || '/tmp/tide-visual');
const MODE = args.includes('--update') ? 'update' : args.includes('--compare') ? 'compare' : 'shots';
const ONLY = (args.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const BASE = path.join(ROOT, 'test', 'visual', 'baseline');
const E = path.join(OUT, 'work');
const PORT = 7431;
fs.rmSync(E, { recursive: true, force: true }); fs.mkdirSync(E, { recursive: true });
const procs = [];
const sh = (cmd, a, cwd) => execFileSync(cmd, a, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, label, ms = 20000) {
  const end = Date.now() + ms; let last;
  while (Date.now() < end) { try { last = await fn(); if (last) return last; } catch (e) { last = e.message; } await sleep(200); }
  throw new Error(`${label} timed out (${JSON.stringify(last)?.slice(0, 200)})`);
}

// hub + a small repository
const hubCli = path.join(ROOT, 'hub', 'src', 'cli.js');
const db = path.join(E, 'hub.db');
const tok = sh('node', [hubCli, 'init', 'maya', '--db', db]).match(/tide_\S+/)[0];
const hub = spawn('node', [hubCli, 'serve', '--port', String(PORT), '--db', db], { stdio: 'ignore' }); procs.push(hub);
await until(() => fetch(`http://127.0.0.1:${PORT}/health`).then((r) => r.ok), 'hub');
const origin = path.join(E, 'zenres.git');
sh('git', ['init', '-q', '--bare', '-b', 'dev', origin]);
const repo = path.join(E, 'zenres');
sh('git', ['clone', '-q', origin, repo]);
for (const [k, v] of [['user.name', 'maya'], ['user.email', 'maya@example.com']]) sh('git', ['config', k, v], repo);
fs.mkdirSync(path.join(repo, 'src', 'lib'), { recursive: true });
fs.writeFileSync(path.join(repo, 'README.md'), '# ZENRES\n\nExport and manufacturing operating system.\n');
fs.writeFileSync(path.join(repo, 'src', 'lib', 'pricing.ts'), `// Quote pricing for export orders.\nexport interface Quote { sku: string; qty: number; unit: number; incoterm: 'FOB' | 'CIF' }\n\nexport function total(q: Quote): number {\n  const base = q.qty * q.unit;\n  return q.incoterm === 'CIF' ? Math.round(base * 1.06) : base;\n}\n`);
fs.writeFileSync(path.join(repo, 'src', 'app.js'), 'import { total } from "./lib/pricing";\nconsole.log(total({ sku: "A1", qty: 10, unit: 4, incoterm: "FOB" }));\n');
fs.writeFileSync(path.join(repo, 'package.json'), '{ "name": "zenres", "private": true }\n');
sh('git', ['add', '-A'], repo); sh('git', ['commit', '-q', '-m', 'init'], repo); sh('git', ['push', '-q', 'origin', 'dev'], repo);
fs.appendFileSync(path.join(repo, 'README.md'), '\nLocal edit.\n');

const electron = path.join(ROOT, 'app', 'node_modules', '.bin', 'electron');
const mock = { id: 'mock', label: 'Mock agent', command: process.execPath, args: [path.join(ROOT, 'test', 'mock-agent.js'), '{prompt}'] };
function launch(name, cfg, port, extra = []) {
  const home = path.join(E, name, 'home'); fs.mkdirSync(home, { recursive: true });
  fs.writeFileSync(path.join(home, 'config.json'), JSON.stringify({ customAgents: [mock], recent: [], ...cfg }));
  const binary = process.env.PODSPACE_APPIMAGE;
  const p = spawn(binary || electron, [...(binary ? ['--appimage-extract-and-run'] : [path.join(ROOT, 'app')]), '--ozone-platform=headless', `--remote-debugging-port=${port}`, '--no-sandbox', '--force-device-scale-factor=1', ...extra], {
    env: { ...process.env, XDG_DATA_HOME: path.join(E, name, 'xdg'), TEAMIDE_HOME: home, TEAMIDE_DATA: path.join(E, name, 'data'), TEAMIDE_USERDATA: path.join(E, name, 'ud') }, stdio: ['ignore', 'ignore', 'pipe'] });
  p.stderr.on('data', (d) => { const s = d.toString(); if (/Uncaught|TypeError|ReferenceError|SyntaxError/.test(s)) process.stderr.write(`[${name}] ${s}`); });
  procs.push(p);
}
async function cdp(port) {
  const t = await until(() => fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json()).then((l) => l.find((x) => x.type === 'page' && x.url.includes('index.html'))), `devtools ${port}`);
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r) => ws.on('open', r));
  let id = 0; const pend = new Map(); const errors = [];
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); pend.get(m.id)?.(m); pend.delete(m.id); });
  const send = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable');
  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'eval error');
    return r.result?.result?.value;
  };
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const shot = async (name) => {
    if (ONLY.length && !ONLY.includes(name)) return;
    await sleep(450);
    const r = await send('Page.captureScreenshot', { format: 'png' });
    const file = path.join(OUT, `${name}.png`);
    fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
    shots.push({ name, file, b64: r.result.data });
    console.log(`  ${name}.png`);
  };
  return { ev, shot, send, errors };
}
const shots = [];

try {
  // Signed out: the sign-in screen.
  launch('out', { hubUrl: `http://127.0.0.1:${PORT}` }, 9401);
  const O = await cdp(9401);
  await until(() => O.ev(`return !!document.querySelector('#boot .boot-pod')`), 'boot screen');
  await sleep(200); await O.shot('boot-mid');
  await O.shot('boot');
  await until(() => O.ev(`return !!document.querySelector('.si') && !document.getElementById('boot')`), 'sign-in screen');
  await O.ev(`document.getElementById('siName').value = 'maya'; return true`);
  await sleep(700);
  await O.shot('signin');

  // Signed in with a project.
  launch('in', { hubUrl: `http://127.0.0.1:${PORT}`, token: tok, name: 'maya', recent: [repo, '/home/maya/code/zenres-docs', '/home/maya/code/factory-twin'] }, 9402, [repo]);
  const A = await cdp(9402);
  await until(() => A.ev(`return window.__tide?.S.conn === 'connected' && !!window.__tide.S.info && !document.getElementById('boot')`), 'workspace');
  const style = await A.ev(`const s = getComputedStyle(document.body); return { color: s.color, font: s.fontFamily, bg: s.backgroundColor, light: document.body.className }`);
  console.log('body style', style);
  await A.ev(`localStorage.setItem('tour.v1', '1'); document.querySelector('#tour')?.remove(); __tide.S.cfg && 0; return true`);
  await A.shot('overview');
  const expect = async (expr, label) => {
    if (!await A.ev(expr)) throw new Error(label);
    console.log('  ✔ ' + label);
  };
  const size = (width, height) => A.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await expect(`return !document.querySelector('#overview').hidden && !!document.querySelector('[data-file]')`, 'Overview starts with real project files');
  await size(900, 600);
  await A.shot('compact');
  await expect(`return document.querySelector('#team').getBoundingClientRect().right <= innerWidth`, 'Team panel fits at minimum width');
  await size(1440, 900);
  await A.ev(`document.querySelector('[data-action=sprint]').click()`);
  await A.shot('sprint');
  await expect(`document.querySelector('#sprintGoal').value = 'Check quote rounding';
    document.querySelector('[data-min="15"]').click();
    document.querySelector('#sprintStart').click();
    return document.querySelector('#tbSprint').textContent === '15:00'`, 'Focus sprint starts with selected duration');
  await sleep(180);
  await A.ev(`await __tide.openFile('src/app.js', 2); await __tide.openFile('src/lib/pricing.ts', 5)`);
  await until(() => A.ev(`return !!__tide.tabById('f:src/lib/pricing.ts')?.yd?.bound`), 'editor live');
  await expect(`__tide.editor.setSelection({ startLineNumber: 4, startColumn: 1, endLineNumber: 6, endColumn: 9 });
    document.querySelector('#markLine').click();
    document.querySelector('#askCode').click();
    document.querySelector('[data-recipe="1"]').click();
    const p = document.getElementById('prompt');
    return p.value.startsWith('src/lib/pricing.ts:4-6') && p.value.includes('latest commit') && !__tide.S.localRuns.length`, 'Reference and starter append without launching an agent');
  await A.ev(`document.getElementById('prompt').value = '';
    document.querySelector('#tbSprint').click();
    document.getElementById('sprintPause').click()`);
  await A.shot('paused');
  await expect(`const pause = document.getElementById('sprintPause');
    if (pause.textContent !== 'Resume') return false;
    pause.click(); document.getElementById('sprintEnd').click();
    return document.querySelectorAll('[data-visit]').length === 2`, 'Pause, resume and finish with both files');
  await A.ev(`document.getElementById('sprintSave').click(); document.getElementById('askOk').click()`);
  await sleep(300);
  await A.ev(`for (let i = 0; i < 2; i++) document.querySelector('#tabs .active [data-close]').click()`);
  await until(() => A.ev(`return __tide.S.tabs.length === 0 && !!document.querySelector('[data-set]')`), 'saved tab set');
  await expect(`document.querySelector('[data-set]').click(); return true`, 'Restore saved set');
  await until(() => A.ev(`return __tide.S.tabs.length === 2 && __tide.S.active === 'f:src/lib/pricing.ts' && __tide.editor.getPosition().lineNumber === 6`), 'restored lines');
  await A.ev(`__tide.activate('__overview'); document.getElementById('toasts').replaceChildren()`);
  await sleep(300);
  await A.shot('resume');
  await expect(`document.querySelector('[data-mark]').click(); return __tide.editor.getPosition().lineNumber === 6`, 'Bookmark opens the right line');
  await A.ev(`document.querySelector('#tabs .active [data-close]').click()`);
  await sleep(200);
  await A.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'T', code: 'KeyT', modifiers: 10, windowsVirtualKeyCode: 84 });
  await until(() => A.ev(`return __tide.S.active === 'f:src/lib/pricing.ts' && __tide.editor.getPosition().lineNumber === 6`), 'Ctrl Shift T reopens at previous line');

  await A.ev(`await __tide.openFile('src/lib/pricing.ts'); return true`);
  await A.shot('workspace');
  await A.ev(`__tide.activate(null); return true`); await sleep(600);
  await A.shot('teammap');
  // An agent run to review.
  const sid = await A.ev('return __tide.S.sid');
  const runId = await A.ev(`return await window.tide.call('run:start', { sid: '${sid}', agentId: 'mock', prompt: 'Round CIF quotes to the nearest rupee and add a test' })`);
  await until(() => A.ev(`return __tide.S.localRuns.find((r) => r.id === '${runId}')?.status === 'done'`), 'run finished', 40000);
  await A.ev(`document.querySelector('#teamTabs [data-tab=runs]').click(); return true`);
  await A.ev(`await __tide.openReview('${runId}'); return true`); await sleep(900);
  await A.shot('review');
  await A.ev(`__tide.commandPalette(''); return true`); await sleep(300);
  await A.ev(`const i = document.getElementById('cpIn'); i.value = 'pri'; i.dispatchEvent(new Event('input')); return true`);
  await A.shot('palette');
  await A.ev(`document.getElementById('modal')._close?.(); return true`); await sleep(200);
  await A.ev(`__tide.openSettings('appearance'); return true`);
  await A.shot('settings');
  await A.ev(`document.getElementById('modal')._close?.(); return true`); await sleep(200);
  await A.ev(`__tide.showWhatsNew(); return true`);
  await A.shot('whatsnew');
  await A.ev(`document.getElementById('modal')._close?.(); return true`); await sleep(200);
  await A.ev(`__tide.showHome(); return true`); await sleep(500);
  await A.shot('home');
  await A.ev(`document.querySelector('#hBack')?.click(); const c = await window.tide.call('config:set', { theme: 'light', accent: 'violet' }); __tide.S.cfg = c; __tide.applyAppearance(c); await __tide.openFile('src/lib/pricing.ts'); return true`);
  await sleep(500);
  await A.shot('light');
  // Every themed look, with its living background, on the workspace.
  for (const theme of ['mono', 'abyss', 'petri', 'nebula', 'halftone', 'aurora', 'horizon', 'phosphor', 'ember', 'frost']) {
    await A.ev(`const c = await window.tide.call('config:set', { theme: '${theme}', accent: 'ice' }); __tide.S.cfg = c; __tide.applyAppearance(c); return true`);
    await sleep(700);
    await A.shot(`theme-${theme}`);
  }
  await A.ev(`const c = await window.tide.call('config:set', { theme: 'nebula' }); __tide.S.cfg = c; __tide.applyAppearance(c); __tide.showHome(); return true`); await sleep(700);
  await A.shot('theme-home');
  await A.ev(`document.querySelector('#hBack')?.click(); return true`); await sleep(300);
  await A.ev(`__tide.openSettings('appearance'); return true`); await sleep(500);
  await A.shot('theme-picker');
  await A.ev(`document.getElementById('modal')._close?.(); return true`); await sleep(200);
  await A.ev(`const c = await window.tide.call('config:set', { theme: 'dark', accent: 'ice' }); __tide.applyAppearance(c); return true`);
  // Make sure drafts don't follow the user between team sessions.
  const oldSid = await A.ev(`document.querySelector('#prompt').value = 'first prompt';
    document.querySelector('#chatIn').value = 'first chat';
    await window.tide.call('hub:send', { type: 'session.create', name: 'second' });
    return '${sid}'`);
  await until(() => A.ev(`return __tide.S.sid !== '${oldSid}' && __tide.S.sessions.length === 2`), 'second session');
  await expect(`const p = document.querySelector('#prompt'), c = document.querySelector('#chatIn');
    if (p.value || c.value) return false;
    p.value = 'second prompt';
    const sel = document.getElementById('sessionSel'); sel.value = '${oldSid}'; sel.dispatchEvent(new Event('change'));
    return p.value === 'first prompt' && c.value === 'first chat'`, 'Chat and prompt drafts stay with their session');

  // Use another local project. Cancel once, then switch and return to the first checkout.
  const other = path.join(E, 'second-project');
  fs.mkdirSync(other);
  sh('git', ['init', '-q', '-b', 'dev'], other);
  await A.ev(`__tide.S.cfg.recent = [${JSON.stringify(other)}]; __tide.showHome(); document.querySelector('.proj').click()`);
  await until(() => A.ev(`return !!document.querySelector('#cfNo')`), 'unsent drafts warning');
  await expect(`document.querySelector('#cfNo').click(); return __tide.S.info.name === 'zenres' && document.querySelector('#prompt').value === 'first prompt'`, 'Cancelling a project switch retains drafts');
  await sleep(220);
  await A.ev(`document.querySelector('.proj').click()`);
  await until(() => A.ev(`return !!document.querySelector('#cfOk')`), 'second switch');
  await A.ev(`document.querySelector('#cfOk').click()`);
  await until(() => A.ev(`return window.__tide?.S.info?.name === 'second-project' && !document.querySelector('#boot')`), 'second project opens');
  await expect(`return !__tide.S.tabs.length && !document.querySelector('[data-mark], [data-set]') && !document.querySelector('#prompt').value && !__tide.S.localRuns.length`, 'New project starts with isolated tabs, bookmarks, runs and drafts');
  await A.ev(`__tide.showHome(); document.querySelector('.proj[data-i="1"]').click()`);
  await until(() => A.ev(`return window.__tide?.S.info?.name === 'zenres' && !document.querySelector('#boot')`), 'original project reopens');
  await expect(`return !!document.querySelector('[data-mark]') && !!document.querySelector('[data-set]') && !__tide.S.tabs.length`, 'Tab sets and bookmarks survive project changes');

  if (A.errors.length || O.errors.length) { console.log('page errors:', [...A.errors, ...O.errors]); process.exitCode = 1; }

  // Compare or update baselines (pixel diff runs inside the page, no extra dependencies).
  if (MODE !== 'shots') {
    fs.mkdirSync(BASE, { recursive: true });
    for (const s of shots) {
      const base = path.join(BASE, `${s.name}.png`);
      if (MODE === 'update' || !fs.existsSync(base)) { fs.copyFileSync(s.file, base); console.log(`  baseline ${MODE === 'update' ? 'updated' : 'created'}: ${s.name}`); continue; }
      const diff = await A.ev(`
        const load = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
        const [a, b] = await Promise.all([load('data:image/png;base64,${fs.readFileSync(base).toString('base64')}'), load('data:image/png;base64,${s.b64}')]);
        if (a.width !== b.width || a.height !== b.height) return 1;
        const px = (img) => { const c = new OffscreenCanvas(img.width, img.height); const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, img.width, img.height).data; };
        const da = px(a), db = px(b); let off = 0;
        for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 60) off++;
        return off / (da.length / 4);`);
      const ok = diff < 0.04;
      console.log(`  ${ok ? '✔' : '✖'} ${s.name}: ${(diff * 100).toFixed(2)}% of pixels differ`);
      if (!ok) process.exitCode = 1;
    }
  }
} catch (e) { console.error(e); process.exitCode = 1; }
finally {
  for (const p of procs) try { p.kill('SIGTERM'); } catch {}
  console.log(`screenshots in ${OUT}`);
  setTimeout(() => process.exit(process.exitCode || 0), 400);
}
