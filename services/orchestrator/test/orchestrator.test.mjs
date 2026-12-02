import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { handleWhatsAppCommand } from '../src/commands.mjs';
import { loadConfig, resolveMentionedAgent, resolveOwnerAgent } from '../src/config.mjs';
import { parseUnifiedDiffPatches, verifyGiteaSignature, verifyVercelSignature } from '../src/gitea.mjs';
import { handleGiteaEvent, handleVercelEvent } from '../src/orchestrator.mjs';
import { scanFilesForIssues } from '../src/reviewer.mjs';
import { createWebhookServer } from '../src/server.mjs';
import { OrchestratorState } from '../src/state.mjs';
import { signWorkerPayload } from '../src/triage.mjs';
import { analyzeBugReport } from '../src/vision.mjs';

function createTempState() {
  const dir = mkdtempSync(join(tmpdir(), 'zenres-orch-'));
  return {
    dir,
    state: new OrchestratorState(join(dir, 'state.json')),
    cleanup: () => rmSync(dir, { recursive: true, force: true })
  };
}

test('webhook HMAC verification accepts valid Gitea and Vercel signatures and rejects tampered payloads', () => {
  const body = Buffer.from(JSON.stringify({ hello: 'world' }));
  const gtSecret = 'gitea-secret';
  const gtSig = createHmac('sha256', gtSecret).update(body).digest('hex');
  assert.equal(verifyGiteaSignature(body, gtSig, gtSecret), true);
  assert.equal(verifyGiteaSignature(body, '0000', gtSecret), false);
  assert.equal(verifyGiteaSignature(body, undefined, gtSecret), false);

  const vcSecret = 'vc-secret';
  const vcSig = createHmac('sha1', vcSecret).update(body).digest('hex');
  assert.equal(verifyVercelSignature(body, vcSig, vcSecret), true);
  assert.equal(verifyVercelSignature(body, 'deadbeef', vcSecret), false);
});

test('parseUnifiedDiffPatches splits Gitea .diff output per file', () => {
  const diff = [
    'diff --git a/apps/web-app/a.ts b/apps/web-app/a.ts',
    '--- a/apps/web-app/a.ts',
    '+++ b/apps/web-app/a.ts',
    '+debugger;',
    'diff --git a/apps/web-public/b.ts b/apps/web-public/b.ts',
    '+export const ok = 1;'
  ].join('\n');
  const map = parseUnifiedDiffPatches(diff);
  assert.match(map.get('apps/web-app/a.ts'), /\+debugger;/);
  assert.match(map.get('apps/web-public/b.ts'), /export const ok = 1/);
});

test('resolveOwnerAgent and resolveMentionedAgent attribute branches and native WhatsApp JIDs', () => {
  const config = loadConfig({
    SUFIYAN_WHATSAPP: '919800000002',
    ARPANA_WHATSAPP: '919800000003@s.whatsapp.net'
  });
  assert.equal(resolveOwnerAgent('agent/juned/fix-auth', config.agentMap), 'juned');
  assert.equal(resolveOwnerAgent('agent/sufiyan/cbam-xml', config.agentMap), 'sufiyan');
  assert.equal(resolveOwnerAgent('agent/arpana/twin-ui', config.agentMap), 'arpana');
  assert.equal(resolveOwnerAgent('feature/other', config.agentMap), 'external');

  assert.equal(resolveMentionedAgent({ text: 'check this @sufiyan', mentionedJids: [] }, config.agentMap), 'sufiyan');
  assert.equal(
    resolveMentionedAgent({ text: '@919800000003 fix layout', mentionedJids: ['919800000003@s.whatsapp.net'] }, config.agentMap),
    'arpana'
  );
  assert.equal(
    resolveMentionedAgent({ text: '@919800000002 api 500', mentionedJids: ['919800000002@s.whatsapp.net'] }, config.agentMap),
    'sufiyan'
  );
});

test('scanFilesForIssues detects debugger, merge conflicts, and leaked tokens', () => {
  const issues = scanFilesForIssues([
    {
      filename: 'apps/web-app/src/routes/+page.svelte',
      patch: '+<<<<<<< HEAD\n+debugger;\n+const t = "ghp_1234567890abcdefghij123456";'
    }
  ]);
  assert.equal(issues.length, 3);
});

test('analyzeBugReport uses Gemini vision for screenshot/video media when GEMINI_API_KEY is configured', async () => {
  const config = loadConfig({ GEMINI_API_KEY: 'test-gem-key' });
  let capturedBody = null;
  const fakeFetch = async (_url, init) => {
    capturedBody = JSON.parse(init.body);
    return {
      ok: true,
      async json() {
        return {
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      isBugOrTask: true,
                      title: 'Mobile header overlaps CTA button',
                      severity: 'high',
                      area: 'web-public',
                      summary: 'Hero CTA overlaps sticky nav at 375px width.',
                      suspectedCause: 'Missing top padding on mobile hero container.',
                      suggestedFix: 'Add pt-20 below md breakpoint.',
                      recommendedAgent: 'juned'
                    })
                  }
                ]
              }
            }
          ]
        };
      }
    };
  };

  const result = await analyzeBugReport({
    text: 'Look at this video bug on mobile',
    media: { buffer: Buffer.from('fake-mp4-bytes'), mimeType: 'video/mp4' },
    config,
    fetchImpl: fakeFetch
  });

  assert.equal(result.isBugOrTask, true);
  assert.equal(result.area, 'web-public');
  assert.equal(result.recommendedAgent, 'juned');
  assert.equal(capturedBody.contents[0].parts[1].inlineData.mimeType, 'video/mp4');
});

test('WhatsApp media bug report auto-triages, saves media, creates Gitea issue, and dispatches to worker', async () => {
  const { dir, state, cleanup } = createTempState();
  try {
    const mediaDir = join(dir, 'media');
    const config = loadConfig({
      WHATSAPP_GROUP_JID: '120363000@g.us',
      MEDIA_DIR: mediaDir,
      AGENT_WORKER_SECRET: 'worker-secret',
      SUFIYAN_WORKER_URL: 'http://worker.local/dispatch',
      SUFIYAN_WHATSAPP: '919800000002'
    });

    const sent = [];
    const sendMessage = async (jid, text) => sent.push({ jid, text });
    const createdIssues = [];
    const workerCalls = [];

    const giteaMock = {
      async createIssue(issue) {
        createdIssues.push(issue);
        return { number: 77, html_url: 'http://localhost:3000/team/ZENRES/issues/77' };
      }
    };

    const fakeFetch = async (url, init) => {
      workerCalls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
      return { ok: true, status: 202 };
    };

    const ignored = await handleWhatsAppCommand({
      text: 'good morning team',
      groupJid: '120363000@g.us',
      senderId: '919800000001@s.whatsapp.net',
      senderName: 'Juned',
      config,
      state,
      gitea: giteaMock,
      sendMessage,
      fetchImpl: fakeFetch
    });
    assert.equal(ignored, false);
    assert.equal(createdIssues.length, 0);

    const handled = await handleWhatsAppCommand({
      text: 'auth login API returning 500 error @919800000002',
      media: { buffer: Buffer.from('png-bytes'), mimeType: 'image/png' },
      mentionedJids: ['919800000002@s.whatsapp.net'],
      groupJid: '120363000@g.us',
      senderId: '919800000001@s.whatsapp.net',
      senderName: 'Juned',
      config,
      state,
      gitea: giteaMock,
      sendMessage,
      fetchImpl: fakeFetch
    });

    assert.equal(handled, true);
    assert.equal(createdIssues.length, 1);
    assert.ok(createdIssues[0].labels.includes('agent:sufiyan'));
    assert.equal(workerCalls.length, 1);
    assert.equal(workerCalls[0].url, 'http://worker.local/dispatch');
    assert.equal(workerCalls[0].body.issueNumber, 77);
    assert.equal(workerCalls[0].body.branchName, 'agent/sufiyan/fix-issue-77');
    assert.equal(existsSync(workerCalls[0].body.mediaPath), true);
    assert.match(sent.at(-1).text, /Bug Triaged — Gitea Issue #77/);
    assert.match(sent.at(-1).text, /Sufiyan's agent/);
  } finally {
    cleanup();
  }
});

test('end-to-end Gitea PR bug catch -> fix -> caught & solved report -> quorum approval -> merge', async () => {
  const { state, cleanup } = createTempState();
  try {
    const config = loadConfig({ APPROVAL_QUORUM: '2', WHATSAPP_GROUP_JID: '120363000@g.us' });
    const sent = [];
    const sendMessage = async (jid, text) => sent.push({ jid, text });

    let phase = 'buggy';
    const comments = [];
    const mergedCalls = [];
    const createdIssues = [];

    const giteaMock = {
      async getPullRequest(num) {
        return {
          number: num,
          state: 'open',
          title: 'Fix CBAM export table',
          html_url: 'http://localhost:3000/team/ZENRES/pulls/42',
          user: { login: 'sufiyan' },
          head: {
            ref: 'agent/sufiyan/cbam-fix',
            sha: phase === 'buggy' ? '1111111aaaaaaa' : '2222222bbbbbbb'
          }
        };
      },
      async listPullRequestFiles() {
        return [
          {
            filename: 'apps/web-app/src/lib/cbam.ts',
            additions: 5,
            deletions: 1,
            patch: phase === 'buggy' ? '+debugger;\n+export const ok = true;' : '+export const ok = true;'
          }
        ];
      },
      async getChecksForRef() {
        if (phase === 'buggy') {
          return {
            checkRuns: [],
            statuses: [{ context: 'ci/web', state: 'failure', description: 'vitest failed' }]
          };
        }
        return {
          checkRuns: [],
          statuses: [{ context: 'ci/web', state: 'success', description: 'all tests passed' }]
        };
      },
      async postComment(num, body) {
        comments.push({ num, body });
      },
      async mergePullRequest(num, sha, method) {
        mergedCalls.push({ num, sha, method });
      },
      async createIssue(issue) {
        createdIssues.push(issue);
        return { number: 99, html_url: 'http://localhost:3000/team/ZENRES/issues/99' };
      }
    };

    await handleGiteaEvent({
      event: 'pull_request',
      payload: { pull_request: { number: 42 } },
      config,
      state,
      gitea: giteaMock,
      sendMessage
    });

    assert.equal(state.getPr(42).status, 'bugs_found');
    assert.match(sent.at(-1).text, /Issues Caught on PR #42/);
    assert.match(sent.at(-1).text, /Sufiyan's agent/);
    assert.equal(comments.length, 1);

    await handleWhatsAppCommand({
      text: 'APPROVE #42',
      groupJid: '120363000@g.us',
      senderId: '9199990001@s.whatsapp.net',
      senderName: 'Juned',
      config,
      state,
      gitea: giteaMock,
      sendMessage
    });
    assert.match(sent.at(-1).text, /Cannot approve PR #42/);
    assert.equal(mergedCalls.length, 0);

    phase = 'fixed';
    await handleGiteaEvent({
      event: 'pull_request',
      payload: { pull_request: { number: 42 } },
      config,
      state,
      gitea: giteaMock,
      sendMessage
    });
    await handleVercelEvent({
      payload: {
        type: 'deployment.succeeded',
        payload: {
          deployment: {
            url: 'zenres-git-agent-sufiyan-cbam-fix.vercel.app',
            meta: { githubCommitSha: '2222222bbbbbbb', githubCommitRef: 'agent/sufiyan/cbam-fix' }
          }
        }
      },
      config,
      state,
      gitea: giteaMock,
      sendMessage
    });

    const prAfterFix = state.getPr(42);
    assert.equal(prAfterFix.status, 'awaiting_approval');
    assert.equal(prAfterFix.resolvedIssues.length, 2);
    assert.match(sent.at(-1).text, /Ready for Deployment Approval/);
    assert.match(sent.at(-1).text, /Solved: Leftover debugger statement/);
    assert.match(sent.at(-1).text, /https:\/\/zenres-git-agent-sufiyan-cbam-fix\.vercel\.app/);

    await handleWhatsAppCommand({
      text: 'APPROVE #42',
      groupJid: '120363000@g.us',
      senderId: '9199990001@s.whatsapp.net',
      senderName: 'Juned',
      config,
      state,
      gitea: giteaMock,
      sendMessage
    });
    assert.equal(mergedCalls.length, 0);
    assert.match(sent.at(-1).text, /1\/2/);

    await handleWhatsAppCommand({
      text: 'APPROVE #42',
      groupJid: '120363000@g.us',
      senderId: '9199990002@s.whatsapp.net',
      senderName: 'Arpana',
      config,
      state,
      gitea: giteaMock,
      sendMessage
    });
    assert.equal(mergedCalls.length, 1);
    assert.deepEqual(mergedCalls[0], { num: 42, sha: '2222222bbbbbbb', method: 'squash' });
    assert.equal(state.getPr(42).status, 'merged');
    assert.match(sent.at(-1).text, /Approved & Merged on Local Gitea/);

    await handleWhatsAppCommand({
      text: 'TASK @arpana Update 3D twin tooltip spacing',
      groupJid: '120363000@g.us',
      senderId: '9199990001@s.whatsapp.net',
      senderName: 'Juned',
      config,
      state,
      gitea: giteaMock,
      sendMessage
    });
    assert.equal(createdIssues.length, 1);
    assert.deepEqual(createdIssues[0].labels, ['agent:arpana', 'area:web-app', 'severity:medium']);
  } finally {
    cleanup();
  }
});

test('HTTP webhook server enforces Gitea/worker signatures, serves /healthz, and forwards worker progress', async () => {
  const { state, cleanup } = createTempState();
  const config = loadConfig({
    WHATSAPP_GROUP_JID: '120363000@g.us',
    GITEA_WEBHOOK_SECRET: 'test-gt-secret',
    VERCEL_WEBHOOK_SECRET: 'test-vc-secret',
    AGENT_WORKER_SECRET: 'test-worker-secret'
  });
  const forwarded = [];
  const server = createWebhookServer({
    config,
    state,
    gitea: {},
    sendMessage: async (jid, msg) => forwarded.push({ jid, msg })
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = server.address();
    const health = await fetch(`http://127.0.0.1:${port}/healthz`);
    assert.equal(health.status, 200);
    const healthJson = await health.json();
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.forge, 'gitea');

    const badSig = await fetch(`http://127.0.0.1:${port}/webhooks/gitea`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-gitea-signature': 'bad' },
      body: JSON.stringify({ zen: 'test' })
    });
    assert.equal(badSig.status, 401);

    const payload = JSON.stringify({ zen: 'keep it simple' });
    const sig = createHmac('sha256', 'test-gt-secret').update(payload).digest('hex');
    const ok = await fetch(`http://127.0.0.1:${port}/webhooks/gitea`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-gitea-event': 'ping',
        'x-gitea-signature': sig
      },
      body: payload
    });
    assert.equal(ok.status, 202);

    const workerBody = JSON.stringify({ message: '🛠️ Fix in progress on Issue #77' });
    const workerSig = signWorkerPayload(workerBody, 'test-worker-secret');
    const workerRes = await fetch(`http://127.0.0.1:${port}/webhooks/worker-progress`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-orchestrator-signature': workerSig
      },
      body: workerBody
    });
    assert.equal(workerRes.status, 202);
    assert.equal(forwarded.length, 1);
    assert.equal(forwarded[0].jid, '120363000@g.us');
  } finally {
    server.close();
    cleanup();
  }
});
