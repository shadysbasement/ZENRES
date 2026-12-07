// Stand-in agent for tests: speaks Claude Code's stream-json, edits a file slowly, leaves a team note.
const fs = require('node:fs');
const prompt = process.argv[2] || '';
const say = (o) => console.log(JSON.stringify(o));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  say({ type: 'system', subtype: 'init', model: 'mock-1' });
  const sawContext = prompt.includes('# Team context from ZENRES Development Hub');
  say({ type: 'assistant', message: { content: [{ type: 'text', text: `Got it. Team context present: ${sawContext}` }] } });
  say({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Edit', input: { file_path: 'src/app.js' } }] } });
  for (let i = 1; i <= 3; i++) { fs.appendFileSync('src/app.js', `// agent line ${i}\n`); await sleep(700); }
  // try to escape the sandbox: must fail when sandboxed
  try { fs.writeFileSync(process.env.ESCAPE_TARGET || '/nonexistent/x', 'pwned'); say({ type: 'assistant', message: { content: [{ type: 'text', text: 'ESCAPE WRITE SUCCEEDED' }] } }); }
  catch { say({ type: 'assistant', message: { content: [{ type: 'text', text: 'escape write blocked' }] } }); }
  fs.mkdirSync('.teamide/outbox', { recursive: true });
  fs.writeFileSync('.teamide/outbox/app.md', 'files: src/app.js\n# app.js has agent lines\nThe agent appended marker lines to app.js.\n');
  say({ type: 'result', subtype: 'success', result: 'Added 3 lines to src/app.js' });
})();
