/**
 * Format WhatsApp messages for bug alerts, approval prompts, merge confirmations, and status.
 */
export function formatBugAlert(pr, activeIssues, agentDisplayName) {
  const lines = [
    `🚨 *Issues Caught on PR #${pr.prNumber}* (${agentDisplayName})`,
    `*Title:* ${pr.title}`,
    `*Branch:* \`${pr.headBranch}\``,
    '',
    '*What failed:*',
    ...activeIssues.map((issue) => `• ${issue}`),
    '',
    `Fix pushed to \`${pr.headBranch}\` will be re-checked automatically before asking for approval.`
  ];
  if (pr.url) lines.push(`*Gitea PR:* ${pr.url}`);
  return lines.join('\n');
}

export function formatApprovalRequest(pr, agentDisplayName, quorum) {
  const solvedLines =
    pr.resolvedIssues?.length > 0
      ? pr.resolvedIssues.map((item) => `• ✅ Solved: ${item}`)
      : ['• No bugs triggered during checks'];

  const lines = [
    `✅ *Ready for Deployment Approval — PR #${pr.prNumber}*`,
    `*Owner:* ${agentDisplayName}`,
    `*Title:* ${pr.title}`,
    `*Branch:* \`${pr.headBranch}\` (${pr.headSha.slice(0, 7)})`,
    '',
    '*Changes:*',
    pr.diffSummary || '• (No file summary)',
    '',
    '*What was caught & solved:*',
    ...solvedLines
  ];

  if (pr.aiSummary) {
    lines.push('', '*Review note:*', pr.aiSummary);
  }

  lines.push(
    '',
    `*Checks:* ${pr.ciStatus} | *Vercel:* ${pr.vercelState}`,
    pr.vercelPreviewUrl ? `*Preview URL:* ${pr.vercelPreviewUrl}` : '*Preview URL:* (local Gitea / optional Vercel hook)',
    pr.url ? `*Gitea PR:* ${pr.url}` : '',
    '',
    `Approvals: *${pr.approvals.length}/${quorum}*`,
    `Reply *APPROVE #${pr.prNumber}* to merge into \`main\`, or *REJECT #${pr.prNumber} <reason>* to send back.`
  );

  return lines.filter((l) => l !== undefined && l !== null).join('\n');
}

export function formatMergedNotice(pr, mergedBy) {
  return [
    `🚀 *PR #${pr.prNumber} Approved & Merged on Local Gitea!*`,
    `*Title:* ${pr.title}`,
    `*Approved by:* ${mergedBy}`,
    `Merged into \`main\` (mirrored to local bare backup and ready for Vercel deploy hook).`
  ].join('\n');
}

export function formatStatusReport(openPrs, quorum) {
  if (!openPrs.length) {
    return '📋 *ZENRES Orchestrator Status*\nNo open PRs awaiting checks or approval.';
  }
  const lines = ['📋 *ZENRES Open PRs (Local Gitea)*'];
  for (const pr of openPrs) {
    lines.push(
      `• *#${pr.prNumber}* [${pr.status}] ${pr.title} — Checks: ${pr.ciStatus}, Vercel: ${pr.vercelState}, Approvals: ${pr.approvals.length}/${quorum}`
    );
  }
  return lines.join('\n');
}

export function formatHelpMessage() {
  return [
    '🤖 *ZENRES Local Gitea Orchestrator Commands*',
    '• *BIND_GROUP* — Bind this WhatsApp group for alerts & approvals',
    '• *STATUS* — Show all open PRs, checks, and approval counts',
    '• *APPROVE #12* — Approve PR #12 (merges to main once quorum is met)',
    '• *REJECT #12 <reason>* — Send PR #12 back to the owning agent',
    '• *TASK @juned|@sufiyan|@arpana <details>* — Assign a task directly to an agent in local Gitea',
    '• *Screenshot/Video + bug text* — Auto-analyzes media, creates a Gitea Issue, dispatches the right agent, and reports progress until ready for approval'
  ].join('\n');
}
