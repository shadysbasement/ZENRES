// SQLite storage for the hub (node:sqlite, no native build needed).
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
export const newId = (n = 6) => crypto.randomBytes(n).toString('hex');

export function openDb(file) {
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL COLLATE NOCASE,
      role TEXT NOT NULL DEFAULT 'member', created INTEGER NOT NULL, disabled INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS tokens (
      hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), label TEXT,
      created INTEGER NOT NULL, last_used INTEGER, revoked INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS invites (
      hash TEXT PRIMARY KEY, role TEXT NOT NULL DEFAULT 'member', created_by TEXT,
      created INTEGER NOT NULL, expires INTEGER NOT NULL, used_by TEXT);
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY, project TEXT NOT NULL, name TEXT NOT NULL, created_by TEXT,
      created INTEGER NOT NULL, policy TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT NOT NULL, t INTEGER NOT NULL,
      type TEXT NOT NULL, user TEXT, data TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS events_session ON events(session_id, id);
    CREATE TABLE IF NOT EXISTS project_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT, project TEXT NOT NULL, t INTEGER NOT NULL,
      type TEXT NOT NULL, user TEXT, data TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS project_events_project ON project_events(project, id DESC);
    CREATE TABLE IF NOT EXISTS agent_messages (
      id TEXT PRIMARY KEY, project TEXT NOT NULL, session_id TEXT, at INTEGER NOT NULL,
      from_run TEXT, from_agent TEXT NOT NULL, from_user TEXT NOT NULL,
      to_target TEXT NOT NULL, to_runs TEXT NOT NULL DEFAULT '[]', to_user TEXT,
      text TEXT NOT NULL, reply_to TEXT, files TEXT NOT NULL DEFAULT '[]');
    CREATE INDEX IF NOT EXISTS agent_messages_project ON agent_messages(project, at DESC);
    CREATE TABLE IF NOT EXISTS runs (
      id TEXT PRIMARY KEY, session_id TEXT NOT NULL, project TEXT NOT NULL, user TEXT NOT NULL,
      agent TEXT NOT NULL, prompt TEXT NOT NULL, status TEXT NOT NULL, branch TEXT,
      started INTEGER NOT NULL, ended INTEGER, touched TEXT NOT NULL DEFAULT '[]', summary TEXT,
      parent TEXT, turns INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS approvals (
      id TEXT PRIMARY KEY, session_id TEXT NOT NULL, run_id TEXT, requested_by TEXT NOT NULL,
      kind TEXT NOT NULL, detail TEXT, status TEXT NOT NULL DEFAULT 'pending',
      resolved_by TEXT, created INTEGER NOT NULL, resolved INTEGER);
    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY, project TEXT NOT NULL, author TEXT NOT NULL, title TEXT NOT NULL,
      body TEXT NOT NULL, files TEXT NOT NULL DEFAULT '{}', to_user TEXT, kind TEXT NOT NULL DEFAULT 'memory',
      created INTEGER NOT NULL, resolved INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS repos (
      project TEXT NOT NULL, branch TEXT NOT NULL, sha TEXT NOT NULL, by_user TEXT NOT NULL,
      run_id TEXT, files TEXT NOT NULL, summary TEXT NOT NULL, at INTEGER NOT NULL,
      PRIMARY KEY (project, branch));
    CREATE TABLE IF NOT EXISTS deploys (
      id INTEGER PRIMARY KEY AUTOINCREMENT, project TEXT NOT NULL, branch TEXT NOT NULL,
      sha TEXT NOT NULL, stage TEXT NOT NULL, status TEXT NOT NULL, message TEXT,
      run_url TEXT, urls TEXT, by_user TEXT, at INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS deploys_project ON deploys(project, id DESC);
  `);
  // Existing VPS databases predate the deploy actor column.
  if (!db.prepare('PRAGMA table_info(deploys)').all().some((c) => c.name === 'by_user')) {
    db.exec('ALTER TABLE deploys ADD COLUMN by_user TEXT');
  }
  const runColumns = db.prepare('PRAGMA table_info(runs)').all().map((c) => c.name);
  if (!runColumns.includes('parent')) db.exec('ALTER TABLE runs ADD COLUMN parent TEXT');
  if (!runColumns.includes('turns')) db.exec('ALTER TABLE runs ADD COLUMN turns INTEGER NOT NULL DEFAULT 0');
  // v1: people may approve their own requests by default. Sessions saved under the old default
  // stored allowSelfApprove:false explicitly, so switch those over once.
  if (db.prepare('PRAGMA user_version').get().user_version < 1) {
    for (const s of db.prepare('SELECT id, policy FROM sessions').all()) {
      let p; try { p = JSON.parse(s.policy || '{}'); } catch { continue; }
      if (p.allowSelfApprove === false) { p.allowSelfApprove = true; db.prepare('UPDATE sessions SET policy = ? WHERE id = ?').run(JSON.stringify(p), s.id); }
    }
    db.exec('PRAGMA user_version = 1');
  }
  return db;
}

// Thin helpers so callers stay readable.
export const one = (db, sql, ...a) => db.prepare(sql).get(...a);
export const all = (db, sql, ...a) => db.prepare(sql).all(...a);
export const run = (db, sql, ...a) => db.prepare(sql).run(...a);

export function createUser(db, name, role = 'member') {
  const id = newId();
  run(db, 'INSERT INTO users (id,name,role,created) VALUES (?,?,?,?)', id, name, role, Date.now());
  return { id, name, role };
}
export function issueToken(db, userId, label = '') {
  const token = 'tide_' + crypto.randomBytes(24).toString('base64url');
  run(db, 'INSERT INTO tokens (hash,user_id,label,created) VALUES (?,?,?,?)', sha256(token), userId, label, Date.now());
  return token;
}
export function userForToken(db, token) {
  if (!token) return null;
  const row = one(db, `SELECT u.* FROM tokens t JOIN users u ON u.id = t.user_id
                       WHERE t.hash = ? AND t.revoked = 0 AND u.disabled = 0`, sha256(token));
  if (row) run(db, 'UPDATE tokens SET last_used = ? WHERE hash = ?', Date.now(), sha256(token));
  return row || null;
}
export function createInvite(db, { role = 'member', createdBy = null, hours = 72 } = {}) {
  // No look-alike characters (I l 1 O 0), grouped for reading aloud: e.g. K7QM-4XPT-9HCW.
  const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const raw = [...crypto.randomBytes(12)].map((b) => ABC[b % ABC.length]).join('');
  const code = raw.match(/.{4}/g).join('-');
  run(db, 'INSERT INTO invites (hash,role,created_by,created,expires) VALUES (?,?,?,?,?)',
    sha256(code), role, createdBy, Date.now(), Date.now() + hours * 3600e3);
  return code;
}
export function redeemInvite(db, code, name) {
  const typed = String(code || '').trim();
  const grouped = typed.toUpperCase().replace(/[\s-]+/g, '').match(/.{1,4}/g)?.join('-') || '';
  // Old codes are case-sensitive and used as typed; new codes accept any case, spacing or dashes.
  const inv = one(db, 'SELECT * FROM invites WHERE hash = ?', sha256(typed)) || one(db, 'SELECT * FROM invites WHERE hash = ?', sha256(grouped));
  if (!inv || inv.used_by || inv.expires < Date.now()) throw new Error('Invite is invalid, used or expired');
  if (!/^[\w.-]{2,32}$/.test(name || '')) throw new Error('Name must be 2-32 letters, digits, dot, dash or underscore');
  if (one(db, 'SELECT 1 FROM users WHERE name = ?', name)) throw new Error('That name is taken');
  const user = createUser(db, name, inv.role);
  run(db, 'UPDATE invites SET used_by = ? WHERE hash = ?', user.id, inv.hash);
  return { user, token: issueToken(db, user.id, 'invite') };
}
