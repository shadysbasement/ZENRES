import {
  formatHelpMessage,
  formatMergedNotice,
  formatStatusReport
} from './formatter.mjs';
import { triageAndDispatchBug } from './triage.mjs';

function isAuthorizedApprover(senderId, allowedApprovers) {
  if (!allowedApprovers?.length) return true;
  const senderDigits = senderId.replace(/\D/g, '');
  return allowedApprovers.some((allowed) => {
    if (allowed === senderId) return true;
    const allowedDigits = allowed.replace(/\D/g, '');
    return Boolean(allowedDigits && senderDigits && senderDigits.endsWith(allowedDigits));
  });
}

/**
 * Handle an incoming WhatsApp group message (explicit commands or media/text bug auto-triage).
 */
export async function handleWhatsAppCommand({
  text = '',
  media = null,
  mentionedJids = [],
  groupJid,
  senderId,
  senderName,
  config,
  state,
  gitea,
  sendMessage,
  fetchImpl = fetch
}) {
  const trimmed = (text ?? '').trim();
  if (!trimmed && !media?.buffer?.length) return false;

  if (/^BIND_GROUP$/i.test(trimmed)) {
    state.setGroupJid(groupJid);
    await sendMessage(groupJid, '🔗 Bound this WhatsApp group to the ZENRES Local Gitea Orchestrator.');
    return true;
  }

  const activeGroup = state.getGroupJid(config.whatsapp.groupJid);
  if (activeGroup && groupJid !== activeGroup) return false;

  if (/^HELP$/i.test(trimmed)) {
    await sendMessage(groupJid, formatHelpMessage());
    return true;
  }

  if (/^STATUS$/i.test(trimmed)) {
    await sendMessage(groupJid, formatStatusReport(state.listOpenPrs(), config.whatsapp.approvalQuorum));
    return true;
  }

  const approveMatch = trimmed.match(/^APPROVE\s+#?(\d+)$/i);
  if (approveMatch) {
    const prNumber = Number.parseInt(approveMatch[1], 10);
    if (!isAuthorizedApprover(senderId, config.whatsapp.allowedApprovers)) {
      await sendMessage(groupJid, `⛔ ${senderName || senderId} is not listed in ALLOWED_APPROVERS.`);
      return true;
    }

    const pr = state.getPr(prNumber);
    if (!pr) {
      await sendMessage(groupJid, `❓ PR #${prNumber} is not tracked yet.`);
      return true;
    }
    if (pr.status === 'merged') {
      await sendMessage(groupJid, `ℹ️ PR #${prNumber} is already merged.`);
      return true;
    }
    if (pr.status === 'bugs_found') {
      await sendMessage(groupJid, `🚫 Cannot approve PR #${prNumber} while bugs/failures remain unresolved.`);
      return true;
    }

    state.addApproval(prNumber, { senderId, senderName });
    const updated = state.getPr(prNumber);
    const quorum = config.whatsapp.approvalQuorum;

    if (updated.approvals.length < quorum) {
      await sendMessage(
        groupJid,
        `👍 Approval recorded for PR #${prNumber} (${updated.approvals.length}/${quorum}). Waiting for ${quorum - updated.approvals.length} more approval(s).`
      );
      return true;
    }

    try {
      await gitea.mergePullRequest(prNumber, updated.headSha, 'squash');
      state.upsertPr({ prNumber, status: 'merged' });
      const approverNames = updated.approvals.map((a) => a.senderName).join(', ');
      await sendMessage(groupJid, formatMergedNotice(updated, approverNames));
    } catch (err) {
      await sendMessage(groupJid, `❌ Failed to merge PR #${prNumber}: ${err.message}`);
    }
    return true;
  }

  const rejectMatch = trimmed.match(/^REJECT\s+#?(\d+)\s+(.+)$/i);
  if (rejectMatch) {
    const prNumber = Number.parseInt(rejectMatch[1], 10);
    const reason = rejectMatch[2].trim();
    const pr = state.getPr(prNumber);
    if (!pr) {
      await sendMessage(groupJid, `❓ PR #${prNumber} is not tracked yet.`);
      return true;
    }

    state.upsertPr({ prNumber, status: 'rejected' });
    const ownerMeta = config.agentMap[pr.ownerAgent];
    const ownerLabel = ownerMeta?.displayName ?? 'owning agent';
    await gitea.postComment(
      prNumber,
      `Rejected via WhatsApp group by ${senderName || senderId}:\n\n> ${reason}\n\nAssigned back to **${ownerLabel}** (\`${pr.headBranch}\`).`
    );
    await sendMessage(
      groupJid,
      `↩️ PR #${prNumber} sent back to ${ownerLabel} (\`${pr.headBranch}\`).\n*Reason:* ${reason}`
    );
    return true;
  }

  const isExplicitTask = /^TASK\s+/i.test(trimmed);
  if (isExplicitTask || config.autoTriage?.enabled) {
    const cleanText = isExplicitTask ? trimmed.replace(/^TASK\s+/i, '') : trimmed;
    return triageAndDispatchBug({
      text: cleanText,
      media,
      mentionedJids,
      senderId,
      senderName,
      groupJid,
      forceCreate: isExplicitTask,
      config,
      gitea,
      sendMessage,
      fetchImpl
    });
  }

  return false;
}
