// Runs the REAL agent CLIs (uses your own Claude / Codex / Antigravity plans) through the ZENRES Development Hub engine:
// local hub, throwaway repo, sandbox on, tiny prompt. Usage: node test/real-agents.mjs [workdir] [agents...]
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const E = path.resolve(process.argv[2] || '/tmp/tide-real');
const AGENTS = process.argv.slice(3).length ? process.argv.slice(3) : ['claude', 'codex', 'agy'];
fs.rmSync(E, { recursive: true, force: true }); fs.mkdirSync(E, { recursive: true });
process.env.TEAMIDE_HOME = path.join(E, 'home');
process.env.TEAMIDE_DATA = path.join(E, 'data');
const require = createRequire(path.join(ROOT, 'app', 'package.json'));
const { HubClient } = require('./src/main/hub.js');
const { Workspace } = require('./src/main/workspace.js');
const { Engine } = require('./src/main/engine.js');
const config = require('./src/main/config.js');

const sh = (cmd, args, cwd) => execFileSync(cmd, args, { cwd }).toString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const hubCli = path.join(ROOT, 'hub', 'src', 'cli.js');
const db = path.join(E, 'hub.db');
const token = sh('node', [hubCli, 'init', 'ana', '--db', db]).match(/tide_\S+/)[0];
const hubProc = spawn('node', [hubCli, 'serve', '--port', '7431', '--db', db], { stdio: 'ignore' });
await sleep(800);

const repo = path.join(E, 'zenres');
fs.mkdirSync(repo);
sh('git', ['init', '-q', '-b', 'main'], repo);
sh('git', ['config', 'user.name', 'ana'], repo); sh('git', ['config', 'user.email', 'ana@example.com'], repo);
fs.writeFileSync(path.join(repo, 'README.md'), '# test repo\n');
sh('git', ['add', '-A'], repo); sh('git', ['commit', '-q', '-m', 'init'], repo);

const hub = new HubClient();
const ws = new Workspace(repo);
const engine = new Engine({ hub, getWorkspace: () => ws, getConfig: () => config.load() });
hub.connect({ hubUrl: 'http://127.0.0.1:7431', token, project: 'zenres' });
while (!hub.state) await sleep(100);
const sid = hub.state.sessions[0].id;

const results = [];
for (const agent of AGENTS) {
  const file = `hello-${agent}.txt`;
  const prompt = `Create a file named ${file} in the current directory containing exactly the word hi. Do nothing else and do not run any other commands.`;
  console.log(`\n=== ${agent} ===`);
  const t0 = Date.now();
  const id = await engine.start({ sid, agentId: agent, prompt });
  let r;
  while (true) {
    r = engine.runs.get(id);
    if (['done', 'failed', 'stopped'].includes(r.status)) break;
    if (Date.now() - t0 > 240000) { engine.stop(id, 'timeout'); await sleep(6000); r = engine.runs.get(id); break; }
    await sleep(500);
  }
  for (const l of r.log) console.log(`  [${l.kind}] ${l.text.slice(0, 300).replace(/\n/g, ' ⏎ ')}`);
  const ok = r.status === 'done' && (r.changed || []).includes(file);
  console.log(`  -> status ${r.status}, exit ${r.exitCode}, changed: ${(r.changed || []).join(', ') || 'nothing'}, ${Math.round((Date.now() - t0) / 1000)}s`);
  results.push({ agent, ok, status: r.status, changed: r.changed });
}
console.log('\nSUMMARY'); for (const r of results) console.log(`${r.ok ? '✔' : '✖'} ${r.agent}: ${r.status}`);
hub.disconnect(); hubProc.kill();
process.exit(0);
