// ZENRES Development Hub hub: accounts, sessions, agent run tracking, approvals, memory notes,
// collision detection and the live co-editing relay (Yjs). Agents never run here.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as Y from 'yjs';
import { WebSocketServer } from 'ws';
import { openDb, one, all, run, newId, userForToken, redeemInvite, createInvite, issueToken } from './db.js';

const DEFAULT_POLICY = {
  approveStart: false,      // a teammate must approve before an agent starts
  approveMerge: true,       // a teammate must approve before an agent's branch is merged
  allowSelfApprove: true,   // may the requester approve their own request? (teammates always can)
  sandbox: true,            // run agents in a bubblewrap filesystem sandbox
  allowCommands: true,      // may agents run shell commands (passed to each agent's own permission flags)
};
const MAX_MSG = 4 * 1024 * 1024;
const PROJECT_SLUG = /^[a-z0-9._-]{1,64}$/;
const json = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const webUrl = (value) => {
  if (value == null || value === '') return '';
  if (typeof value !== 'string' || value.length > 2000) return null;
  try { const u = new URL(value); return ['http:', 'https:'].includes(u.protocol) ? value : null; }
  catch { return null; }
};

function parseProjectAccess(value) {
  const access = json(value, null);
  if (!access || typeof access !== 'object' || Array.isArray(access)) throw new Error('Invalid TEAMIDE_PROJECT_ACCESS');
  const projects = new Map();
  for (const [project, userIds] of Object.entries(access)) {
    if (!PROJECT_SLUG.test(project) || !Array.isArray(userIds) || userIds.some((id) => typeof id !== 'string' || !id)) {
      throw new Error('Invalid TEAMIDE_PROJECT_ACCESS entry');
    }
    projects.set(project, new Set(userIds));
  }
  return projects;
}

export function createHub({ dbFile = 'teamide.db', log = console.log, downloads = process.env.TEAMIDE_DOWNLOADS,
  downloadSecret = process.env.TEAMIDE_DOWNLOAD_SECRET, deploySecret = process.env.TEAMIDE_DEPLOY_SECRET,
  projectAccess = process.env.TEAMIDE_PROJECT_ACCESS ?? '{}' } = {}) {
  const restrictedProjects = parseProjectAccess(projectAccess);
  const db = openDb(dbFile);
  const conns = new Set(); // {ws, user, project, machine, file, line, subs:Set<room>, watch:Set<runId>}
  const rooms = new Map(); // room -> {doc: Y.Doc, subs:Set<conn>}

  const send = (c, m) => c.ws.readyState === 1 && c.ws.send(JSON.stringify(m));
  const toProject = (project, m, except) => { for (const c of conns) if (c.project === project && c !== except) send(c, m); };
  const toUser = (project, name, m) => { for (const c of conns) if (c.project === project && c.user.name === name) send(c, m); };

  const presence = (project) => [...conns].filter((c) => c.project === project)
    .map((c) => ({ id: c.id, name: c.user.name, machine: c.machine, file: c.file, line: c.line }));

  const session = (id) => {
    const s = one(db, 'SELECT * FROM sessions WHERE id = ?', id);
    return s && { ...s, policy: { ...DEFAULT_POLICY, ...json(s.policy, {}) } };
  };
  const sessionsFor = (project) => all(db, 'SELECT * FROM sessions WHERE project = ? AND archived = 0 ORDER BY created', project)
    .map((s) => ({ ...s, policy: { ...DEFAULT_POLICY, ...json(s.policy, {}) } }));
  // Only the owner's local engine knows whether the worktree still exists.
  const runRow = (r) => r && { ...r, touched: json(r.touched, []), canFollowUp: false };
  const activeRuns = (project) => all(db, `SELECT * FROM runs WHERE project = ? AND status IN ('pending','running') ORDER BY started`, project).map(runRow);
  const recentRuns = (project) => all(db, 'SELECT * FROM runs WHERE project = ? ORDER BY started DESC LIMIT 50', project).map(runRow);
  const projectRun = (c, id) => one(db, 'SELECT * FROM runs WHERE id = ? AND project = ?', id, c.project);
  const noteRow = (n) => ({ ...n, files: json(n.files, {}) });
  const openNotes = (project) => all(db, 'SELECT * FROM notes WHERE project = ? AND resolved = 0 ORDER BY created DESC', project).map(noteRow);
  const latestRepo = (project) => {
    const r = one(db, 'SELECT * FROM repos WHERE project = ? AND branch = ?', project, 'dev');
    return r ? { branch: r.branch, sha: r.sha, by: r.by_user, runId: r.run_id, files: json(r.files, []), summary: r.summary, at: r.at } : null;
  };
  const latestDeploys = (project) => all(db, 'SELECT * FROM deploys WHERE project = ? ORDER BY id DESC LIMIT 20', project)
    .map((d) => ({ project: d.project, branch: d.branch, sha: d.sha, stage: d.stage, status: d.status,
      message: d.message, runUrl: d.run_url, urls: json(d.urls, {}), by: d.by_user, at: d.at }));
  const pendingApprovals = (project) => all(db, `SELECT a.* FROM approvals a JOIN sessions s ON s.id = a.session_id
                                                 WHERE s.project = ? AND a.status = 'pending' ORDER BY a.created`, project);
  const messageRow = (m) => ({ type: 'agent.message', id: m.id, at: m.at, fromRun: m.from_run, fromAgent: m.from_agent,
    fromUser: m.from_user, to: m.to_target, toRuns: json(m.to_runs, []),
    toRun: json(m.to_runs, []).length === 1 ? json(m.to_runs, [])[0] : null,
    toUser: m.to_user, text: m.text, re: m.reply_to, files: json(m.files, []) });
  const messagesFor = (project) => all(db, 'SELECT * FROM agent_messages WHERE project = ? ORDER BY at DESC, rowid DESC LIMIT 200', project).map(messageRow);

  // Record an event in a session's log and push it to everyone on the project.
  function emit(sid, type, user, data = {}) {
    const s = session(sid); if (!s) throw new Error('Unknown session');
    const t = Date.now();
    const { lastInsertRowid } = run(db, 'INSERT INTO events (session_id,t,type,user,data) VALUES (?,?,?,?,?)', sid, t, type, user, JSON.stringify(data));
    toProject(s.project, { type: 'event', sid, ev: { id: Number(lastInsertRowid), t, type, user, ...data } });
  }

  // Files another active run touched, or another person has open, that overlap with `files`.
  function collisions(project, files, { runId, userName }) {
    const set = new Set(files); const hits = [];
    for (const r of activeRuns(project)) {
      if (r.id === runId) continue;
      for (const f of r.touched) if (set.has(f)) hits.push({ file: f, by: `${r.user}'s ${r.agent} agent`, runId: r.id, user: r.user });
    }
    for (const c of conns) {
      if (c.project === project && c.file && set.has(c.file) && c.user.name !== userName) hits.push({ file: c.file, by: `${c.user.name} (editing)`, user: c.user.name });
    }
    return hits;
  }

  function stateFor(c) {
    return { type: 'state', you: { id: c.id, name: c.user.name, role: c.user.role }, project: c.project,
      users: presence(c.project), sessions: sessionsFor(c.project), runs: recentRuns(c.project),
      notes: openNotes(c.project), approvals: pendingApprovals(c.project), defaultPolicy: DEFAULT_POLICY,
      repo: latestRepo(c.project), deploys: latestDeploys(c.project), messages: messagesFor(c.project) };
  }

  function agentMessage(c, m) {
    const source = m.fromRun ? one(db, 'SELECT * FROM runs WHERE id = ? AND project = ?', String(m.fromRun), c.project) : null;
    if (m.fromRun && (!source || source.user !== c.user.name || !['running', 'done', 'stopped'].includes(source.status))) throw new Error('Not your agent');
    const fromAgent = source?.agent || 'human';
    const text = m.text;
    if (typeof text !== 'string' || !text.trim() || text.length > 4000) throw new Error('Message must be 1–4000 characters');
    const files = m.files == null ? [] : m.files;
    if (!Array.isArray(files) || files.length > 20 || files.some((f) => typeof f !== 'string' || !f || f.length > 500 || f.startsWith('/') || f.split('/').includes('..'))) throw new Error('Invalid message files');
    const target = String(m.to || '').trim();
    if (target.length > 100) throw new Error('Invalid message recipient');
    const running = activeRuns(c.project).filter((r) => r.status === 'running');
    let recipients = [], toUser = null;
    if (target === '*') recipients = running.filter((r) => r.id !== source?.id);
    else if (/^@[\w.-]+\/[\w.-]+$/.test(target)) {
      const [user, agent] = target.slice(1).split('/');
      toUser = user;
      recipients = running.filter((r) => r.user.toLowerCase() === user.toLowerCase() && r.agent.toLowerCase() === agent.toLowerCase());
      if (!recipients.length) throw new Error(`No running ${agent} agent for ${user}`);
    } else if (/^@[\w.-]+$/.test(target)) {
      toUser = target.slice(1);
      if (!one(db, 'SELECT id FROM users WHERE name = ?', toUser)) throw new Error('Unknown recipient');
      recipients = running.filter((r) => r.user.toLowerCase() === toUser.toLowerCase());
    } else {
      const r = running.find((x) => x.id === target);
      if (!r) throw new Error('Unknown running agent');
      toUser = r.user; recipients = [r];
    }
    const sid = source?.session_id || m.sid || sessionsFor(c.project)[0]?.id;
    const s = session(sid);
    if (!s || s.project !== c.project) throw new Error('Unknown session');
    const id = newId(8), at = Date.now(), toRuns = recipients.map((r) => r.id);
    const replyTo = m.re == null ? null : String(m.re).slice(0, 100);
    run(db, `INSERT INTO agent_messages(id,project,session_id,at,from_run,from_agent,from_user,to_target,to_runs,to_user,text,reply_to,files)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, id, c.project, sid, at, source?.id || null, fromAgent, c.user.name,
      target, JSON.stringify(toRuns), toUser, text, replyTo, JSON.stringify(files));
    run(db, `DELETE FROM agent_messages WHERE project = ? AND rowid NOT IN
      (SELECT rowid FROM agent_messages WHERE project = ? ORDER BY at DESC, rowid DESC LIMIT 500)`, c.project, c.project);
    const msg = { type: 'agent.message', id, at, fromRun: source?.id || null, fromAgent, fromUser: c.user.name,
      to: target, toRuns, toRun: toRuns.length === 1 ? toRuns[0] : null, toUser, text, ...(replyTo && { re: replyTo }), ...(files.length && { files }) };
    toProject(c.project, msg);
    emit(sid, 'agent.message', c.user.name, { id, at, fromRun: msg.fromRun, fromAgent, fromUser: c.user.name,
      to: target, toRuns, toRun: msg.toRun, toUser, text, re: replyTo, files });
    return { type: 'agent.sent', id, at };
  }

  // ---- live co-editing: one Y.Doc per open file, kept while anyone has it open ----
  function ySub(c, room) {
    let r = rooms.get(room);
    const first = !r;
    if (!r) { r = { doc: new Y.Doc(), subs: new Set() }; rooms.set(room, r); }
    r.subs.add(c); c.subs.add(room);
    send(c, { type: 'y.state', room, update: Buffer.from(Y.encodeStateAsUpdate(r.doc)).toString('base64'), seed: first });
  }
  function yUnsub(c, room) {
    const r = rooms.get(room); c.subs.delete(room);
    if (!r) return;
    r.subs.delete(c);
    if (!r.subs.size) { r.doc.destroy(); rooms.delete(room); } // next opener reseeds from their disk
  }
  function yUpdate(c, room, b64) {
    const r = rooms.get(room); if (!r || !r.subs.has(c)) return;
    const u = Buffer.from(b64, 'base64');
    Y.applyUpdate(r.doc, u);
    for (const o of r.subs) if (o !== c) send(o, { type: 'y.update', room, update: b64 });
  }

  // ---- message handlers ----
  const handlers = {
    ping: () => ({ type: 'pong' }),
    'repo.pushed': (c, m) => {
      if (!/^[a-z0-9._/-]{1,100}$/.test(m.branch || '') || !/^[a-f0-9]{40,64}$/.test(m.sha || '')) throw new Error('Invalid repository update');
      if (one(db, 'SELECT sha FROM repos WHERE project = ? AND branch = ?', c.project, m.branch)?.sha === m.sha) return;
      const files = Array.isArray(m.files) ? m.files.map(String).slice(0, 500).map((f) => f.slice(0, 500)) : [];
      const at = Date.now(), summary = String(m.summary || '').slice(0, 1000), runId = m.runId || null;
      run(db, `INSERT INTO repos(project,branch,sha,by_user,run_id,files,summary,at) VALUES (?,?,?,?,?,?,?,?)
        ON CONFLICT(project,branch) DO UPDATE SET sha=excluded.sha,by_user=excluded.by_user,run_id=excluded.run_id,files=excluded.files,summary=excluded.summary,at=excluded.at`,
        c.project, m.branch, m.sha, c.user.name, runId, JSON.stringify(files), summary, at);
      const update = { type: 'repo.updated', branch: m.branch, sha: m.sha, by: c.user.name, runId, files, summary, at };
      toProject(c.project, update);
      run(db, 'INSERT INTO project_events(project,t,type,user,data) VALUES (?,?,?,?,?)',
        c.project, at, 'repo.pushed', c.user.name, JSON.stringify({ branch: m.branch, sha: m.sha, runId, files, summary }));
    },
    'session.create': (c, m) => {
      const id = newId(4);
      const policy = { ...DEFAULT_POLICY, ...(m.policy || {}) };
      run(db, 'INSERT INTO sessions (id,project,name,created_by,created,policy) VALUES (?,?,?,?,?,?)',
        id, c.project, String(m.name || 'session').slice(0, 60), c.user.name, Date.now(), JSON.stringify(policy));
      toProject(c.project, { type: 'sessions', sessions: sessionsFor(c.project) });
      return { type: 'session.created', sid: id };
    },
    'session.policy': (c, m) => {
      const s = session(m.sid); if (!s || s.project !== c.project) throw new Error('Unknown session');
      if (c.user.role !== 'admin' && s.created_by !== c.user.name) throw new Error('Only the session owner or an admin can change its policy');
      const policy = { ...s.policy, ...m.policy };
      run(db, 'UPDATE sessions SET policy = ? WHERE id = ?', JSON.stringify(policy), s.id);
      emit(s.id, 'policy', c.user.name, { policy });
      toProject(c.project, { type: 'sessions', sessions: sessionsFor(c.project) });
    },
    'session.archive': (c, m) => {
      const s = session(m.sid); if (!s || s.project !== c.project) throw new Error('Unknown session');
      if (c.user.role !== 'admin' && s.created_by !== c.user.name) throw new Error('Only the session owner or an admin can archive it');
      run(db, 'UPDATE sessions SET archived = 1 WHERE id = ? AND project = ?', s.id, c.project);
      toProject(c.project, { type: 'sessions', sessions: sessionsFor(c.project) });
    },
    'session.history': (c, m) => {
      const s = session(m.sid); if (!s || s.project !== c.project) throw new Error('Unknown session');
      const events = all(db, 'SELECT * FROM (SELECT * FROM events WHERE session_id = ? ORDER BY id DESC LIMIT 800) ORDER BY id', s.id)
        .map((e) => ({ id: e.id, t: e.t, type: e.type, user: e.user, ...json(e.data, {}) }));
      return { type: 'session.history', sid: s.id, events };
    },
    chat: (c, m) => {
      const s = session(m.sid); if (!s || s.project !== c.project) throw new Error('Unknown session');
      const text = String(m.text || '');
      const mention = text.match(/^@([\w.-]+(?:\/[\w.-]+)?)\s+([\s\S]+)$/);
      if (mention) {
        const target = mention[1], isRun = !!one(db, 'SELECT id FROM runs WHERE id = ? AND project = ?', target, c.project);
        if (target.includes('/') || isRun) return agentMessage(c, { sid: m.sid, to: target.includes('/') ? `@${target}` : target, text: mention[2] });
      }
      return emit(s.id, 'chat', c.user.name, { text: text.slice(0, 8000) });
    },
    'agent.msg': agentMessage,
    presence: (c, m) => {
      c.file = m.file || null; c.line = m.line ?? null;
      toProject(c.project, { type: 'presence', users: presence(c.project) });
      if (c.file) {
        const hits = collisions(c.project, [c.file], { userName: c.user.name }).filter((h) => h.runId);
        if (hits.length) send(c, { type: 'collision', hits, reason: 'open' });
      }
    },
    cursor: (c, m) => { for (const o of conns) if (o !== c && o.project === c.project && o.file === m.file) send(o, { type: 'cursor', from: c.id, name: c.user.name, file: m.file, sel: m.sel }); },

    // Agent runs are executed by the requester's own local engine; the hub tracks them.
    'run.start': (c, m) => {
      const s = session(m.sid); if (!s || s.project !== c.project) throw new Error('Unknown session');
      if (m.parent) {
        const parent = one(db, 'SELECT * FROM runs WHERE id = ? AND project = ?', m.parent, c.project);
        if (!parent || parent.user !== c.user.name || parent.session_id !== s.id || parent.parent) throw new Error('Invalid parent run');
      }
      const id = m.runId || newId(4);
      run(db, 'INSERT INTO runs (id,session_id,project,user,agent,prompt,status,branch,started,parent) VALUES (?,?,?,?,?,?,?,?,?,?)',
        id, s.id, c.project, c.user.name, String(m.agent), String(m.prompt).slice(0, 20000), m.status || 'running', m.branch || null, Date.now(), m.parent || null);
      emit(s.id, 'run.start', c.user.name, { runId: id, agent: m.agent, prompt: m.prompt, branch: m.branch, parent: m.parent || null, machine: c.machine });
      toProject(c.project, { type: 'runs', runs: recentRuns(c.project) });
      return { type: 'run.started', runId: id };
    },
    'run.status': (c, m) => {
      const r = runRow(projectRun(c, m.runId));
      if (!r || r.user !== c.user.name) throw new Error('Not your run');
      const ended = ['done', 'failed', 'stopped', 'merged', 'discarded', 'conflict'].includes(m.status) ? Date.now() : r.ended;
      run(db, 'UPDATE runs SET status = ?, ended = ?, summary = COALESCE(?, summary), branch = COALESCE(?, branch), turns = COALESCE(?, turns) WHERE id = ?',
        m.status, ended, m.summary ?? null, m.branch ?? null, Number.isInteger(m.turns) ? m.turns : null, r.id);
      emit(r.session_id, 'run.status', c.user.name, { runId: r.id, agent: r.agent, status: m.status, summary: m.summary, diffstat: m.diffstat, files: m.files });
      toProject(c.project, { type: 'runs', runs: recentRuns(c.project) });
    },
    'run.followup': (c, m) => {
      const r = projectRun(c, m.runId);
      if (!r || r.user !== c.user.name) throw new Error('Not your run');
      if (!['running', 'done', 'stopped', 'failed'].includes(r.status)) throw new Error('Run cannot accept a follow-up');
      if (typeof m.text !== 'string' || !m.text.trim() || m.text.length > 8000) throw new Error('Message must be 1–8000 characters');
      emit(r.session_id, 'run.followup', c.user.name, { runId: r.id, user: c.user.name, agent: r.agent, text: m.text });
      return { type: 'run.followup.accepted', runId: r.id };
    },
    'run.output': (c, m) => {
      const r = projectRun(c, m.runId);
      if (!r || r.user !== c.user.name) return;
      const lines = (Array.isArray(m.lines) ? m.lines : [m]).slice(0, 200)
        .map((l) => ({ kind: String(l.kind || 'text').slice(0, 20), text: String(l.text || '').slice(0, 8000) }));
      for (const l of lines) emit(r.session_id, 'run.output', c.user.name, { runId: r.id, agent: r.agent, ...l });
    },
    'run.touch': (c, m) => {
      const r = runRow(projectRun(c, m.runId));
      if (!r || r.user !== c.user.name) return;
      const fresh = (m.files || []).map(String).filter((f) => !r.touched.includes(f));
      if (!fresh.length) return;
      const touched = [...r.touched, ...fresh].slice(-500);
      run(db, 'UPDATE runs SET touched = ? WHERE id = ?', JSON.stringify(touched), r.id);
      toProject(c.project, { type: 'runs', runs: recentRuns(c.project) });
      const hits = collisions(c.project, fresh, { runId: r.id, userName: c.user.name });
      if (hits.length) {
        emit(r.session_id, 'collision', c.user.name, { runId: r.id, agent: r.agent, hits });
        for (const u of new Set(hits.map((h) => h.user))) toUser(c.project, u, { type: 'collision', hits, reason: 'agent', runId: r.id, by: c.user.name });
      }
    },
    // Live view of an agent's file edits (its worktree), for teammates who "watch" the run.
    'run.file': (c, m) => {
      const r = projectRun(c, m.runId);
      if (!r || r.user !== c.user.name || String(m.content).length > 512 * 1024) return;
      for (const o of conns) if (o.project === c.project && o.watch.has(r.id)) send(o, { type: 'run.file', runId: r.id, path: m.path, content: m.content, base: m.base });
    },
    'run.watch': (c, m) => {
      const r = projectRun(c, m.runId); if (!r) throw new Error('Unknown run');
      m.on ? c.watch.add(r.id) : c.watch.delete(r.id);
      toUser(c.project, r.user, { type: 'run.watchers', runId: r.id, add: m.on ? c.user.name : null });
    },
    'run.stop': (c, m) => { // anyone may ask; the owner's engine does the stopping
      const r = projectRun(c, m.runId); if (!r) return;
      toUser(c.project, r.user, { type: 'run.stop', runId: r.id, by: c.user.name });
      emit(r.session_id, 'run.stop.requested', c.user.name, { runId: r.id, agent: r.agent });
    },

    // Approvals: requested by an engine, answered by teammates in their apps.
    'approval.request': (c, m) => {
      const s = session(m.sid); if (!s || s.project !== c.project) throw new Error('Unknown session');
      const id = newId(4);
      run(db, 'INSERT INTO approvals (id,session_id,run_id,requested_by,kind,detail,created) VALUES (?,?,?,?,?,?,?)',
        id, s.id, m.runId || null, c.user.name, String(m.kind), String(m.detail || '').slice(0, 20000), Date.now());
      emit(s.id, 'approval.request', c.user.name, { approvalId: id, runId: m.runId, kind: m.kind, detail: m.detail });
      toProject(c.project, { type: 'approvals', approvals: pendingApprovals(c.project) });
      return { type: 'approval.created', approvalId: id, reqId: m.reqId };
    },
    'approval.resolve': (c, m) => {
      const a = one(db, 'SELECT * FROM approvals WHERE id = ?', m.approvalId);
      if (!a || a.status !== 'pending') throw new Error('Approval is not pending');
      const s = session(a.session_id);
      if (!s || s.project !== c.project) throw new Error('Unknown approval');
      // Denying your own request is always fine; approving it needs the policy (or a one-person team).
      const teamSize = one(db, 'SELECT COUNT(*) AS n FROM users WHERE disabled = 0').n;
      if (a.requested_by === c.user.name && m.approved && !s.policy.allowSelfApprove && teamSize > 1) {
        throw new Error('A teammate has to approve this (session policy)');
      }
      const status = m.approved ? 'approved' : 'denied';
      run(db, 'UPDATE approvals SET status = ?, resolved_by = ?, resolved = ? WHERE id = ?', status, c.user.name, Date.now(), a.id);
      emit(a.session_id, 'approval.resolved', c.user.name, { approvalId: a.id, runId: a.run_id, kind: a.kind, status });
      toUser(c.project, a.requested_by, { type: 'approval.result', approvalId: a.id, runId: a.run_id, kind: a.kind, status, by: c.user.name });
      toProject(c.project, { type: 'approvals', approvals: pendingApprovals(c.project) });
    },

    // Memory notes (pinned to files by content hash) and handoffs (notes addressed to a person).
    'note.create': (c, m) => {
      if (m.sid && session(m.sid)?.project !== c.project) throw new Error('Unknown session');
      const id = newId(4);
      const files = typeof m.files === 'object' && m.files ? m.files : {};
      run(db, 'INSERT INTO notes (id,project,author,title,body,files,to_user,kind,created) VALUES (?,?,?,?,?,?,?,?,?)',
        id, c.project, c.user.name, String(m.title || 'Note').slice(0, 200), String(m.body || '').slice(0, 20000),
        JSON.stringify(files), m.to || null, m.to ? 'handoff' : (m.kind || 'memory'), Date.now());
      toProject(c.project, { type: 'notes', notes: openNotes(c.project) });
      if (m.to) toUser(c.project, m.to, { type: 'handoff', from: c.user.name, title: m.title, noteId: id });
      if (m.sid) emit(m.sid, m.to ? 'handoff' : 'note', c.user.name, { noteId: id, title: m.title, to: m.to || null });
      return { type: 'note.created', noteId: id };
    },
    'note.update': (c, m) => {
      const n = one(db, 'SELECT * FROM notes WHERE id = ? AND project = ?', m.noteId, c.project); if (!n) throw new Error('Unknown note');
      run(db, 'UPDATE notes SET body = COALESCE(?, body), files = COALESCE(?, files), title = COALESCE(?, title) WHERE id = ?',
        m.body ?? null, m.files ? JSON.stringify(m.files) : null, m.title ?? null, n.id);
      toProject(c.project, { type: 'notes', notes: openNotes(c.project) });
    },
    'note.resolve': (c, m) => {
      run(db, 'UPDATE notes SET resolved = 1 WHERE id = ? AND project = ?', m.noteId, c.project);
      toProject(c.project, { type: 'notes', notes: openNotes(c.project) });
    },

    // Everything an agent should know about teammates' work, rendered by the engine.
    context: (c, m) => {
      const sessions = sessionsFor(c.project);
      const chats = all(db, `SELECT e.* FROM events e JOIN sessions s ON s.id = e.session_id
                             WHERE s.project = ? AND e.type IN ('chat','handoff','note','approval.resolved','run.status','agent.message')
                             ORDER BY e.id DESC LIMIT 60`, c.project).reverse()
        .map((e) => ({ t: e.t, type: e.type, user: e.user, session: sessions.find((s) => s.id === e.session_id)?.name, ...json(e.data, {}) }));
      const pushes = all(db, 'SELECT * FROM project_events WHERE project = ? ORDER BY id DESC LIMIT 30', c.project)
        .map((e) => ({ t: e.t, type: e.type, user: e.user, ...json(e.data, {}) }));
      return { type: 'context', reqId: m.reqId, active: activeRuns(c.project).filter((r) => r.id !== m.runId),
        recent: [...chats, ...pushes].sort((a, b) => a.t - b.t).slice(-60), notes: openNotes(c.project), users: presence(c.project), repo: latestRepo(c.project), deploys: latestDeploys(c.project) };
    },

    'y.sub': (c, m) => ySub(c, `${c.project}:${m.path}`),
    'y.unsub': (c, m) => yUnsub(c, `${c.project}:${m.path}`),
    'y.update': (c, m) => yUpdate(c, `${c.project}:${m.path}`, m.update),

    // Admin
    'admin.invite': (c, m) => {
      if (c.user.role !== 'admin') throw new Error('Admins only');
      return { type: 'admin.invite', code: createInvite(db, { role: m.role === 'admin' ? 'admin' : 'member', createdBy: c.user.id, hours: m.hours || 72 }) };
    },
    'admin.users': (c) => {
      if (c.user.role !== 'admin') throw new Error('Admins only');
      return { type: 'admin.users', users: all(db, 'SELECT id,name,role,created,disabled FROM users ORDER BY created') };
    },
    'admin.disable': (c, m) => {
      if (c.user.role !== 'admin') throw new Error('Admins only');
      run(db, 'UPDATE users SET disabled = ? WHERE id = ?', m.disabled ? 1 : 0, m.userId);
      if (m.disabled) run(db, 'UPDATE tokens SET revoked = 1 WHERE user_id = ?', m.userId);
      for (const o of conns) if (o.user.id === m.userId && m.disabled) o.ws.close(4001, 'disabled');
      return handlers['admin.users'](c);
    },
  };

  // ---- HTTP: join with an invite, health check ----
  const server = http.createServer((req, res) => {
    const reply = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (req.method === 'GET' && req.url === '/health') return reply(200, { ok: true });
    if (req.method === 'POST' && req.url === '/api/deploy') {
      if (!deploySecret) return reply(503, { error: 'deploy webhook is disabled' });
      const chunks = []; let size = 0; let tooLarge = false;
      req.on('data', (chunk) => {
        if (tooLarge) return;
        size += chunk.length;
        if (size > 16 * 1024) {
          tooLarge = true;
          reply(413, { error: 'body too large' });
          req.pause();
          res.once('finish', () => req.destroy());
        } else chunks.push(chunk);
      });
      req.on('end', () => {
        if (tooLarge) return;
        const raw = Buffer.concat(chunks);
        const signature = String(req.headers['x-devhub-signature'] || '');
        const expected = `sha256=${crypto.createHmac('sha256', deploySecret).update(raw).digest('hex')}`;
        const a = Buffer.from(signature), b = Buffer.from(expected);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return reply(401, { error: 'invalid signature' });
        let d;
        try { d = JSON.parse(raw.toString('utf8')); } catch { return reply(400, { error: 'invalid JSON' }); }
        if (d.project !== 'zenres' || typeof d.branch !== 'string' || !/^[a-f0-9]{40,64}$/.test(d.sha || '') ||
            !['checks', 'deploy', 'promote'].includes(d.stage) || !['running', 'passed', 'failed'].includes(d.status)) {
          return reply(400, { error: 'invalid deploy status' });
        }
        if (d.urls != null && (typeof d.urls !== 'object' || Array.isArray(d.urls) || Object.getPrototypeOf(d.urls) !== Object.prototype)) {
          return reply(400, { error: 'invalid URLs' });
        }
        const runUrl = webUrl(d.runUrl), urls = {};
        for (const key of ['public', 'app', 'auth']) {
          const url = webUrl(d.urls?.[key]);
          if (url === null) return reply(400, { error: `invalid ${key} URL` });
          if (url) urls[key] = url;
        }
        if (runUrl === null) return reply(400, { error: 'invalid run URL' });
        const item = { project: d.project, branch: d.branch.slice(0, 100), sha: d.sha, stage: d.stage, status: d.status,
          message: String(d.message || '').slice(0, 1000), runUrl, urls,
          by: String(d.by || '').slice(0, 100), at: Number.isFinite(d.at) ? d.at : Date.now() };
        run(db, 'INSERT INTO deploys(project,branch,sha,stage,status,message,run_url,urls,by_user,at) VALUES (?,?,?,?,?,?,?,?,?,?)',
          item.project, item.branch, item.sha, item.stage, item.status, item.message, item.runUrl, JSON.stringify(item.urls), item.by, item.at);
        run(db, `DELETE FROM deploys WHERE project = ? AND id NOT IN
          (SELECT id FROM deploys WHERE project = ? ORDER BY id DESC LIMIT 50)`, item.project, item.project);
        toProject(item.project, { type: 'deploy.status', ...item });
        reply(200, { ok: true });
      });
      return;
    }
    // Teammates download the desktop app from the hub (files placed in TEAMIDE_DOWNLOADS), but only
    // through a signed, expiring link made by the password-protected website:
    //   /download/<file>?exp=<unix seconds>&sig=<hex HMAC-SHA256(secret, "<file>:<exp>")>
    const u = new URL(req.url, 'http://x');
    const dl = (req.method === 'GET' || req.method === 'HEAD') && u.pathname.match(/^\/download\/([\w.-]+\.AppImage)$/);
    if (dl && downloads) {
      if (!downloadSecret) return reply(403, { error: 'downloads are disabled' });
      const exp = Number(u.searchParams.get('exp'));
      const sig = Buffer.from(String(u.searchParams.get('sig') || ''), 'utf8');
      const want = Buffer.from(crypto.createHmac('sha256', downloadSecret).update(`${dl[1]}:${exp}`).digest('hex'), 'utf8');
      const now = Date.now() / 1000;
      if (!Number.isInteger(exp) || exp < now || exp > now + 7 * 86400 || sig.length !== want.length || !crypto.timingSafeEqual(sig, want)) {
        return reply(403, { error: 'This download link is invalid or expired. Get a new one from the team website.' });
      }
      const file = path.join(downloads, dl[1]);
      if (!fs.existsSync(file)) return reply(404, { error: 'not found' });
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': fs.statSync(file).size, 'content-disposition': `attachment; filename="${dl[1]}"` });
      if (req.method === 'HEAD') return res.end();
      return fs.createReadStream(file).pipe(res);
    }
    // The desktop app asks which version is published, then downloads it through a short signed link.
    // deploy.sh --appimage writes ZENRES-Development-Hub.json ({version, sha256, size}) next to the file.
    if (req.method === 'GET' && u.pathname === '/api/app/latest') {
      const user = userForToken(db, (req.headers.authorization || '').replace(/^Bearer /, ''));
      if (!user) return reply(401, { error: 'sign in first' });
      if (!downloads || !downloadSecret) return reply(503, { error: 'App updates are not set up on this hub' });
      // Channels: stable (ZENRES-Development-Hub.*) and beta (ZENRES-Development-Hub-beta.*). Beta
      // testers get whichever of the two is newer, so they are never left behind a stable release.
      const read = (base) => {
        const m = json(fs.existsSync(path.join(downloads, `${base}.json`)) ? fs.readFileSync(path.join(downloads, `${base}.json`), 'utf8') : '', null);
        return m?.version && fs.existsSync(path.join(downloads, `${base}.AppImage`)) ? { ...m, base } : null;
      };
      const newer = (a, b) => { const p = (v) => String(v).split(/[.-]/).map((x) => (/^\d+$/.test(x) ? +x : x)); const x = p(a), y = p(b);
        for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return String(a).length < String(b).length; };
      const stable = read('ZENRES-Development-Hub');
      const beta = u.searchParams.get('channel') === 'beta' ? read('ZENRES-Development-Hub-beta') : null;
      const manifest = beta && (!stable || newer(beta.version, stable.version)) ? beta : stable;
      if (!manifest) return reply(404, { error: 'No app has been published yet' });
      const file = `${manifest.base}.AppImage`;
      const exp = Math.floor(Date.now() / 1000) + 3600;
      const sig = crypto.createHmac('sha256', downloadSecret).update(`${file}:${exp}`).digest('hex');
      return reply(200, { version: String(manifest.version), channel: manifest.base.endsWith('-beta') ? 'beta' : 'stable', sha256: manifest.sha256 || null, size: manifest.size || fs.statSync(path.join(downloads, file)).size,
        notes: String(manifest.notes || '').slice(0, 4000), published: manifest.published || null, url: `/download/${file}?exp=${exp}&sig=${sig}` });
    }
    if (req.method === 'POST' && req.url === '/api/join') {
      let body = '';
      req.on('data', (d) => { body += d; if (body.length > 10000) req.destroy(); });
      req.on('end', () => {
        try { const { code, name } = JSON.parse(body); const r = redeemInvite(db, code, name); reply(200, { token: r.token, user: r.user }); }
        catch (e) { reply(400, { error: e.message }); }
      });
      return;
    }
    reply(404, { error: 'not found' });
  });

  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MSG });
  server.on('upgrade', (req, socket, head) => {
    const u = new URL(req.url, 'http://x');
    const token = (req.headers.authorization || '').replace(/^Bearer /, '') || u.searchParams.get('token');
    const user = userForToken(db, token);
    const project = (u.searchParams.get('project') || '').toLowerCase();
    if (u.pathname !== '/ws' || !user || !PROJECT_SLUG.test(project)) {
      console.log(`ws refused: ${u.pathname !== '/ws' ? 'bad path' : !user ? 'unknown or revoked token' : `bad project "${project.slice(0, 80)}"`} from ${req.headers['x-forwarded-for'] || socket.remoteAddress}`);
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); return socket.destroy();
    }
    const allowedUsers = restrictedProjects.get(project);
    if (allowedUsers && !allowedUsers.has(user.id)) {
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      const c = { ws, id: newId(3), user, project, machine: (u.searchParams.get('machine') || '').slice(0, 40), file: null, line: null, subs: new Set(), watch: new Set() };
      conns.add(c);
      ws.on('pong', () => { c.alive = true; });
      console.log(`ws open: ${user.name} project=${project} machine=${c.machine} (${conns.size} connected)`);
      if (!sessionsFor(project).length) handlers['session.create'](c, { name: 'main' });
      send(c, stateFor(c));
      toProject(project, { type: 'presence', users: presence(project) }, c);
      ws.on('message', (d) => {
        let m;
        try { m = JSON.parse(d); } catch { return; }
        try {
          const h = handlers[m.type];
          if (!h) throw new Error(`Unknown message ${m.type}`);
          const out = h(c, m);
          if (out) send(c, { ...out, reqId: m.reqId });
          else if (m.reqId != null) send(c, { type: 'ok', reqId: m.reqId }); // always acknowledge requests
        } catch (e) { send(c, { type: 'error', message: e.message, reqId: m.reqId, of: m.type }); }
      });
      ws.on('close', (code) => {
        conns.delete(c);
        console.log(`ws closed: ${user.name} project=${project} code=${code} (${conns.size} connected)`);
        for (const room of [...c.subs]) yUnsub(c, room);
        toProject(project, { type: 'presence', users: presence(project) });
      });
    });
  });
  // Keep connections alive through proxies.
  // Heartbeat: drop connections that stop answering pings (sleeping laptops, VPN/NAT drops), so
  // presence stays true and the app notices and reconnects.
  const iv = setInterval(() => {
    for (const c of conns) {
      if (c.ws.readyState !== 1) continue;
      if (c.alive === false) { c.ws.terminate(); continue; }
      c.alive = false; c.ws.ping();
    }
  }, 20000);
  server.on('close', () => clearInterval(iv));
  // On restart, tell every app right away (1012 = service restart) so they reconnect in a second.
  const shutdown = (done) => {
    for (const c of conns) try { c.ws.close(1012, 'hub restarting'); } catch {}
    server.close(done);
    setTimeout(() => { for (const c of conns) try { c.ws.terminate(); } catch {} }, 1500).unref();
  };

  return { server, db, issueToken: (uid) => issueToken(db, uid), log, shutdown };
}
