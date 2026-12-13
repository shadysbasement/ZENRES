// Unit tests for the desktop app's main-process modules (no Electron needed).
// Run: node --test test/unit.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(new URL('../app/package.json', import.meta.url));
const { WebSocketServer } = require('ws');
const { HubClient } = require('../app/src/main/hub.js');
const { Workspace } = require('../app/src/main/workspace.js');
const { Updater, newer } = require('../app/src/main/updater.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'podspace-unit-'));

// A tiny hub: answers the first `fail` upgrades with an HTTP error, then accepts.
function fakeHub({ fail = 0, status = 502 } = {}) {
  const server = http.createServer();
  const wss = new WebSocketServer({ noServer: true });
  const opened = [];
  let failures = 0;
  server.on('upgrade', (req, socket, head) => {
    if (failures < fail) { failures++; socket.end(`HTTP/1.1 ${status} Bad Gateway\r\nContent-Length: 0\r\n\r\n`); return; }
    wss.handleUpgrade(req, socket, head, (ws) => { opened.push({ ws, url: req.url }); });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({
    url: `http://127.0.0.1:${server.address().port}`, opened, open: () => opened.filter((o) => o.ws.readyState === 1),
    close: () => { for (const o of opened) o.ws.terminate(); server.close(); },
  })));
}

test('hub client retries after the hub answers 502 instead of staying offline', async () => {
  const hub = await fakeHub({ fail: 1 });
  const c = new HubClient(); const statuses = [];
  c.on('status', (s) => statuses.push(s));
  c.connect({ hubUrl: hub.url, token: 't', project: 'p' });
  for (let i = 0; i < 40 && !c.connected; i++) await sleep(100);
  assert.ok(c.connected, `should reconnect, saw: ${statuses.join(', ')}`);
  assert.ok(statuses.includes('error 502'));
  c.disconnect(); hub.close();
});

test('switching projects leaves exactly one live connection', async () => {
  const hub = await fakeHub();
  const c = new HubClient();
  c.connect({ hubUrl: hub.url, token: 't', project: 'one' });
  for (let i = 0; i < 30 && !c.connected; i++) await sleep(50);
  c.connect({ hubUrl: hub.url, token: 't', project: 'two' });
  for (let i = 0; i < 30 && !c.connected; i++) await sleep(50);
  await sleep(1500); // the old socket's close would have scheduled a reconnect after 1 s
  const live = hub.open();
  assert.equal(live.length, 1, `live sockets: ${live.map((o) => o.url).join(' ')}`);
  assert.match(live[0].url, /project=two/);
  c.disconnect(); hub.close();
});

test('a request made on a new connection is not failed by the old one closing', async () => {
  const hub = await fakeHub();
  const c = new HubClient();
  c.connect({ hubUrl: hub.url, token: 't', project: 'one' });
  for (let i = 0; i < 30 && !c.connected; i++) await sleep(50);
  c.connect({ hubUrl: hub.url, token: 't', project: 'two' });
  for (let i = 0; i < 30 && !c.connected; i++) await sleep(50);
  const latest = hub.open().at(-1).ws;
  latest.on('message', (d) => { const m = JSON.parse(d); latest.send(JSON.stringify({ type: 'ok', reqId: m.reqId })); });
  const answer = await c.request({ type: 'ping' }, 3000);
  assert.equal(answer.type, 'ok');
  c.disconnect(); hub.close();
});

function repo() {
  const dir = tmp();
  const g = (...a) => execFileSync('git', a, { cwd: dir, stdio: 'pipe' }).toString();
  g('init', '-q'); g('config', 'user.email', 't@t'); g('config', 'user.name', 't');
  fs.writeFileSync(path.join(dir, 'old name.txt'), 'a\n'); fs.writeFileSync(path.join(dir, 'keep.js'), '1\n');
  g('add', '-A'); g('commit', '-qm', 'init');
  return { dir, g };
}

test('git status keeps paths with spaces, quotes and renames exact', async () => {
  const { dir, g } = repo();
  g('mv', 'old name.txt', 'new name.txt');
  fs.writeFileSync(path.join(dir, 'café "draft".md'), 'x');
  fs.writeFileSync(path.join(dir, 'keep.js'), '2\n');
  const st = await new Workspace(dir).gitStatus();
  const paths = st.files.map((f) => f.path).sort();
  assert.deepEqual(paths, ['café "draft".md', 'keep.js', 'new name.txt']);
});

test('staging a file with a space in its name works', async () => {
  const { dir } = repo();
  fs.writeFileSync(path.join(dir, 'a b.txt'), 'x');
  const ws = new Workspace(dir);
  const f = (await ws.gitStatus()).files.find((x) => x.path === 'a b.txt');
  await ws.gitStage([f.path]);
  assert.equal((await ws.gitStatus()).files.find((x) => x.path === 'a b.txt').index, 'A');
});

test('discarding works for both edited and never-committed files', async () => {
  const { dir } = repo();
  fs.writeFileSync(path.join(dir, 'keep.js'), 'changed\n');
  fs.writeFileSync(path.join(dir, 'brand new.txt'), 'x');
  const ws = new Workspace(dir);
  await ws.gitDiscard(['keep.js', 'brand new.txt']);
  assert.equal(fs.readFileSync(path.join(dir, 'keep.js'), 'utf8'), '1\n');
  assert.equal(fs.existsSync(path.join(dir, 'brand new.txt')), false);
  assert.deepEqual((await ws.gitStatus()).files, []);
});

test('workspace refuses paths outside the folder', () => {
  const { dir } = repo();
  assert.throws(() => new Workspace(dir).abs('../etc/passwd'), /outside/);
});

test('version comparison', () => {
  assert.ok(newer('1.3.10', '1.3.9'));
  assert.ok(newer('1.4.0', '1.3.99'));
  assert.ok(!newer('1.3.1', '1.3.1'));
  assert.ok(newer('1.3.1', '1.3.1-beta.2'));
});

test('a later update check does not undo a downloaded update', async () => {
  const server = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ version: '9.0.0', url: '/x', sha256: 'a', size: 1 })); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const hubUrl = `http://127.0.0.1:${server.address().port}`;
  const u = new Updater({ app: { getVersion: () => '1.0.0' }, getConfig: () => ({ hubUrl, token: 't' }) });
  await u.check();
  assert.equal(u.state.status, 'available');
  u.state.status = 'ready'; // as if the download finished
  await u.check();
  assert.equal(u.state.status, 'ready');
  server.close();
});
