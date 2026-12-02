import { createHmac, randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveMentionedAgent } from './config.mjs';
import { analyzeBugReport } from './vision.mjs';

function extensionFromMime(mimeType = '') {
  if (mimeType.includes('png')) return '.png';
  if (mimeType.includes('webp')) return '.webp';
  if (mimeType.includes('mp4')) return '.mp4';
  if (mimeType.includes('quicktime')) return '.mov';
  if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return '.jpg';
  return '.bin';
}

export function persistMedia(media, mediaDir) {
  if (!media?.buffer?.length) return null;
  mkdirSync(mediaDir, { recursive: true });
  const filename = `bug-${Date.now()}-${randomUUID().slice(0, 8)}${extensionFromMime(media.mimeType)}`;
  const fullPath = join(mediaDir, filename);
  writeFileSync(fullPath, media.buffer);
  return { filename, fullPath, mimeType: media.mimeType };
}

export function signWorkerPayload(rawBody, secret) {
  if (!secret) return '';
  return createHmac('sha256', secret).update(rawBody).digest('hex');
}

async function dispatchToWorker({ ownerMeta, payload, secret, fetchImpl }) {
  if (!ownerMeta?.workerUrl) return { dispatched: false, reason: 'no_worker_url' };
  const raw = JSON.stringify(payload);
  const headers = { 'Content-Type': 'application/json' };
  const sig = signWorkerPayload(raw, secret);
  if (sig) headers['x-orchestrator-signature'] = sig;

  const res = await fetchImpl(ownerMeta.workerUrl, {
    method: 'POST',
    headers,
    body: raw
  });
  if (!res.ok) {
    throw new Error(`Worker webhook failed (${res.status})`);
  }
  return { dispatched: true };
}

/**
 * Triage an incoming bug/task message (with optional screenshot/video & native @mentions),
 * create a local Gitea issue, and dispatch it to the owning agent's worker.
 */
export async function triageAndDispatchBug({
  text = '',
  media = null,
  mentionedJids = [],
  senderId,
  senderName,
  groupJid,
  forceCreate = false,
  config,
  gitea,
  sendMessage,
  fetchImpl = fetch,
  logger = console
}) {
  const explicitAgent = resolveMentionedAgent({ text, mentionedJids }, config.agentMap);
  const analysis = await analyzeBugReport({
    text,
    media,
    explicitAgent,
    config,
    fetchImpl,
    logger
  });

  if (!forceCreate && !analysis.isBugOrTask && !explicitAgent) {
    return false;
  }

  const savedMedia = persistMedia(media, config.autoTriage.mediaDir);
  const owner = analysis.recommendedAgent;
  const meta = config.agentMap[owner];

  const issueBody = [
    `Reported in WhatsApp group by **${senderName || senderId}**`,
    '',
    `**Severity:** ${analysis.severity} | **Area:** ${analysis.area}`,
    `**Summary:** ${analysis.summary}`,
    `**Suspected cause:** ${analysis.suspectedCause}`,
    `**Suggested fix:** ${analysis.suggestedFix}`,
    savedMedia ? `**Attached media:** \`${savedMedia.filename}\` (${savedMedia.mimeType})` : '',
    '',
    `Expected branch: \`${meta.branchPrefix}fix-issue\``
  ]
    .filter(Boolean)
    .join('\n');

  const issue = await gitea.createIssue({
    title: `[${meta.displayName}] ${analysis.title}`,
    body: issueBody,
    labels: [meta.label, `area:${analysis.area}`, `severity:${analysis.severity}`]
  });

  const workerPayload = {
    issueNumber: issue.number,
    issueUrl: issue.html_url ?? '',
    ownerAgent: owner,
    branchName: `${meta.branchPrefix}fix-issue-${issue.number}`,
    analysis,
    rawText: text,
    mediaPath: savedMedia?.fullPath ?? '',
    mediaMimeType: savedMedia?.mimeType ?? ''
  };

  let workerStatus = 'Issue created in local Gitea (awaiting agent pickup)';
  try {
    const res = await dispatchToWorker({
      ownerMeta: meta,
      payload: workerPayload,
      secret: config.autoTriage.workerSecret,
      fetchImpl
    });
    if (res.dispatched) {
      workerStatus = `Dispatched directly to *${meta.displayName}* worker`;
    }
  } catch (err) {
    logger.warn?.(`Worker dispatch warning: ${err.message}`);
    workerStatus = `Issue created in local Gitea (worker offline: ${err.message})`;
  }

  const lines = [
    `🔍 *Bug Triaged — Gitea Issue #${issue.number}*`,
    `*Assigned to:* ${meta.displayName} (\`${meta.branchPrefix}fix-issue-${issue.number}\`)`,
    `*Area:* ${analysis.area} | *Severity:* ${analysis.severity}`,
    `*Finding:* ${analysis.summary}`,
    `*Suspected cause:* ${analysis.suspectedCause}`,
    `*Status:* ${workerStatus}`,
    issue.html_url ? `*Gitea:* ${issue.html_url}` : ''
  ].filter(Boolean);

  await sendMessage(groupJid, lines.join('\n'));
  return true;
}
