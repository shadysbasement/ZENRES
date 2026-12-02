import { createHmac, timingSafeEqual } from 'node:crypto';

function safeEqualHex(expectedHex, actualHex) {
  if (!expectedHex || !actualHex || expectedHex.length !== actualHex.length) return false;
  return timingSafeEqual(Buffer.from(expectedHex, 'hex'), Buffer.from(actualHex, 'hex'));
}

/**
 * Verify Gitea X-Gitea-Signature (HMAC-SHA256 hex digest).
 * @param {Buffer|string} rawBody
 * @param {string|undefined} signatureHeader
 * @param {string} secret
 */
export function verifyGiteaSignature(rawBody, signatureHeader, secret) {
  if (!secret) return true;
  if (!signatureHeader) return false;
  const cleaned = signatureHeader.trim().replace(/^sha256=/i, '');
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  return safeEqualHex(expected, cleaned);
}

/**
 * Verify signed worker dispatch / progress webhook HMAC-SHA256 header.
 */
export function verifyWorkerSignature(rawBody, signatureHeader, secret) {
  return verifyGiteaSignature(rawBody, signatureHeader, secret);
}

/**
 * Verify Vercel X-Vercel-Signature (HMAC-SHA1 hex digest).
 */
export function verifyVercelSignature(rawBody, signatureHeader, secret) {
  if (!secret) return true;
  if (!signatureHeader) return false;
  const expected = createHmac('sha1', secret).update(rawBody).digest('hex');
  return safeEqualHex(expected, signatureHeader.trim());
}

/**
 * Split a unified git diff string into per-file patch maps for static scanning.
 */
export function parseUnifiedDiffPatches(diffText = '') {
  const patches = new Map();
  if (!diffText) return patches;
  const sections = diffText.split(/^diff --git /m).slice(1);
  for (const section of sections) {
    const firstLineEnd = section.indexOf('\n');
    const header = firstLineEnd === -1 ? section : section.slice(0, firstLineEnd);
    const match = header.match(/b\/(.+)$/);
    if (match) {
      patches.set(match[1].trim(), section);
    }
  }
  return patches;
}

/**
 * Gitea REST API v1 client for PR inspection, commit statuses, comments, issues, and merges.
 */
export class GiteaClient {
  /**
   * @param {{ token: string, owner: string, repo: string, baseUrl?: string, fetchImpl?: typeof fetch }} opts
   */
  constructor({ token, owner, repo, baseUrl = 'http://localhost:3000', fetchImpl = fetch }) {
    this.token = token;
    this.owner = owner;
    this.repo = repo;
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.fetchImpl = fetchImpl;
  }

  async request(path, { method = 'GET', body, raw = false } = {}) {
    const url = path.startsWith('/api/')
      ? `${this.baseUrl}${path}`
      : `${this.baseUrl}/api/v1/repos/${this.owner}/${this.repo}${path}`;
    const headers = {
      Accept: raw ? 'text/plain' : 'application/json',
      'User-Agent': 'zenres-whatsapp-orchestrator'
    };
    if (this.token) headers.Authorization = `token ${this.token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    const res = await this.fetchImpl(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });

    const text = await res.text();
    if (!res.ok) {
      let msg = text;
      try {
        msg = JSON.parse(text)?.message ?? text;
      } catch {
        /* plain text error */
      }
      const err = new Error(`Gitea API ${method} ${path} failed (${res.status}): ${msg}`);
      err.status = res.status;
      throw err;
    }
    if (raw) return text;
    return text ? JSON.parse(text) : null;
  }

  getPullRequest(prNumber) {
    return this.request(`/pulls/${prNumber}`);
  }

  async listPullRequestFiles(prNumber) {
    const [files, diffText] = await Promise.all([
      this.request(`/pulls/${prNumber}/files`),
      this.request(`/pulls/${prNumber}.diff`, { raw: true }).catch(() => '')
    ]);
    const patchMap = parseUnifiedDiffPatches(diffText);
    return (files ?? []).map((f) => ({
      ...f,
      patch: f.patch || patchMap.get(f.filename) || ''
    }));
  }

  async getChecksForRef(ref) {
    const statuses = await this.request(`/commits/${ref}/statuses`).catch(() => []);
    return {
      checkRuns: [],
      statuses: Array.isArray(statuses) ? statuses : []
    };
  }

  postComment(issueOrPrNumber, body) {
    return this.request(`/issues/${issueOrPrNumber}/comments`, {
      method: 'POST',
      body: { body }
    });
  }

  mergePullRequest(prNumber, expectedSha, mergeMethod = 'squash') {
    return this.request(`/pulls/${prNumber}/merge`, {
      method: 'POST',
      body: {
        Do: mergeMethod,
        head_commit_id: expectedSha,
        delete_branch_after_merge: false
      }
    });
  }

  createPullRequest({ title, body, head, base = 'main' }) {
    return this.request('/pulls', {
      method: 'POST',
      body: { title, body, head, base }
    });
  }

  async resolveLabelIds(labelNames = []) {
    if (!labelNames.length) return [];
    const existing = (await this.request('/labels').catch(() => [])) ?? [];
    const byName = new Map(existing.map((l) => [l.name, l.id]));
    const ids = [];
    for (const name of labelNames) {
      if (byName.has(name)) {
        ids.push(byName.get(name));
        continue;
      }
      const created = await this.request('/labels', {
        method: 'POST',
        body: { name, color: '#2563eb' }
      }).catch(() => null);
      if (created?.id) ids.push(created.id);
    }
    return ids;
  }

  async createIssue({ title, body, labels = [] }) {
    const labelIds = await this.resolveLabelIds(labels);
    return this.request('/issues', {
      method: 'POST',
      body: { title, body, labels: labelIds }
    });
  }
}
