// How to launch each agent CLI headless, and how to read its streaming output.
// Each person signs in to these CLIs on their own laptop with their own plan; ZENRES Development Hub never sees those credentials.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const home = os.homedir();

const BUILTIN = {
  claude: {
    label: 'Claude Code', command: 'claude',
    // Under our filesystem sandbox, commands can only write inside the run's worktree.
    args: ({ prompt, policy, sandboxed, resume }) => ['-p', prompt, ...(resume ? ['--resume', resume] : []), '--output-format', 'stream-json', '--verbose',
      '--permission-mode', policy.allowCommands && sandboxed ? 'bypassPermissions' : 'acceptEdits',
      ...(policy.allowCommands ? [] : ['--disallowedTools', 'Bash'])],
    stateDirs: ['.claude', '.claude.json', '.config/claude'],
    ownSandbox: false,
  },
  codex: {
    label: 'Codex', command: 'codex',
    // Codex sandboxes itself (writes limited to the worktree); nesting it inside bubblewrap breaks that sandbox.
    args: ({ prompt, resume }) => resume
      ? ['exec', '--skip-git-repo-check', '-s', 'workspace-write', 'resume', '--json', resume, prompt]
      : ['exec', '--json', '--skip-git-repo-check', '-s', 'workspace-write', prompt],
    stateDirs: ['.codex'],
    ownSandbox: true,
  },
  agy: {
    label: 'Antigravity', command: 'agy',
    args: ({ prompt, policy, sandboxed, resume }) => ['-p', prompt, ...(resume ? ['--conversation', resume] : []), '--output-format', 'stream-json',
      '--mode', 'accept-edits', ...(policy.allowCommands && sandboxed ? ['--dangerously-skip-permissions'] : [])],
    stateDirs: ['.gemini', '.antigravity', '.config/antigravity', '.config/Antigravity'],
    ownSandbox: false,
  },
};

const which = (cmd) => { try { return execFileSync('bash', ['-lc', `command -v ${JSON.stringify(cmd)}`]).toString().trim(); } catch { return null; } };

// The real executable behind a command. Version-manager wrappers (mise, asdf shims) often write
// their own config on every launch, which fails inside the sandbox, so resolve them up front.
function realCommand(cmd) {
  if (cmd.includes('/')) return cmd;
  try {
    const p = execFileSync('mise', ['which', cmd], { stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 }).toString().trim();
    if (p && fs.existsSync(p)) return p;
  } catch {}
  return which(cmd) || cmd;
}

// Built-ins plus the user's own: {id,label,command,args:[...'{prompt}'...],ownSandbox?,stateDirs?}
function listAgents(custom = []) {
  const out = Object.entries(BUILTIN).map(([id, a]) => { const c = custom.find((x) => x.id === id && x.command); return { id, label: c?.label || a.label, command: c?.command || a.command, builtin: !c, installed: !!which(c?.command || a.command) }; });
  for (const c of custom) if (c?.id && c?.command && !BUILTIN[c.id]) out.push({ id: c.id, label: c.label || c.id, command: c.command, builtin: false, installed: !!which(c.command) });
  return out;
}
function resolveAgent(id, custom = []) {
  const override = custom.find((x) => x.id === id && x.command && BUILTIN[id]);
  if (override) return { id, label: override.label || BUILTIN[id].label, command: override.command, ownSandbox: !!override.ownSandbox,
    stateDirs: override.stateDirs || [], args: ({ prompt, resume }) => (override.args || ['{prompt}']).map((a) => String(a).replaceAll('{prompt}', prompt)).concat(resume ? ['--resume', resume] : []) };
  if (BUILTIN[id]) return { id, ...BUILTIN[id] };
  const c = custom.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown agent "${id}"`);
  return { id, label: c.label || id, command: c.command, ownSandbox: !!c.ownSandbox, stateDirs: c.stateDirs || [],
    args: ({ prompt, resume }) => (c.args || ['{prompt}']).map((a) => String(a).replaceAll('{prompt}', prompt)).concat(resume ? ['--resume', resume] : []) };
}

function sessionId(line) {
  try {
    const m = JSON.parse(line);
    if (m.type === 'system' && m.session_id) return m.session_id;
    if (m.type === 'thread.started') return m.thread_id || null;
    if (m.event === 'init') return m.conversation_id || null;
  } catch {}
  return null;
}

// bubblewrap: the whole system read-only, the run's worktree and the repo's .git writable,
// plus the agent's own state/auth directories so it can stay signed in.
function sandboxWrap(agent, { worktree, gitDir, command, args }) {
  const bind = [];
  for (const d of [...(agent.stateDirs || []), '.cache', '.local/state', '.npm']) {
    const p = path.join(home, d);
    if (fs.existsSync(p)) bind.push('--bind', p, p);
  }
  return {
    command: 'bwrap',
    args: ['--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', '--tmpfs', '/tmp',
      '--bind', worktree, worktree, '--bind', gitDir, gitDir, ...bind,
      '--die-with-parent', '--new-session', '--chdir', worktree, command, ...args],
  };
}
const hasBwrap = () => !!which('bwrap');

// Turn one line of an agent's stdout into readable feed lines. Handles Claude/Antigravity
// stream-json and Codex --json; anything else is shown as plain text.
// One parser per run: Antigravity streams its replies as text fragments, so we keep state.
function createParser() {
  const deltas = new Map(); // step_index -> accumulated reply text
  return (line) => {
    const s = line.trim(); if (!s) return [];
    let m; try { m = JSON.parse(s); } catch { return [{ kind: 'text', text: line }]; }
    if (!m || typeof m.event !== 'string') return parseLine(line);
    // Antigravity (agy --output-format stream-json)
    if (m.event === 'init') return [{ kind: 'meta', text: `Antigravity session ${m.conversation_id || ''}`.trim() }];
    if (m.event === 'result') {
      const r = m.result || {};
      return [{ kind: r.status === 'SUCCESS' ? 'result' : 'error', text: (r.response || r.error || r.status || 'finished').trim() }];
    }
    if (m.event === 'step_update') {
      const u = m.step_update || {};
      if (u.step_type === 'tool' && u.state === 'ACTIVE') {
        const p = u.tool_info?.parameters || {};
        return [{ kind: 'tool', text: `${u.tool_name} ${summarize({ path: p.Path || p.path, command: p.CommandLine || p.command, ...p })}` }];
      }
      if (u.step_type === 'agent_response') {
        if (u.text_delta) deltas.set(u.step_index, (deltas.get(u.step_index) || '') + u.text_delta);
        if (u.state === 'DONE') { const t = (deltas.get(u.step_index) || '').trim(); deltas.delete(u.step_index); return t ? [{ kind: 'text', text: t }] : []; }
        return [];
      }
      if (u.state === 'ERROR' || u.error) return [{ kind: 'error', text: u.error?.message || u.error || 'step failed' }];
      return [];
    }
    return [];
  };
}

function parseLine(line) {
  const s = line.trim(); if (!s) return [];
  let m; try { m = JSON.parse(s); } catch { return [{ kind: 'text', text: line }]; }
  const out = [];
  const tool = (name, input) => out.push({ kind: 'tool', text: `${name} ${summarize(input)}` });
  // Claude Code / Antigravity stream-json
  if (m.type === 'assistant' && m.message?.content) {
    for (const c of m.message.content) {
      if (c.type === 'text' && c.text) out.push({ kind: 'text', text: c.text });
      else if (c.type === 'tool_use') tool(c.name, c.input);
      else if (c.type === 'thinking' && c.thinking) out.push({ kind: 'thinking', text: c.thinking.slice(0, 600) });
    }
    return out;
  }
  if (m.type === 'user' && Array.isArray(m.message?.content)) {
    for (const c of m.message.content) if (c.type === 'tool_result' && c.is_error) out.push({ kind: 'error', text: flat(c.content).slice(0, 800) });
    return out;
  }
  if (m.type === 'result') return [{ kind: 'result', text: (m.is_error ? 'Error: ' : '') + (m.result || m.subtype || 'finished') }];
  if (m.type === 'system') return m.subtype === 'init' ? [{ kind: 'meta', text: `model ${m.model || '?'}` }] : [];
  // Codex exec --json
  if (m.type && m.type.startsWith('item.') && m.item) {
    const it = m.item; if (m.type !== 'item.completed') return [];
    if (it.type === 'agent_message' || it.type === 'assistant_message') return [{ kind: 'text', text: it.text || '' }];
    if (it.type === 'reasoning') return [{ kind: 'thinking', text: (it.text || '').slice(0, 600) }];
    if (it.type === 'command_execution') return [{ kind: 'tool', text: `$ ${it.command}${it.exit_code ? `  (exit ${it.exit_code})` : ''}` }];
    if (it.type === 'file_change') return [{ kind: 'tool', text: `edit ${(it.changes || []).map((c) => c.path).join(', ')}` }];
    if (it.type === 'error') return [{ kind: 'error', text: it.message || 'error' }];
    return [];
  }
  if (m.type === 'turn.completed') return [{ kind: 'result', text: 'turn completed' }];
  if (m.type === 'turn.failed' || m.type === 'error') return [{ kind: 'error', text: m.error?.message || m.message || 'failed' }];
  // Other structured events (rate limits, progress, ...) are bookkeeping, not something to show.
  if (typeof m.type === 'string') return [];
  return [{ kind: 'text', text: s.slice(0, 500) }];
}
const flat = (c) => Array.isArray(c) ? c.map((x) => x.text || '').join('\n') : String(c ?? '');
function summarize(input) {
  if (!input || typeof input !== 'object') return '';
  const v = input.file_path || input.path || input.command || input.pattern || input.url || input.description;
  return v ? String(v).slice(0, 200) : JSON.stringify(input).slice(0, 160);
}

module.exports = { listAgents, resolveAgent, sandboxWrap, hasBwrap, parseLine, createParser, realCommand, sessionId };
