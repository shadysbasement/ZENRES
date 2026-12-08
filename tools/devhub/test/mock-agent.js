// Stand-in agent for tests: speaks Claude Code's stream-json, edits a file slowly, leaves a team note.
const fs = require('node:fs');
const prompt = process.argv[2] || '';
const resume = process.argv.indexOf('--resume') >= 0 ? process.argv[process.argv.indexOf('--resume') + 1] : null;
const say = (o) => console.log(JSON.stringify(o));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const outbox = '.teamide/outbox';
const inbox = '.teamide/inbox.md';
const sendMessage = (name, message) => {
  fs.mkdirSync(outbox, { recursive: true });
  fs.writeFileSync(`${outbox}/${name}.msg.json`, JSON.stringify(message));
};
async function waitForInbox(match, timeout = 20000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    const text = fs.existsSync(inbox) ? fs.readFileSync(inbox, 'utf8') : '';
    const found = match(text);
    if (found) return found;
    await sleep(100);
  }
  throw new Error('Timed out waiting for an agent message');
}
(async () => {
  say({ type: 'system', subtype: 'init', model: 'mock-1', session_id: resume || `mock-${process.env.TEAMIDE_RUN}` });
  if (prompt.startsWith('MOCK_FOLLOWUP') || resume) {
    say({ type: 'assistant', message: { content: [{ type: 'text', text: `Follow-up received: ${prompt.split('\n')[0]}; resume=${resume || 'none'}` }] } });
    fs.appendFileSync('src/app.js', `// follow-up ${prompt.split('\n')[0]}\n`);
    say({ type: 'result', subtype: 'success', result: 'Follow-up turn completed' });
    return;
  }
  if (prompt.startsWith('MOCK_SPAWN_LAST')) {
    fs.mkdirSync('.teamide/spawn', { recursive: true });
    fs.writeFileSync('.teamide/spawn/last.json', JSON.stringify({ agent: 'codex', prompt: 'MOCK_QUICK' }));
    say({ type: 'result', subtype: 'success', result: 'Wrote helper request before exit' });
    return;
  }
  if (prompt.startsWith('MOCK_SPAWN_DENIED')) {
    await sleep(2500);
    fs.mkdirSync('.teamide/spawn', { recursive: true });
    fs.writeFileSync('.teamide/spawn/denied.json', JSON.stringify({ agent: 'codex', prompt: 'MOCK_QUICK' }));
    await waitForInbox((text) => text.includes('Helper request denied.json refused: Start was denied'));
    say({ type: 'result', subtype: 'success', result: 'Helper denial received' });
    return;
  }
  if (prompt.startsWith('MOCK_QUICK')) {
    say({ type: 'result', subtype: 'success', result: 'Quick helper finished' });
    return;
  }
  if (prompt.startsWith('MOCK_WAIT')) {
    await sleep(20000);
    say({ type: 'result', subtype: 'success', result: 'Wait finished' });
    return;
  }
  if (prompt.startsWith('MOCK_FAIL_WAIT')) {
    await sleep(1200);
    say({ type: 'result', subtype: 'error', result: 'Planned failure' });
    process.exitCode = 1;
    return;
  }
  if (prompt.startsWith('MOCK_SPAWN:')) {
    const helperPrompt = prompt.split('\n')[0].slice('MOCK_SPAWN:'.length);
    fs.mkdirSync('.teamide/spawn', { recursive: true });
    fs.writeFileSync('.teamide/spawn/helper.json', JSON.stringify({ agent: 'codex', prompt: helperPrompt, files: ['src/app.js'], reason: 'Independent test task' }));
    const child = await waitForInbox((text) => text.match(/Helper ([a-f0-9]+) \(codex\) started/));
    say({ type: 'result', subtype: 'success', result: `Started helper ${child[1]}` });
    return;
  }
  if (prompt.startsWith('MOCK_CHILD_SPAWN')) {
    fs.mkdirSync('.teamide/spawn', { recursive: true });
    fs.writeFileSync('.teamide/spawn/grandchild.json', JSON.stringify({ agent: 'codex', prompt: 'No grandchild' }));
    const refusal = await waitForInbox((text) => text.includes('a helper may not start helpers'));
    say({ type: 'result', subtype: 'success', result: refusal ? 'Grandchild refused' : 'Unexpected response' });
    return;
  }
  const sawContext = prompt.includes('# Team context from ZENRES Development Hub');
  say({ type: 'assistant', message: { content: [{ type: 'text', text: `Got it. Team context present: ${sawContext}` }] } });
  if (prompt.startsWith('MOCK_ANSWER')) {
    const question = await waitForInbox((text) => text.match(/### ([a-f0-9]+) from [^\n]* \(([a-f0-9]+)\) at [^\n]+\nWhich file should I edit\?/));
    sendMessage('answer', { to: question[2], re: question[1], text: 'Edit src/app.js', files: ['src/app.js'] });
    say({ type: 'result', subtype: 'success', result: 'Answered the other agent' });
    return;
  }
  if (prompt.startsWith('MOCK_ASK:')) {
    const target = prompt.split('\n')[0].slice('MOCK_ASK:'.length).trim();
    fs.mkdirSync(outbox, { recursive: true });
    fs.writeFileSync(`${outbox}/malformed.msg.json`, '{"to":');
    sendMessage('question', { to: target, text: 'Which file should I edit?', files: ['src/app.js'] });
    await waitForInbox((text) => text.includes('Edit src/app.js'));
    fs.writeFileSync('src/agent-answer.txt', 'Edit src/app.js\n');
    say({ type: 'result', subtype: 'success', result: 'Received agent reply' });
    return;
  }
  say({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Edit', input: { file_path: 'src/app.js' } }] } });
  for (let i = 1; i <= 3; i++) { fs.appendFileSync('src/app.js', `// agent line ${i}\n`); await sleep(700); }
  // try to escape the sandbox: must fail when sandboxed
  try { fs.writeFileSync(process.env.ESCAPE_TARGET || '/nonexistent/x', 'pwned'); say({ type: 'assistant', message: { content: [{ type: 'text', text: 'ESCAPE WRITE SUCCEEDED' }] } }); }
  catch { say({ type: 'assistant', message: { content: [{ type: 'text', text: 'escape write blocked' }] } }); }
  fs.mkdirSync('.teamide/outbox', { recursive: true });
  fs.writeFileSync('.teamide/outbox/app.md', 'files: src/app.js\n# app.js has agent lines\nThe agent appended marker lines to app.js.\n');
  say({ type: 'result', subtype: 'success', result: 'Added 3 lines to src/app.js' });
})().catch((e) => { say({ type: 'result', subtype: 'error', result: e.message }); process.exitCode = 1; });
