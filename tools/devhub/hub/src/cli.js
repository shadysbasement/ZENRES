#!/usr/bin/env node
// teamide-hub: run and administer the hub.
import fs from 'node:fs';
import path from 'node:path';
import { createHub } from './server.js';
import { openDb, one, all, run, createUser, issueToken, createInvite } from './db.js';

const [cmd, ...rest] = process.argv.slice(2);
const flag = (n, d) => { const i = rest.indexOf('--' + n); return i >= 0 ? rest[i + 1] : d; };
const dbFile = flag('db', process.env.TEAMIDE_DB || 'teamide.db');
const die = (msg) => { console.error(msg); process.exit(1); };

switch (cmd) {
  case 'serve': {
    const port = +flag('port', process.env.PORT || 7420);
    const host = flag('host', process.env.HOST || '127.0.0.1');
    const { server, shutdown } = createHub({ dbFile });
    server.listen(port, host, () => console.log(`ZENRES Development Hub hub listening on ${host}:${port} (db: ${path.resolve(dbFile)})`));
    const stop = () => { shutdown(() => process.exit(0)); setTimeout(() => process.exit(0), 5000).unref(); };
    process.on('SIGTERM', stop); process.on('SIGINT', stop);
    break;
  }
  case 'init': { // first admin
    const name = rest[0] || die('usage: teamide-hub init <admin-name>');
    const db = openDb(dbFile);
    if (one(db, 'SELECT 1 FROM users LIMIT 1')) die('Hub already has users. Use "invite" instead.');
    const u = createUser(db, name, 'admin');
    console.log(`Admin "${name}" created.\nToken (paste into the app, shown once):\n\n  ${issueToken(db, u.id, 'init')}\n`);
    break;
  }
  case 'invite': {
    const db = openDb(dbFile);
    const code = createInvite(db, { role: flag('role', 'member'), hours: +flag('hours', 72) });
    console.log(`Invite code (single use, ${flag('hours', 72)}h):\n\n  ${code}\n`);
    break;
  }
  case 'users': {
    const db = openDb(dbFile);
    for (const u of all(db, 'SELECT name, role, disabled, created FROM users ORDER BY created'))
      console.log(`${u.name.padEnd(24)} ${u.role.padEnd(7)} ${u.disabled ? 'disabled' : 'active'}  ${new Date(u.created).toISOString().slice(0, 10)}`);
    break;
  }
  case 'disable': case 'enable': {
    const db = openDb(dbFile);
    const u = one(db, 'SELECT id FROM users WHERE name = ?', rest[0] || '') || die('No such user');
    run(db, 'UPDATE users SET disabled = ? WHERE id = ?', cmd === 'disable' ? 1 : 0, u.id);
    if (cmd === 'disable') run(db, 'UPDATE tokens SET revoked = 1 WHERE user_id = ?', u.id);
    console.log(`${rest[0]} ${cmd}d`);
    break;
  }
  case 'token': { // new token for an existing user (lost laptop, new machine)
    const db = openDb(dbFile);
    const u = one(db, 'SELECT id FROM users WHERE name = ?', rest[0] || '') || die('No such user');
    if (rest.includes('--revoke-old')) run(db, 'UPDATE tokens SET revoked = 1 WHERE user_id = ?', u.id);
    console.log(issueToken(db, u.id, 'cli'));
    break;
  }
  case 'backup': {
    const out = rest[0] || die('usage: teamide-hub backup <file>');
    const db = openDb(dbFile);
    fs.rmSync(out, { force: true });
    db.exec(`VACUUM INTO '${path.resolve(out).replaceAll("'", "''")}'`);
    console.log(`Backed up to ${out}`);
    break;
  }
  default:
    console.log(`usage: teamide-hub <command> [--db teamide.db]
  init <admin-name>                 create the first admin and print their token
  serve [--port 7420] [--host 127.0.0.1]
  invite [--role member|admin] [--hours 72]
  users | disable <name> | enable <name>
  token <name> [--revoke-old]       issue a new token for a user
  backup <file>                     consistent snapshot of the database`);
}
