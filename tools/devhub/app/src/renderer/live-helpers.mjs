// Pure formatting, state-derivation and normalization helpers for the live repo, deploy and team UI.

export const PALETTE = [
  // Teammates' colours: muted, so the monochrome UI stays calm, but still easy to tell apart. No yellows.
  '#8fb8a8', '#a8a3d1', '#c99b9b', '#8fb0c9', '#c4a1b8', '#9fc29a',
  '#c2a493', '#93c0c4', '#b5a0d6', '#d6a6a6', '#a3b9d6', '#b9b3c9',
];

export const DEPLOY_STAGES = ['checks', 'deploy', 'promote'];
export const DEPLOY_STAGE_LABELS = { checks: 'Checks', deploy: 'Deploy', promote: 'Promote' };
export const ACTIVE_RUN_STATUSES = new Set(['pending', 'running', 'stopping', 'awaiting-merge', 'conflict']);

export const SHIP_CONSEQUENCE = 'Approve → pushes to dev → checks → deploys to production (www.zenres.in, app.zenres.in) → updates the live branch';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

export function parseTime(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return n;
    const d = Date.parse(v);
    if (Number.isFinite(d)) return d;
  }
  return null;
}

export function ago(t, now = Date.now()) {
  const ms = parseTime(t);
  if (ms == null) return '';
  const s = Math.max(0, (now - ms) / 1000);
  return s < 60 ? 'now' : s < 3600 ? `${Math.floor(s / 60)}m` : s < 86400 ? `${Math.floor(s / 3600)}h` : `${Math.floor(s / 86400)}d`;
}

export function agoVerbose(t, now = Date.now()) {
  const ms = parseTime(t);
  if (ms == null) return '';
  const s = Math.max(0, Math.floor((now - ms) / 1000));
  if (s < 2) return 'just now';
  if (s < 60) return `${s} s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export function formatElapsed(started, now = Date.now()) {
  const ms = parseTime(started);
  if (ms == null) return '';
  const s = Math.max(0, Math.floor((now - ms) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}h ${m}m`;
}

export const shortSha = (sha) => (sha ? String(sha).trim().slice(0, 7) : '');

export function safeUrl(u) {
  if (typeof u !== 'string') return '';
  const trimmed = u.trim();
  return /^https?:\/\/\S+$/i.test(trimmed) ? trimmed : '';
}

export function agentDisplayName(agentId, agentsList = []) {
  const found = (agentsList || []).find((a) => a.id === agentId);
  if (found?.label) return found.label;
  return { claude: 'Claude Code', codex: 'Codex', agy: 'Antigravity' }[agentId] || agentId || 'Agent';
}

export function agentShortName(agentId, agentsList = []) {
  const found = (agentsList || []).find((a) => a.id === agentId);
  if (found?.label) return found.label;
  return { claude: 'Claude', codex: 'Codex', agy: 'Antigravity' }[agentId] || agentId || 'Agent';
}

export function resolveRepoAgent(repo, runs = [], localRuns = []) {
  if (repo?.agent) return String(repo.agent);
  if (!repo?.runId) return '';
  const match = (runs || []).find((r) => r.id === repo.runId) || (localRuns || []).find((r) => r.id === repo.runId);
  return match?.agent ? String(match.agent) : '';
}

export function resolveParentRun(run, runs = [], localRuns = [], agentsList = []) {
  const parentId = run?.parent;
  if (!parentId) return null;
  const p = (runs || []).find((r) => r.id === parentId) || (localRuns || []).find((r) => r.id === parentId);
  if (p) {
    return {
      id: p.id,
      user: p.user || run.user || '',
      agent: p.agent || '',
      label: agentDisplayName(p.agent, agentsList),
      shortLabel: agentShortName(p.agent, agentsList),
    };
  }
  const fallbackAgent = run.parentAgent ? String(run.parentAgent) : '';
  return {
    id: parentId,
    user: run.user || '',
    agent: fallbackAgent,
    label: fallbackAgent ? agentDisplayName(fallbackAgent, agentsList) : parentId.slice(0, 8),
    shortLabel: fallbackAgent ? agentShortName(fallbackAgent, agentsList) : parentId.slice(0, 8),
  };
}

export function checkCanPull(tabs = [], incomingFiles = null) {
  const filter = Array.isArray(incomingFiles) ? new Set(incomingFiles.map(String)) : null;
  if (filter && filter.size === 0) return { ok: true, files: [] };
  const blocked = [];
  for (const t of tabs) {
    if (t?.kind !== 'file') continue;
    if (filter && !filter.has(t.path)) continue;
    const val = t.model?.getValue?.();
    const unsaved = !!t.dirty || (typeof val === 'string' && val !== t.saved);
    if (unsaved) blocked.push(t.path);
  }
  return blocked.length ? { ok: false, files: blocked } : { ok: true, files: [] };
}

export function extractConflictFiles(r, conflictMap) {
  const fromMap = conflictMap instanceof Map ? conflictMap.get(r?.id) : null;
  if (Array.isArray(fromMap) && fromMap.length) return fromMap;
  if (Array.isArray(r?.files) && r.files.length) return r.files;
  const m = String(r?.summary || '').match(/Merge conflict in ([^;]+)/i);
  if (m) return m[1].split(',').map((s) => s.trim()).filter(Boolean);
  return [];
}

export function computeRepoStripState({
  conn, info, repo, repoLocal, gitStatus, repoUnsupported,
  autoPulledAt, openEditsCount = 0, runs = [], localRuns = [], now = Date.now(),
}) {
  const local = repoLocal || (gitStatus?.repo
    ? {
        branch: gitStatus.branch,
        sha: '',
        ahead: Number(gitStatus.ahead || 0),
        behind: Number(gitStatus.behind || 0),
        dirty: Array.isArray(gitStatus.files) && gitStatus.files.length > 0,
      }
    : null);

  const targetBranch = repoLocal?.sharedBranch || repo?.branch || info?.sharedBranch || 'dev';

  // Shared repository summary text
  let sharedBranch = targetBranch;
  let sharedSha = shortSha(repo?.sha) || (repo ? '' : shortSha(local?.sha));
  let sharedHead = `${sharedBranch}${sharedSha ? ` @ ${sharedSha}` : ''}`;
  let sharedMeta = '';
  let sharedSummary = '';

  if (repo) {
    const atMs = parseTime(repo.at);
    const when = atMs != null ? agoVerbose(atMs, now) : '';
    const agent = resolveRepoAgent(repo, runs, localRuns);
    const by = repo.by ? (agent ? `${repo.by} (${agent})` : repo.by) : '';
    const parts = [];
    if (when) parts.push(`updated ${when}`);
    if (by) parts.push(`by ${by}`);
    sharedMeta = parts.join(' ');
    sharedSummary = repo.summary ? String(repo.summary).replace(/\s+/g, ' ').trim() : '';
  } else {
    sharedMeta = conn === 'connected' ? 'no shared pushes recorded yet' : 'waiting for hub';
  }

  // Local sync state chip & Pull now button status
  let chip = { label: 'Offline', tone: 'offline' };
  let pullDisabled = true;
  let pullReason = 'Offline — connect to hub';
  let pullHidden = false;
  let localBranchNote = '';

  const netErr = !!(local?.message && /offline|could not resolve|failed to connect|unable to access|network|no remote|no upstream/i.test(local.message));
  const isOffline = conn !== 'connected' || netErr;

  if (!info) {
    chip = { label: 'No folder', tone: 'dim' };
    pullDisabled = true;
    pullReason = 'Open a folder first';
    pullHidden = true;
  } else if (info.repo === false) {
    chip = { label: 'Not a git repo', tone: 'dim' };
    pullDisabled = true;
    pullReason = 'Not a git repository';
  } else if (isOffline) {
    chip = { label: local?.dirty ? 'Offline · local changes' : 'Offline', tone: 'offline' };
    pullDisabled = true;
    pullReason = netErr ? local.message : 'Offline — connect to hub';
  } else if (!local) {
    chip = { label: repoUnsupported ? 'Sync unavailable' : 'Checking…', tone: 'dim' };
    pullDisabled = !!repoUnsupported;
    pullReason = repoUnsupported ? 'Repo sync handler unavailable' : '';
  } else {
    const behind = Number(local.behind || 0);
    const ahead = Number(local.ahead || 0);
    const dirty = !!local.dirty;
    const hasBranch = typeof local.branch === 'string';
    const wrongBranch = hasBranch && local.branch !== targetBranch;
    const justAutoPulled = !wrongBranch && !!(local.autoPulled || (autoPulledAt && (now - autoPulledAt) < 20000 && !behind && !dirty));

    if (wrongBranch) {
      chip = { label: `On ${local.branch || 'detached HEAD'}, not ${targetBranch}`, tone: 'warn' };
      pullDisabled = true;
      pullReason = `Switch to ${targetBranch} to sync`;
    } else if (local.blocked === 'open-edits') {
      const count = Array.isArray(local.files) ? local.files.length
        : Array.isArray(local.blockedFiles) ? local.blockedFiles.length
          : (Number(local.openEditsCount) || openEditsCount || 1);
      chip = { label: behind > 0 ? `Behind ${behind}, unsaved edits` : 'Unsaved live edits', tone: 'warn' };
      pullDisabled = true;
      pullReason = `Not pulled: you have unsaved live edits in ${count} ${count === 1 ? 'file' : 'files'}`;
    } else if (behind > 0 && dirty) {
      chip = { label: `Behind ${behind}, local changes`, tone: 'warn' };
      pullDisabled = true;
      pullReason = local.message || 'Commit or discard local changes to pull';
    } else if (behind > 0 && ahead > 0) {
      chip = { label: `Behind ${behind} · Ahead ${ahead}`, tone: 'warn' };
      pullDisabled = false;
      pullReason = local.message || '';
    } else if (behind > 0) {
      chip = { label: `Behind ${behind}`, tone: 'behind' };
      pullDisabled = false;
      pullReason = '';
    } else if (dirty) {
      chip = { label: 'Local changes', tone: 'warn' };
      pullDisabled = true;
      pullReason = local.message || 'Commit or discard local changes to pull';
    } else if (justAutoPulled) {
      chip = { label: 'Auto-pulled just now', tone: 'ok' };
      pullDisabled = false;
      pullReason = '';
    } else if (ahead > 0) {
      chip = { label: `Ahead ${ahead}`, tone: 'info' };
      pullDisabled = false;
      pullReason = '';
    } else {
      chip = { label: 'Up to date', tone: 'ok' };
      pullDisabled = false;
      pullReason = '';
    }
    if (repoUnsupported && !pullDisabled) {
      pullDisabled = true;
      pullReason = 'Repo pull handler unavailable';
    }
  }

  return {
    sharedHead,
    sharedMeta,
    sharedSummary,
    hasRepo: !!repo,
    chip,
    pullDisabled,
    pullReason,
    pullHidden,
    localBranchNote,
    livePulse: conn === 'connected' && !!repo,
  };
}

export function normalizeDeploy(raw, fallbackNow = null) {
  if (!raw || typeof raw !== 'object') return null;
  const stage = DEPLOY_STAGES.includes(raw.stage) ? raw.stage : 'checks';
  const status = ['running', 'passed', 'failed'].includes(raw.status) ? raw.status : 'running';
  return {
    id: raw.id ?? null,
    project: raw.project ? String(raw.project) : 'zenres',
    branch: raw.branch ? String(raw.branch) : 'dev',
    sha: raw.sha ? String(raw.sha).trim() : '',
    stage,
    status,
    message: raw.message ? String(raw.message).trim() : '',
    runUrl: safeUrl(raw.runUrl),
    urls: {
      public: safeUrl(raw.urls?.public),
      app: safeUrl(raw.urls?.app),
      auth: safeUrl(raw.urls?.auth),
    },
    by: raw.by || raw.user || raw.triggeredBy || raw.actor || '',
    agent: raw.agent ? String(raw.agent) : '',
    at: parseTime(raw.at) ?? fallbackNow,
  };
}

export function deployKey(d) {
  if (d.runUrl) return `run:${d.runUrl}`;
  if (d.sha) return `sha:${d.branch || 'dev'}:${d.sha}`;
  if (d.id != null) return `id:${d.id}`;
  return `anon:${d.branch || 'dev'}:${d.at ?? 0}`;
}

export function upsertDeploy(list, raw, { fallbackNow = null, preferHigherStage = false } = {}) {
  const next = normalizeDeploy(raw, fallbackNow);
  if (!next) return list;
  const arr = [...list];
  const key = deployKey(next);
  const idx = arr.findIndex((x) => {
    if (deployKey(x) === key) return true;
    if (x.sha && next.sha && x.sha === next.sha && x.branch === next.branch && (!x.runUrl || !next.runUrl)) return true;
    return false;
  });

  if (idx >= 0) {
    const prev = arr[idx];
    const prevStageIdx = DEPLOY_STAGES.indexOf(prev.stage);
    const nextStageIdx = DEPLOY_STAGES.indexOf(next.stage);
    const prevAt = prev.at ?? 0;
    const nextAt = next.at ?? 0;
    const usePrevStage = preferHigherStage && nextAt <= prevAt && prevStageIdx > nextStageIdx;

    arr[idx] = {
      ...prev,
      ...next,
      stage: usePrevStage ? prev.stage : next.stage,
      status: usePrevStage ? prev.status : next.status,
      message: (usePrevStage ? prev.message : next.message) || prev.message,
      runUrl: next.runUrl || prev.runUrl,
      urls: {
        public: next.urls.public || prev.urls.public,
        app: next.urls.app || prev.urls.app,
        auth: next.urls.auth || prev.urls.auth,
      },
      by: next.by || prev.by,
      agent: next.agent || prev.agent,
      at: Math.max(prevAt, nextAt) || prev.at || next.at,
    };
  } else {
    arr.unshift(next);
  }

  arr.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  return arr.slice(0, 30);
}

export function normalizeDeployList(rawList) {
  if (!Array.isArray(rawList)) return [];
  // Fold oldest-to-newest so newer events/stages take precedence cleanly.
  let out = [];
  const ordered = [...rawList].sort((a, b) => (parseTime(a?.at) ?? 0) - (parseTime(b?.at) ?? 0));
  for (const item of ordered) {
    out = upsertDeploy(out, item, { fallbackNow: null, preferHigherStage: true });
  }
  return out;
}

export function deployActor(d, repo, repoHistory) {
  const sha = d.sha;
  const match = (r) => r?.sha && sha && (r.sha === sha || (sha.length >= 7 && r.sha.startsWith(sha)) || (r.sha.length >= 7 && sha.startsWith(r.sha)));
  let matched = null;
  if (match(repo)) matched = repo;
  else if (repoHistory instanceof Map) {
    for (const r of repoHistory.values()) {
      if (match(r)) { matched = r; break; }
    }
  }
  const by = d.by || matched?.by || '';
  const agent = d.agent || (matched && (!d.by || !matched.by || matched.by === d.by) ? matched.agent : '') || '';
  return { by, agent };
}

export function deployLinks(d) {
  const links = [];
  if (d.runUrl) links.push({ label: 'Actions run', url: d.runUrl });
  const canDefaultUrls = d.project === 'zenres' && d.stage === 'promote' && d.status === 'passed';
  const pubUrl = d.urls?.public || (canDefaultUrls ? 'https://www.zenres.in' : '');
  const appUrl = d.urls?.app || (canDefaultUrls ? 'https://app.zenres.in' : '');
  const authUrl = d.urls?.auth || '';
  if (pubUrl) links.push({ label: 'www.zenres.in', url: pubUrl });
  if (appUrl) links.push({ label: 'app.zenres.in', url: appUrl });
  if (authUrl) links.push({ label: 'auth.zenres.in', url: authUrl });
  return links;
}

export function groupTeammates(users = [], runs = [], localRuns = [], meName = '') {
  const byName = new Map();
  const localById = new Map((localRuns || []).map((r) => [r.id, r]));

  for (const u of users || []) {
    if (!u?.name) continue;
    let entry = byName.get(u.name);
    if (!entry) {
      entry = {
        name: u.name,
        online: true,
        isMe: u.name === meName,
        machines: new Set(),
        openFiles: [],
        activeRuns: [],
      };
      byName.set(u.name, entry);
    }
    if (u.machine) entry.machines.add(u.machine);
    if (u.file && !entry.openFiles.some((f) => f.file === u.file)) {
      entry.openFiles.push({ file: u.file, line: u.line ?? null });
    }
  }

  for (const r of runs || []) {
    if (!r || !ACTIVE_RUN_STATUSES.has(r.status)) continue;
    const name = r.user || 'teammate';
    let entry = byName.get(name);
    if (!entry) {
      entry = {
        name,
        online: false,
        isMe: name === meName,
        machines: new Set(),
        openFiles: [],
        activeRuns: [],
      };
      byName.set(name, entry);
    }
    const local = localById.get(r.id);
    const touched = Array.isArray(r.touched) && r.touched.length
      ? r.touched
      : (Array.isArray(local?.touched) ? local.touched : []);
    entry.activeRuns.push({ ...r, touched, isMine: name === meName && !!local });
  }

  const list = [...byName.values()].map((m) => ({
    ...m,
    machines: [...m.machines],
    activeRuns: m.activeRuns.sort((a, b) => (b.started || 0) - (a.started || 0)),
  }));

  list.sort((a, b) => {
    if (b.activeRuns.length !== a.activeRuns.length) return b.activeRuns.length - a.activeRuns.length;
    if (a.online !== b.online) return a.online ? -1 : 1;
    if (a.isMe !== b.isMe) return a.isMe ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return list;
}
