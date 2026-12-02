import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/**
 * Persistent JSON store for PR review state, caught/resolved issues, approvals, and group binding.
 */
export class OrchestratorState {
  /**
   * @param {string} filePath
   */
  constructor(filePath) {
    this.filePath = filePath;
    this.data = this.#load();
  }

  #load() {
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, 'utf8'));
      return {
        groupJid: parsed.groupJid ?? '',
        prs: parsed.prs ?? {},
        branchToPr: parsed.branchToPr ?? {}
      };
    } catch {
      return { groupJid: '', prs: {}, branchToPr: {} };
    }
  }

  save() {
    mkdirSync(dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    renameSync(tmp, this.filePath);
  }

  getGroupJid(fallback = '') {
    return this.data.groupJid || fallback;
  }

  setGroupJid(jid) {
    this.data.groupJid = jid;
    this.save();
  }

  getPr(prNumber) {
    return this.data.prs[String(prNumber)] ?? null;
  }

  findPrByBranch(branchName) {
    const prNum = this.data.branchToPr[branchName];
    return prNum ? this.getPr(prNum) : null;
  }

  findPrBySha(sha) {
    return Object.values(this.data.prs).find((pr) => pr.headSha === sha) ?? null;
  }

  listOpenPrs() {
    return Object.values(this.data.prs).filter((pr) => pr.status !== 'merged' && pr.status !== 'closed');
  }

  /**
   * Create or update a tracked PR entry, resetting approvals whenever headSha changes.
   * @param {object} prInput
   */
  upsertPr(prInput) {
    const key = String(prInput.prNumber);
    const existing = this.data.prs[key];
    const shaChanged = Boolean(existing && prInput.headSha && existing.headSha !== prInput.headSha);

    const next = {
      prNumber: prInput.prNumber,
      title: prInput.title ?? existing?.title ?? '',
      url: prInput.url ?? existing?.url ?? '',
      headBranch: prInput.headBranch ?? existing?.headBranch ?? '',
      headSha: prInput.headSha ?? existing?.headSha ?? '',
      ownerAgent: prInput.ownerAgent ?? existing?.ownerAgent ?? 'external',
      filesChanged: prInput.filesChanged ?? existing?.filesChanged ?? [],
      diffSummary: prInput.diffSummary ?? existing?.diffSummary ?? '',
      aiSummary: prInput.aiSummary ?? existing?.aiSummary ?? '',
      ciStatus: prInput.ciStatus ?? existing?.ciStatus ?? 'pending',
      ciFailures: prInput.ciFailures ?? existing?.ciFailures ?? [],
      vercelState: prInput.vercelState ?? existing?.vercelState ?? 'pending',
      vercelPreviewUrl: prInput.vercelPreviewUrl ?? existing?.vercelPreviewUrl ?? '',
      vercelError: prInput.vercelError ?? existing?.vercelError ?? '',
      caughtIssues: prInput.caughtIssues ?? existing?.caughtIssues ?? [],
      resolvedIssues: prInput.resolvedIssues ?? existing?.resolvedIssues ?? [],
      approvals: shaChanged ? [] : (prInput.approvals ?? existing?.approvals ?? []),
      lastNotifiedKey: shaChanged ? '' : (prInput.lastNotifiedKey ?? existing?.lastNotifiedKey ?? ''),
      status: prInput.status ?? existing?.status ?? 'checking',
      updatedAt: new Date().toISOString()
    };

    this.data.prs[key] = next;
    if (next.headBranch) {
      this.data.branchToPr[next.headBranch] = next.prNumber;
    }
    this.save();
    return next;
  }

  /**
   * Record an approval vote for the current headSha of a PR.
   */
  addApproval(prNumber, { senderId, senderName }) {
    const pr = this.getPr(prNumber);
    if (!pr) return null;

    const already = pr.approvals.some((a) => a.senderId === senderId);
    if (!already) {
      pr.approvals.push({
        senderId,
        senderName: senderName || senderId,
        approvedAt: new Date().toISOString()
      });
      pr.updatedAt = new Date().toISOString();
      this.save();
    }
    return pr;
  }
}
