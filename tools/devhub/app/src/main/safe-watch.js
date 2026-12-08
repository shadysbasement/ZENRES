// A recursive file watcher that cannot crash the app.
//
// Node's own fs.watch(dir, { recursive: true }) on Linux walks every folder (node_modules included)
// and throws an uncaught "Cannot read properties of null (reading 'isDirectory')" when a file is
// created and deleted quickly, which git, builds and agents do all the time. This one watches each
// folder separately, skips heavy folders, and swallows every watcher error.
const fs = require('node:fs');
const path = require('node:path');

const SKIP = new Set(['.git', 'node_modules', '.next', 'dist', 'build', '.venv', '__pycache__', '.cache', '.turbo', '.svelte-kit', 'release', 'coverage', '.vercel']);
const MAX_DIRS = 8000; // stays well under the default inotify limit even with several agents running

function watchTree(root, onChange, { skip = SKIP } = {}) {
  const watchers = new Map(); // abs dir -> FSWatcher
  let closed = false;

  const add = (dir) => {
    if (closed || watchers.has(dir) || watchers.size >= MAX_DIRS) return;
    let w;
    try {
      w = fs.watch(dir, (_event, name) => {
        if (!name) return;
        const abs = path.join(dir, name.toString());
        const rel = path.relative(root, abs).split(path.sep).join('/');
        if (rel.split('/').some((p) => skip.has(p))) return;
        // A new folder: start watching it (and anything already inside it).
        fs.stat(abs, (err, st) => { if (!err && st.isDirectory()) walk(abs); else if (err) drop(abs); });
        onChange(rel);
      });
    } catch { return; } // folder vanished or cannot be watched: ignore
    w.on('error', () => drop(dir));
    watchers.set(dir, w);
  };
  const drop = (dir) => {
    for (const [d, w] of watchers) if (d === dir || d.startsWith(dir + path.sep)) { try { w.close(); } catch {} watchers.delete(d); }
  };
  const walk = (dir) => {
    if (closed) return;
    add(dir);
    let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) if (e.isDirectory() && !skip.has(e.name) && !e.isSymbolicLink()) walk(path.join(dir, e.name));
  };

  walk(root);
  return { close() { closed = true; for (const w of watchers.values()) try { w.close(); } catch {} watchers.clear(); }, get size() { return watchers.size; } };
}

module.exports = { watchTree, SKIP };
