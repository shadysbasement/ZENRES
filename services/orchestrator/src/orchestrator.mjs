import { resolveOwnerAgent } from './config.mjs';
import { formatApprovalRequest, formatBugAlert } from './formatter.mjs';
import {
  evaluateChecks,
  generateAiReviewSummary,
  reconcileIssues,
  scanFilesForIssues,
  summarizeChangedFiles
} from './reviewer.mjs';

/**
 * Evaluate a Gitea PR (diff static scan + commit statuses + Vercel preview) and notify the WhatsApp group.
 */
export async function evaluateAndNotifyPr({ prNumber, config, state, gitea, sendMessage }) {
  const groupJid = state.getGroupJid(config.whatsapp.groupJid);
  const prData = await gitea.getPullRequest(prNumber);

  if (prData.state === 'closed') {
    state.upsertPr({
      prNumber,
      title: prData.title,
      url: prData.html_url,
      headBranch: prData.head?.ref ?? '',
      headSha: prData.head?.sha ?? '',
      status: prData.merged ? 'merged' : 'closed'
    });
    return;
  }

  const headBranch = prData.head?.ref ?? '';
  const headSha = prData.head?.sha ?? '';
  const ownerAgent = resolveOwnerAgent(headBranch, config.agentMap);
  const agentDisplayName = config.agentMap[ownerAgent]?.displayName ?? prData.user?.login ?? 'Contributor';

  const [files, checks] = await Promise.all([
    gitea.listPullRequestFiles(prNumber),
    gitea.getChecksForRef(headSha)
  ]);

  const staticIssues = scanFilesForIssues(files);
  const checkSummary = evaluateChecks(checks);
  const existing = state.getPr(prNumber);

  const sameSha = existing?.headSha === headSha;
  const vercelState =
    checkSummary.vercelState !== 'pending'
      ? checkSummary.vercelState
      : sameSha
        ? existing.vercelState
        : 'pending';
  const vercelPreviewUrl =
    checkSummary.vercelPreviewUrl || (sameSha ? existing.vercelPreviewUrl : '');
  const vercelError =
    checkSummary.vercelError || (sameSha ? existing.vercelError : '');

  const currentIssues = [
    ...staticIssues,
    ...checkSummary.ciFailures,
    ...(vercelError ? [`Vercel preview failed: ${vercelError}`] : [])
  ];

  const reconciled = reconcileIssues({
    previousCaught: existing?.caughtIssues ?? [],
    previousResolved: existing?.resolvedIssues ?? [],
    currentIssues
  });

  const diffSummary = summarizeChangedFiles(files);
  const stillPending = checkSummary.ciStatus === 'pending' && currentIssues.length === 0;
  const status =
    currentIssues.length > 0 ? 'bugs_found' : stillPending ? 'checking' : 'awaiting_approval';

  const aiSummary =
    status === 'awaiting_approval' && (!sameSha || !existing?.aiSummary)
      ? await generateAiReviewSummary({
          llm: config.llm,
          title: prData.title,
          filesSummary: diffSummary,
          caughtIssues: reconciled.resolvedIssues
        })
      : existing?.aiSummary ?? '';

  const updated = state.upsertPr({
    prNumber,
    title: prData.title,
    url: prData.html_url,
    headBranch,
    headSha,
    ownerAgent,
    filesChanged: files.map((f) => f.filename),
    diffSummary,
    aiSummary,
    ciStatus: checkSummary.ciStatus,
    ciFailures: checkSummary.ciFailures,
    vercelState,
    vercelPreviewUrl,
    vercelError,
    caughtIssues: reconciled.caughtIssues,
    resolvedIssues: reconciled.resolvedIssues,
    status
  });

  if (!groupJid) return updated;

  const notifyKey = `${headSha}:${status}:${vercelPreviewUrl}`;
  if (updated.lastNotifiedKey === notifyKey) return updated;

  if (status === 'bugs_found') {
    await sendMessage(groupJid, formatBugAlert(updated, currentIssues, agentDisplayName));
    await gitea.postComment(
      prNumber,
      `WhatsApp Orchestrator caught issue(s) on \`${headSha.slice(0, 7)}\`:\n\n${currentIssues.map((i) => `- ${i}`).join('\n')}\n\nAssigned to **${agentDisplayName}**.`
    );
    state.upsertPr({ prNumber, lastNotifiedKey: notifyKey });
  } else if (status === 'awaiting_approval') {
    await sendMessage(
      groupJid,
      formatApprovalRequest(updated, agentDisplayName, config.whatsapp.approvalQuorum)
    );
    state.upsertPr({ prNumber, lastNotifiedKey: notifyKey });
  }

  return state.getPr(prNumber);
}

/**
 * Handle incoming Gitea webhook events (pull_request, status).
 */
export async function handleGiteaEvent({ event, payload, config, state, gitea, sendMessage }) {
  if (event === 'pull_request' && (payload.pull_request || payload.number)) {
    const prNumber = payload.pull_request?.number ?? payload.number;
    return evaluateAndNotifyPr({
      prNumber,
      config,
      state,
      gitea,
      sendMessage
    });
  }

  if (event === 'status' && payload.sha) {
    const tracked = state.findPrBySha(payload.sha);
    if (tracked) {
      await evaluateAndNotifyPr({ prNumber: tracked.prNumber, config, state, gitea, sendMessage });
    }
  }
}

/**
 * Handle incoming Vercel deployment webhook events.
 */
export async function handleVercelEvent({ payload, config, state, gitea, sendMessage }) {
  const deployment = payload?.payload?.deployment ?? payload?.deployment ?? {};
  const meta = deployment.meta ?? {};
  const sha = meta.githubCommitSha ?? meta.commitSha ?? '';
  const branch = meta.githubCommitRef ?? meta.commitRef ?? '';
  const url = deployment.url ? `https://${deployment.url.replace(/^https?:\/\//, '')}` : '';
  const eventType = payload?.type ?? '';

  const tracked = (sha && state.findPrBySha(sha)) || (branch && state.findPrByBranch(branch));
  if (!tracked) return null;

  let vercelState = tracked.vercelState;
  let vercelError = '';
  if (eventType === 'deployment.succeeded' || eventType === 'deployment.ready') {
    vercelState = 'ready';
  } else if (eventType === 'deployment.error' || eventType === 'deployment.failed') {
    vercelState = 'error';
    vercelError = payload?.payload?.error?.message || deployment.errorMessage || 'Vercel build failed';
  } else if (eventType === 'deployment.created') {
    vercelState = 'building';
  }

  state.upsertPr({
    prNumber: tracked.prNumber,
    vercelState,
    vercelPreviewUrl: url || tracked.vercelPreviewUrl,
    vercelError
  });

  if (vercelState === 'ready' || vercelState === 'error') {
    return evaluateAndNotifyPr({
      prNumber: tracked.prNumber,
      config,
      state,
      gitea,
      sendMessage
    });
  }
  return state.getPr(tracked.prNumber);
}
