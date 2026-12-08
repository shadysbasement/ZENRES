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
