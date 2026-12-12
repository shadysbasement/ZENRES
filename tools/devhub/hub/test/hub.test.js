import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import WebSocket from 'ws';
import * as Y from 'yjs';
import { createHub } from '../src/server.js';
import { createUser, issueToken, createInvite, openDb } from '../src/db.js';
import { DatabaseSync } from 'node:sqlite';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tide-'));

function client(port, token, project = 'zenres') {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?project=${project}&machine=test`, { headers: { authorization: `Bearer ${token}` } });
    const c = { ws, msgs: [], waiters: [] };
    c.send = (m) => ws.send(JSON.stringify(m));
    c.next = (pred, ms = 2000) => new Promise((res, rej) => {
      const hit = c.msgs.find(pred); if (hit) { c.msgs.splice(c.msgs.indexOf(hit), 1); return res(hit); }
      const w = { pred, res }; c.waiters.push(w);
      setTimeout(() => rej(new Error('timeout waiting')), ms);
    });
    ws.on('message', (d) => {
      const m = JSON.parse(d);
      const w = c.waiters.find((w) => w.pred(m));
      if (w) { c.waiters.splice(c.waiters.indexOf(w), 1); w.res(m); } else c.msgs.push(m);
    });
    ws.on('open', () => resolve(c));
    ws.on('unexpected-response', (_request, response) => {
      response.resume();
      reject(new Error(`Hub returned ${response.statusCode}`));
    });
  });
}

test('hub end to end', async () => {
  const { server, db } = createHub({ dbFile: path.join(tmp, 'hub.db') });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const admin = createUser(db, 'ana', 'admin');
  const tA = issueToken(db, admin.id);

  // join by invite
  const code = createInvite(db);
  const res = await fetch(`http://127.0.0.1:${port}/api/join`, { method: 'POST', body: JSON.stringify({ code, name: 'bo' }) });
  const { token: tB } = await res.json();
  assert.ok(tB.startsWith('tide_'));
  const reuse = await fetch(`http://127.0.0.1:${port}/api/join`, { method: 'POST', body: JSON.stringify({ code, name: 'cy' }) });
  assert.equal(reuse.status, 400);

  await assert.rejects(client(port, 'bad'));
  const a = await client(port, tA), b = await client(port, tB);
  const sa = await a.next((m) => m.type === 'state');
  const sid = sa.sessions[0].id;
  await b.next((m) => m.type === 'state');

  // run + collision: bo has a file open that ana's agent touches
  b.send({ type: 'presence', file: 'src/app.js' });
  await a.next((m) => m.type === 'presence' && m.users.some((u) => u.file === 'src/app.js'));
  a.send({ type: 'run.start', sid, agent: 'claude', prompt: 'refactor', reqId: 1 });
  const { runId } = await a.next((m) => m.type === 'run.started');
  a.send({ type: 'run.touch', runId, files: ['src/app.js'] });
  const col = await b.next((m) => m.type === 'collision');
  assert.equal(col.hits[0].file, 'src/app.js');

  // context includes the active run for others
  b.send({ type: 'context', reqId: 9 });
  const ctx = await b.next((m) => m.type === 'context');
  assert.equal(ctx.active[0].id, runId);

  // approvals: by default the requester may approve their own request
  assert.equal(sa.sessions[0].policy.allowSelfApprove, true);
  a.send({ type: 'approval.request', sid, runId, kind: 'merge', detail: 'merge branch', reqId: 20 });
  const { approvalId: own } = await a.next((m) => m.type === 'approval.created' && m.reqId === 20);
  a.send({ type: 'approval.resolve', approvalId: own, approved: true, reqId: 21 });
  const ownResult = await a.next((m) => m.type === 'approval.result' && m.approvalId === own);
  assert.equal(ownResult.status, 'approved');
  assert.equal(ownResult.by, 'ana');

  // a session can still require a teammate: then the requester cannot self-approve; a teammate can
  a.send({ type: 'session.policy', sid, policy: { allowSelfApprove: false }, reqId: 22 });
  await a.next((m) => m.type === 'sessions');
  a.send({ type: 'approval.request', sid, runId, kind: 'merge', detail: 'merge branch', reqId: 2 });
  const { approvalId } = await a.next((m) => m.type === 'approval.created' && m.reqId === 2);
  a.send({ type: 'approval.resolve', approvalId, approved: true, reqId: 3 });
  const err = await a.next((m) => m.type === 'error' && m.reqId === 3);
  assert.match(err.message, /teammate/);
  b.send({ type: 'approval.resolve', approvalId, approved: true });
  const result = await a.next((m) => m.type === 'approval.result' && m.approvalId === approvalId);
  assert.equal(result.status, 'approved');
  a.send({ type: 'session.policy', sid, policy: { allowSelfApprove: true }, reqId: 23 });
  await a.next((m) => m.type === 'sessions');

  // notes + handoff
  a.send({ type: 'note.create', title: 'Auth uses JWT', body: 'see auth.js', files: { 'auth.js': 'abc' }, to: 'bo', sid });
  await b.next((m) => m.type === 'handoff');

  // Yjs: first subscriber seeds, second receives the merged state, edits merge
  a.send({ type: 'y.sub', path: 'README.md' });
  const s1 = await a.next((m) => m.type === 'y.state');
  assert.equal(s1.seed, true);
  const da = new Y.Doc(); Y.applyUpdate(da, Buffer.from(s1.update, 'base64'));
  da.on('update', (u) => a.send({ type: 'y.update', path: 'README.md', update: Buffer.from(u).toString('base64') }));
  da.getText('t').insert(0, 'hello');
  b.send({ type: 'y.sub', path: 'README.md' });
  const s2 = await b.next((m) => m.type === 'y.state');
  assert.equal(s2.seed, false);
  const dbDoc = new Y.Doc(); Y.applyUpdate(dbDoc, Buffer.from(s2.update, 'base64'));
  assert.equal(dbDoc.getText('t').toString(), 'hello');
  dbDoc.on('update', (u) => b.send({ type: 'y.update', path: 'README.md', update: Buffer.from(u).toString('base64') }));
  dbDoc.getText('t').insert(5, ' world');
  const up = await a.next((m) => m.type === 'y.update');
  Y.applyUpdate(da, Buffer.from(up.update, 'base64'));
  assert.equal(da.getText('t').toString(), 'hello world');

  // projects are isolated
  const other = await client(port, tA, 'other');
  const so = await other.next((m) => m.type === 'state');
  assert.equal(so.runs.length, 0);
  assert.equal(so.repo, null);

  for (const c of [a, b, other]) c.ws.close();
  server.close();
});

test('a private project allows only its listed accounts and keeps live files in the project', async (t) => {
  const { server, db } = createHub({ dbFile: ':memory:', projectAccess: '{"vertex":["owner","teammate"]}' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const port = server.address().port;
  const account = db.prepare('INSERT INTO users (id, name, role, created) VALUES (?, ?, ?, 0)');
  account.run('owner', 'ana', 'admin');
  account.run('teammate', 'bo', 'member');
  account.run('outsider', 'cy', 'admin');
  const ownerToken = issueToken(db, 'owner');
  const outsiderToken = issueToken(db, 'outsider');
  await assert.rejects(client(port, outsiderToken, 'VERTEX'), /403/);

  const owner = await client(port, ownerToken, 'vertex');
  const teammate = await client(port, issueToken(db, 'teammate'), 'vertex');
  const outsider = await client(port, outsiderToken, 'zenres');
  t.after(() => { for (const c of [owner, teammate, outsider]) c.ws.close(); });
  const { sessions: [session] } = await owner.next((m) => m.type === 'state');
  const state = await teammate.next((m) => m.type === 'state');
  assert.deepEqual(state.users.map((user) => user.name), ['ana', 'bo']);
  assert.equal((await outsider.next((m) => m.type === 'state')).project, 'zenres');

  owner.send({ type: 'run.start', sid: session.id, agent: 'mock', prompt: 'Edit README' });
  const { runId } = await owner.next((m) => m.type === 'run.started');
  outsider.send({ type: 'run.watch', runId, on: true, reqId: 1 });
  assert.equal((await outsider.next((m) => m.reqId === 1)).type, 'error');
  outsider.send({ type: 'chat', sid: session.id, text: 'Outside project', reqId: 2 });
  assert.equal((await outsider.next((m) => m.reqId === 2)).type, 'error');

  teammate.send({ type: 'run.watch', runId, on: true, reqId: 3 });
  assert.equal((await teammate.next((m) => m.reqId === 3)).type, 'ok');
  owner.send({ type: 'run.file', runId, path: 'README.md', content: 'Vertex' });
  assert.equal((await teammate.next((m) => m.type === 'run.file')).content, 'Vertex');

  owner.send({ type: 'y.sub', path: 'README.md' });
  assert.equal((await owner.next((m) => m.type === 'y.state')).seed, true);
  teammate.send({ type: 'y.sub', path: 'README.md' });
  assert.equal((await teammate.next((m) => m.type === 'y.state')).seed, false);
  outsider.send({ type: 'y.sub', path: 'README.md' });
  assert.equal((await outsider.next((m) => m.type === 'y.state')).seed, true);
  assert.equal(outsider.msgs.some((m) => m.type === 'run.file'), false);
});

test('signed deploy webhook rejects bad signatures and persists status', async () => {
  const secret = 'test-deploy-secret';
  const { server, db } = createHub({ dbFile: path.join(tmp, 'deploy.db'), deploySecret: secret });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const port = server.address().port;
    const user = createUser(db, 'webhook-user');
    const c = await client(port, issueToken(db, user.id));
    await c.next((m) => m.type === 'state');
    const body = JSON.stringify({ project: 'zenres', branch: 'dev', sha: 'a'.repeat(40), stage: 'checks', status: 'passed', by: 'github-user', runUrl: 'https://example.test/run', urls: { public: 'https://www.zenres.in' } });
    const url = `http://127.0.0.1:${port}/api/deploy`;
    const bad = await fetch(url, { method: 'POST', headers: { 'x-devhub-signature': 'sha256=wrong' }, body });
    assert.equal(bad.status, 401);
    const signature = `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;
    const good = await fetch(url, { method: 'POST', headers: { 'x-devhub-signature': signature }, body });
    assert.equal(good.status, 200);
    const event = await c.next((m) => m.type === 'deploy.status');
    assert.equal(event.status, 'passed');
    assert.equal(event.by, 'github-user');
    assert.equal(event.urls.public, 'https://www.zenres.in');
    const another = await client(port, issueToken(db, user.id));
    const state = await another.next((m) => m.type === 'state');
    assert.equal(state.deploys[0].sha, 'a'.repeat(40));
    assert.equal(state.deploys[0].by, 'github-user');
    const signed = (payload) => ({ method: 'POST', headers: { 'x-devhub-signature': `sha256=${crypto.createHmac('sha256', secret).update(payload).digest('hex')}` }, body: payload });
    const badUrl = JSON.stringify({ project: 'zenres', branch: 'dev', sha: 'a'.repeat(40), stage: 'deploy', status: 'running', runUrl: 'javascript:alert(1)' });
    assert.equal((await fetch(url, signed(badUrl))).status, 400);
    const badShape = JSON.stringify({ project: 'zenres', branch: 'dev', sha: 'a'.repeat(40), stage: 'deploy', status: 'running', urls: [] });
    assert.equal((await fetch(url, signed(badShape))).status, 400);
    const tooBig = 'x'.repeat(17 * 1024);
    const oversized = await fetch(url, signed(tooBig));
    assert.equal(oversized.status, 413);
    c.ws.close(); another.ws.close();
  } finally { server.close(); }
});

test('repo update is broadcast, logged in context, and restored on reconnect', async () => {
  const { server, db } = createHub({ dbFile: path.join(tmp, 'repo.db') });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const port = server.address().port;
    const user = createUser(db, 'repo-user');
    const token = issueToken(db, user.id);
    const a = await client(port, token), b = await client(port, token);
    await a.next((m) => m.type === 'state'); await b.next((m) => m.type === 'state');
    a.send({ type: 'repo.pushed', branch: 'dev', sha: 'b'.repeat(40), runId: 'run-1', files: ['src/app.js'], summary: 'Add app line' });
    await a.next((m) => m.type === 'repo.updated');
    assert.equal((await b.next((m) => m.type === 'repo.updated')).by, 'repo-user');
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(a.msgs.filter((m) => m.type === 'repo.updated').length, 0);
    b.send({ type: 'context', reqId: 42 });
    const ctx = await b.next((m) => m.type === 'context');
    assert.equal(ctx.repo.sha, 'b'.repeat(40));
    assert.ok(ctx.recent.some((e) => e.type === 'repo.pushed' && e.files.includes('src/app.js')));
    assert.equal(ctx.recent.filter((e) => e.type === 'repo.pushed').length, 1);
    a.send({ type: 'repo.pushed', branch: 'dev', sha: 'b'.repeat(40), runId: 'run-1', files: ['src/app.js'], summary: 'Add app line', reqId: 99 });
    await a.next((m) => m.reqId === 99);
    b.send({ type: 'context', reqId: 43 });
    assert.equal((await b.next((m) => m.type === 'context' && m.reqId === 43)).recent.filter((e) => e.type === 'repo.pushed').length, 1);
    const reconnect = await client(port, token);
    assert.equal((await reconnect.next((m) => m.type === 'state')).repo.summary, 'Add app line');
    a.ws.close(); b.ws.close(); reconnect.ws.close();
  } finally { server.close(); }
});

test('migrates an existing deploy table without losing rows', () => {
  const file = path.join(tmp, 'old-deploy.db');
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE deploys (id INTEGER PRIMARY KEY AUTOINCREMENT, project TEXT NOT NULL, branch TEXT NOT NULL,
    sha TEXT NOT NULL, stage TEXT NOT NULL, status TEXT NOT NULL, message TEXT, run_url TEXT, urls TEXT, at INTEGER NOT NULL);
    INSERT INTO deploys(project,branch,sha,stage,status,at) VALUES ('zenres','dev','abc','checks','passed',1);`);
  old.close();
  const migrated = openDb(file);
  assert.equal(migrated.prepare('SELECT by_user FROM deploys WHERE sha = ?').get('abc').by_user, null);
  migrated.close();
});

test('agent messages resolve runs, reject spoofing, and persist for project state', async () => {
  const { server, db } = createHub({ dbFile: path.join(tmp, 'messages.db') });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  try {
    const port = server.address().port;
    const ana = createUser(db, 'msg-ana'), bo = createUser(db, 'msg-bo');
    const a = await client(port, issueToken(db, ana.id));
    const b = await client(port, issueToken(db, bo.id));
    const sid = (await a.next((m) => m.type === 'state')).sessions[0].id;
    await b.next((m) => m.type === 'state');
    a.send({ type: 'run.start', sid, runId: 'aaaa0001', agent: 'mock', prompt: 'ask', status: 'running' });
    b.send({ type: 'run.start', sid, runId: 'bbbb0002', agent: 'mock', prompt: 'answer', status: 'running' });
    await a.next((m) => m.type === 'run.started' && m.runId === 'aaaa0001');
    await b.next((m) => m.type === 'run.started' && m.runId === 'bbbb0002');
    a.send({ type: 'agent.msg', fromRun: 'aaaa0001', to: '@msg-bo/mock', text: 'Which file?', files: ['src/app.js'] });
    const ask = await b.next((m) => m.type === 'agent.message');
    assert.equal(ask.fromUser, 'msg-ana');
    assert.equal(ask.fromAgent, 'mock');
    assert.deepEqual(ask.toRuns, ['bbbb0002']);
    assert.equal(ask.toRun, 'bbbb0002');
    b.send({ type: 'agent.msg', fromRun: 'bbbb0002', to: 'aaaa0001', re: ask.id, text: 'src/app.js' });
    const answer = await a.next((m) => m.type === 'agent.message' && m.re === ask.id);
    assert.equal(answer.toRun, 'aaaa0001');
    b.send({ type: 'agent.msg', fromRun: 'aaaa0001', to: '*', text: 'forged', reqId: 50 });
    assert.match((await b.next((m) => m.type === 'error' && m.reqId === 50)).message, /Not your agent/);
    a.send({ type: 'chat', sid, text: '@msg-bo/mock Human question?' });
    const human = await b.next((m) => m.type === 'agent.message' && m.fromAgent === 'human');
    assert.deepEqual(human.toRuns, ['bbbb0002']);
    a.send({ type: 'agent.msg', fromRun: 'aaaa0001', to: '@msg-bo', text: 'User and agents', reqId: 52 });
    assert.deepEqual((await b.next((m) => m.type === 'agent.message' && m.text === 'User and agents')).toRuns, ['bbbb0002']);
    a.send({ type: 'agent.msg', fromRun: 'aaaa0001', to: '*', text: 'All agents', reqId: 53 });
    assert.deepEqual((await b.next((m) => m.type === 'agent.message' && m.text === 'All agents')).toRuns, ['bbbb0002']);
    const reconnect = await client(port, issueToken(db, ana.id));
    const state = await reconnect.next((m) => m.type === 'state');
    assert.equal(state.messages.length, 5);
    assert.equal(state.messages[0].text, 'All agents');
    reconnect.send({ type: 'context', reqId: 51 });
    const context = await reconnect.next((m) => m.type === 'context' && m.reqId === 51);
    assert.equal(context.recent.filter((e) => e.type === 'agent.message').length, 5);
    a.ws.close(); b.ws.close(); reconnect.ws.close();
  } finally { server.close(); }
});
