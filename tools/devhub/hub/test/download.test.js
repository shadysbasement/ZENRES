import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createHub } from '../src/server.js';

test('downloads need a valid, unexpired signature', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tide-dl-'));
  fs.mkdirSync(path.join(tmp, 'dl'));
  fs.writeFileSync(path.join(tmp, 'dl', 'App.AppImage'), 'binary');
  const secret = 'test-secret';
  const { server } = createHub({ dbFile: path.join(tmp, 'h.db'), downloads: path.join(tmp, 'dl'), downloadSecret: secret });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/download/App.AppImage`;
  const sign = (exp, name = 'App.AppImage') => crypto.createHmac('sha256', secret).update(`${name}:${exp}`).digest('hex');
  const now = Math.floor(Date.now() / 1000);

  assert.equal((await fetch(base)).status, 403, 'no signature');
  assert.equal((await fetch(`${base}?exp=${now + 600}&sig=${'0'.repeat(64)}`)).status, 403, 'wrong signature');
  assert.equal((await fetch(`${base}?exp=${now - 10}&sig=${sign(now - 10)}`)).status, 403, 'expired');
  assert.equal((await fetch(`${base}?exp=${now + 30 * 86400}&sig=${sign(now + 30 * 86400)}`)).status, 403, 'too far in the future');
  const ok = await fetch(`${base}?exp=${now + 600}&sig=${sign(now + 600)}`);
  assert.equal(ok.status, 200); assert.equal(await ok.text(), 'binary');
  server.close();

  const { server: s2 } = createHub({ dbFile: path.join(tmp, 'h2.db'), downloads: path.join(tmp, 'dl'), downloadSecret: '' });
  await new Promise((r) => s2.listen(0, '127.0.0.1', r));
  assert.equal((await fetch(`http://127.0.0.1:${s2.address().port}/download/App.AppImage`)).status, 403, 'no secret configured: disabled');
  s2.close();
});

test('signed-in apps can ask for the latest published version', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tide-upd-'));
  fs.mkdirSync(path.join(tmp, 'dl'));
  const { server, issueToken, db } = createHub({ dbFile: path.join(tmp, 'h.db'), downloads: path.join(tmp, 'dl'), downloadSecret: 's' });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  db.prepare("INSERT INTO users (id,name,role,created) VALUES ('u1','ana','admin',0)").run();
  const token = issueToken('u1');
  const latest = () => fetch(`${origin}/api/app/latest`, { headers: { authorization: `Bearer ${token}` } });

  assert.equal((await fetch(`${origin}/api/app/latest`)).status, 401, 'needs a token');
  assert.equal((await latest()).status, 404, 'nothing published yet');
  fs.writeFileSync(path.join(tmp, 'dl', 'ZENRES-Development-Hub.AppImage'), 'v2-binary');
  fs.writeFileSync(path.join(tmp, 'dl', 'ZENRES-Development-Hub.json'), JSON.stringify({ version: '0.5.0', sha256: 'abc', size: 9 }));
  const res = await latest();
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.version, '0.5.0');
  const dl = await fetch(origin + body.url);
  assert.equal(dl.status, 200, 'the returned link downloads the app');
  assert.equal(await dl.text(), 'v2-binary');

  // Beta channel: gets the beta build only while it is newer than stable.
  const beta = () => fetch(`${origin}/api/app/latest?channel=beta`, { headers: { authorization: `Bearer ${token}` } }).then((r) => r.json());
  assert.equal((await beta()).version, '0.5.0', 'no beta published: beta testers get stable');
  fs.writeFileSync(path.join(tmp, 'dl', 'ZENRES-Development-Hub-beta.AppImage'), 'beta-binary');
  fs.writeFileSync(path.join(tmp, 'dl', 'ZENRES-Development-Hub-beta.json'), JSON.stringify({ version: '1.0.0-beta.1' }));
  const b1 = await beta();
  assert.equal(b1.version, '1.0.0-beta.1'); assert.equal(b1.channel, 'beta');
  assert.equal(await (await fetch(origin + b1.url)).text(), 'beta-binary');
  assert.equal((await (await latest()).json()).version, '0.5.0', 'stable users never see beta builds');
  fs.writeFileSync(path.join(tmp, 'dl', 'ZENRES-Development-Hub.json'), JSON.stringify({ version: '1.0.0' }));
  assert.equal((await beta()).version, '1.0.0', 'a stable release supersedes its beta');
  server.close();
});
