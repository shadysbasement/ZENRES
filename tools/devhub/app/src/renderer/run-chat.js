// Shared run chat view: user bubbles (prompt + follow-ups), agent replies,
// collapsed tool chips, live streaming indicator, and follow-up / agent.msg composer.

import { agentLogoHtml } from './agent-icons.js';
import { createAttachTray } from './attach-ui.js';
import { agentDisplayName, esc, parseTime } from './live-helpers.mjs';

const BOILERPLATE_META = /^(model\s+\S+|Antigravity session\b|.+?\s+on branch\s+)/i;

function summarizeToolLine(text) {
  const s = String(text || '').trim().replace(/\s+/g, ' ');
  return s.length > 74 ? `${s.slice(0, 73)}…` : s;
}

export function buildChatItems(run, events = []) {
  if (!run) return [];
  const items = [];
  const promptText = String(run.prompt || '').trim();
  if (promptText) {
    items.push({
      key: `prompt:${run.id}`,
      role: 'user',
      user: run.user || 'you',
      text: promptText,
      t: parseTime(run.started),
    });
  }

  const runEvents = (events || [])
    .filter((ev) => ev && ev.runId === run.id && (ev.type === 'run.output' || ev.type === 'run.followup'))
    .sort((a, b) => (parseTime(a.t) ?? 0) - (parseTime(b.t) ?? 0) || (a.id ?? 0) - (b.id ?? 0));

  const explicitUserCounts = new Map();
  for (const ev of runEvents) {
    if (ev.type === 'run.output' && ev.kind === 'user') {
      const tText = String(ev.text || '').trim();
      if (tText) explicitUserCounts.set(tText, (explicitUserCounts.get(tText) || 0) + 1);
    }
  }
  const seenFollowupCounts = new Map();
  let matchedPromptEcho = false;
  let toolGroup = null;
  let groupIdx = 0;

  const flushTools = () => {
    if (toolGroup && toolGroup.steps.length) items.push(toolGroup);
    toolGroup = null;
  };
  const pushTool = (kind, text, t) => {
    const clean = String(text || '').trim();
    if (!clean) return;
    if (!toolGroup) {
      toolGroup = { key: `tg:${run.id}:${groupIdx++}`, role: 'tools', steps: [], t };
    }
    toolGroup.steps.push({ kind, text: clean, t });
  };

  for (const ev of runEvents) {
    const t = parseTime(ev.t);
    if (ev.type === 'run.followup') {
      const fText = String(ev.text || '').trim();
      if (!fText) continue;
      const seenCount = seenFollowupCounts.get(fText) || 0;
      seenFollowupCounts.set(fText, seenCount + 1);
      // Only synthesize if there are fewer run.output { kind: 'user' } events for this text.
      if (seenCount < (explicitUserCounts.get(fText) || 0)) continue;
      flushTools();
      items.push({
        key: `fu:${ev.id ?? items.length}`,
        role: 'user',
        user: ev.user || run.user || 'you',
        text: fText,
        t,
      });
      continue;
    }

    const kind = ev.kind || 'text';
    const text = String(ev.text || '');
    const trimmed = text.trim();
    if (!trimmed) continue;

    if (kind === 'user') {
      if (!matchedPromptEcho && items.length === 1 && items[0].role === 'user' && trimmed === promptText && t != null && items[0].t != null && Math.abs(t - items[0].t) < 2000) {
        matchedPromptEcho = true;
        continue;
      }
      flushTools();
      items.push({
        key: `u:${ev.id ?? items.length}`,
        role: 'user',
        user: ev.user || run.user || 'you',
        text: trimmed,
        t,
      });
    } else if (kind === 'text') {
      flushTools();
      items.push({
        key: `a:${ev.id ?? items.length}`,
        role: 'agent',
        text: trimmed,
        t,
      });
    } else if (kind === 'result') {
      if (/^(turn completed|finished)$/i.test(trimmed)) continue;
      const prev = items[items.length - 1];
      if (prev && prev.role === 'agent' && prev.text === trimmed) continue;
      flushTools();
      items.push({
        key: `r:${ev.id ?? items.length}`,
        role: 'agent',
        text: trimmed,
        isResult: true,
        t,
      });
    } else if (kind === 'error') {
      flushTools();
      items.push({
        key: `e:${ev.id ?? items.length}`,
        role: 'error',
        text: trimmed,
        t,
      });
    } else if (kind === 'meta') {
      if (BOILERPLATE_META.test(trimmed)) {
        pushTool('meta', trimmed, t);
      } else {
        flushTools();
        items.push({
          key: `m:${ev.id ?? items.length}`,
          role: 'meta',
          text: trimmed,
          t,
        });
      }
    } else {
      // tool, thinking, stderr
      pushTool(kind, trimmed, t);
    }
  }
  flushTools();
  return items;
}

export function computeChatInputState({ run, isMine, isLocal, localRun, conn, updateNeeded, agents = [] }) {
  if (!run) {
    return { disabled: true, mode: 'disabled', placeholder: 'Select a run…', reason: 'Run not found.', hint: '' };
  }
  const agentName = agentDisplayName(run.agent, agents);
  if (isMine) {
    const localItem = localRun !== undefined ? localRun : (isLocal ? run : null);
    const status = localItem?.status || run.status;
    if (updateNeeded) {
      return {
        disabled: true,
        mode: 'followup',
        updateNeeded: true,
        placeholder: `Message ${agentName}…`,
        reason: 'Update needed — update or restart ZENRES Development Hub to send follow-ups.',
        hint: '',
      };
    }
    if (status === 'merged' || status === 'discarded') {
      return { disabled: true, mode: 'followup', placeholder: `Message ${agentName}…`, reason: 'Merged or discarded', hint: '' };
    }
    if (status === 'stopping') {
      return { disabled: true, mode: 'followup', placeholder: `Message ${agentName}…`, reason: 'Still stopping…', hint: '' };
    }
    if (!isLocal || !localItem) {
      return { disabled: true, mode: 'followup', placeholder: `Message ${agentName}…`, reason: "This run was started before the app restarted, so it can't be continued. Start a new run.", hint: '' };
    }
    if (status === 'awaiting-merge') {
      return { disabled: true, mode: 'followup', placeholder: `Message ${agentName}…`, reason: 'Awaiting ship approval — resolve approval first.', hint: '' };
    }
    if (localItem.canFollowUp !== true) {
      const reason = status === 'conflict'
        ? 'Merge conflict — review, retry ship, or discard first.'
        : status === 'pending'
          ? 'Waiting to start — follow-up is available once running.'
          : 'Follow-ups are unavailable for this run.';
      return { disabled: true, mode: 'followup', placeholder: `Message ${agentName}…`, reason, hint: '' };
    }
    if (conn !== 'connected') {
      return { disabled: true, mode: 'followup', placeholder: `Message ${agentName}…`, reason: 'Offline — connect to the hub to message your agent.', hint: '' };
    }
    const hint = status === 'running'
      ? 'Delivered to inbox right away and kept for next turn'
      : 'Resumes this run in the same worktree and branch';
    return { disabled: false, mode: 'followup', placeholder: `Message ${agentName}…`, reason: '', hint };
  }

  // Teammate's run -> existing agent.msg
  const targetName = `${run.user}'s ${agentName}`;
  if (run.status === 'merged') {
    return { disabled: true, mode: 'agent-msg', placeholder: `Message ${targetName}…`, reason: 'This run was merged — cannot message anymore.', hint: '' };
  }
  if (run.status === 'discarded') {
    return { disabled: true, mode: 'agent-msg', placeholder: `Message ${targetName}…`, reason: 'This run was discarded — cannot message anymore.', hint: '' };
  }
  if (conn !== 'connected') {
    return { disabled: true, mode: 'agent-msg', placeholder: `Message ${targetName}…`, reason: 'Offline — connect to the hub to message teammate agents.', hint: '' };
  }
  if (run.status !== 'running') {
    return { disabled: true, mode: 'agent-msg', placeholder: `Message ${targetName}…`, reason: `${targetName} is ${run.status} — messages can only be sent while running.`, hint: '' };
  }
  return { disabled: false, mode: 'agent-msg', placeholder: `Message ${targetName}…`, reason: '', hint: 'Sends a message to this running agent' };
}

export function createRunChatView(host, {
  compact = false,
  onSend,
  onBack,
  onAction,
  onOpenParent,
  colorOf,
  timeFn,
}) {
  const expandedGroups = new Set();
  let currentRunId = null;
  let currentMode = '';
  let sending = false;
  let transientError = '';
  let lastCtx = null;

  host.innerHTML = `
    <div class="rc-shell${compact ? ' is-compact' : ''}">
      ${compact ? '' : '<div class="rc-header"></div>'}
      <div class="rc-thread scroll" role="log" aria-live="polite"></div>
      <div class="rc-compose">
        <div class="rc-notice" hidden></div>
        <div class="att-tray" hidden></div>
        <form class="rc-form">
          <button type="button" class="icon-btn rc-attach" title="Attach files (documents, PDFs, images, audio, video)"></button>
          <textarea class="rc-input" rows="2" maxlength="8000"></textarea>
          <button type="submit" class="primary rc-send">Send</button>
        </form>
        <div class="rc-hint dim small" hidden></div>
      </div>
    </div>
  `;

  const headerEl = host.querySelector('.rc-header');
  const threadEl = host.querySelector('.rc-thread');
  const noticeEl = host.querySelector('.rc-notice');
  const formEl = host.querySelector('.rc-form');
  const inputEl = host.querySelector('.rc-input');
  const sendBtn = host.querySelector('.rc-send');
  const hintEl = host.querySelector('.rc-hint');
  // Attachments go with follow-ups to your own agent; messages to a teammate's agent are text only.
  const attach = createAttachTray({
    tray: host.querySelector('.att-tray'), button: host.querySelector('.rc-attach'), dropTarget: host.querySelector('.rc-compose'), input: inputEl,
    onError: (m) => { transientError = m; if (lastCtx) renderCompose(lastCtx); },
    enabled: () => currentMode === 'followup' && !inputEl.disabled,
  });

  function renderHeader(ctx) {
    if (!headerEl || !ctx?.run) return;
    const { run, isMine, isLocal, agents, parentRun } = ctx;
    const ownerColor = colorOf(run.user);
    const label = agentDisplayName(run.agent, agents);
    const turns = Number(run.turns || 0);
    const parentChip = parentRun
      ? `<button type="button" class="helper-chip" data-rc-parent="${esc(parentRun.id)}" title="Helper spawned by ${esc(parentRun.user)}'s ${esc(parentRun.label)}">${parentRun.agent ? agentLogoHtml(parentRun.agent, { size: 12, label: parentRun.label }) : ''}helper of ${esc(parentRun.label)}</button>`
      : '';
    const acts = [];
    if (run.status === 'running') acts.push(`<button type="button" data-rc-act="watch" data-id="${esc(run.id)}">${ctx.watching ? 'Watching' : 'Watch live'}</button>`);
    if (['pending', 'running'].includes(run.status)) acts.push(`<button type="button" data-rc-act="stop" data-id="${esc(run.id)}">Stop</button>`);
    if (isMine && isLocal && ['done', 'stopped', 'awaiting-merge', 'failed', 'conflict'].includes(run.status) && (ctx.hasChanges || run.status === 'conflict')) {
      acts.push(`<button type="button" data-rc-act="changes" data-id="${esc(run.id)}">Changes</button>`);
    }
    if (isMine && isLocal && ['done', 'stopped', 'conflict'].includes(run.status) && (ctx.hasChanges || run.status === 'conflict')) {
      acts.push(`<button type="button" class="primary" data-rc-act="merge" data-id="${esc(run.id)}">${run.status === 'conflict' ? 'Retry ship…' : 'Ship…'}</button>`);
    }

    headerEl.innerHTML = `
      <div class="rc-head-top">
        <button type="button" class="rc-back" data-rc-back title="Back to all runs">← Runs</button>
        ${agentLogoHtml(run.agent, { label, user: run.user, userColor: ownerColor, size: 18, ringBg: '#121215' })}
        <div class="rc-head-title">
          <span class="rc-who">${esc(run.user)} · ${esc(label)}</span>
          <span class="badge ${esc(run.status)}">${esc(run.status)}</span>
          ${turns > 1 ? `<span class="turns-pill">${turns} turns</span>` : ''}
          ${parentChip}
        </div>
      </div>
      ${acts.length ? `<div class="rc-head-acts">${acts.join('')}</div>` : ''}
    `;
  }

  function renderThread(ctx, forceScroll = false) {
    if (!ctx?.run) {
      threadEl.innerHTML = '<div class="pad dim">Select a run to view its chat.</div>';
      return;
    }
    const { run, events, agents } = ctx;
    const stick = forceScroll || (threadEl.scrollHeight - threadEl.scrollTop - threadEl.clientHeight < 64);
    const items = buildChatItems(run, events);
    const agentLabel = agentDisplayName(run.agent, agents);
    const ownerColor = colorOf(run.user);

    const html = items.map((item) => {
      const when = item.t != null ? `<span class="rc-time">${esc(timeFn(item.t))}</span>` : '';
      if (item.role === 'user') {
        const who = ctx.isMine ? 'You' : item.user;
        return `<div class="rc-bubble is-user">
          <div class="rc-meta"><span>${esc(who)}</span>${when}</div>
          <div class="rc-text">${esc(item.text)}</div>
        </div>`;
      }
      if (item.role === 'agent') {
        return `<div class="rc-bubble is-agent">
          <div class="rc-meta">${agentLogoHtml(run.agent, { label: agentLabel, user: run.user, userColor: ownerColor, size: 14, ringBg: '#17181f' })}<span>${esc(agentLabel)}</span>${when}</div>
          <div class="rc-text">${esc(item.text)}</div>
        </div>`;
      }
      if (item.role === 'error') {
        return `<div class="rc-err">${esc(item.text)}</div>`;
      }
      if (item.role === 'meta') {
        return `<div class="rc-sys">${esc(item.text)}</div>`;
      }
      if (item.role === 'tools') {
        const open = expandedGroups.has(item.key);
        const lastStep = item.steps[item.steps.length - 1];
        const summary = item.steps.length === 1
          ? summarizeToolLine(lastStep.text)
          : `${item.steps.length} steps · ${summarizeToolLine(lastStep.text)}`;
        const details = open
          ? `<div class="rc-tool-list">${item.steps.map((s) => `<div class="rc-tool-line is-${esc(s.kind)}"><span class="rc-tool-kind">${esc(s.kind)}</span><span>${esc(s.text)}</span></div>`).join('')}</div>`
          : '';
        return `<div class="rc-tool-group${open ? ' open' : ''}">
          <button type="button" class="rc-tool-chip" data-rc-tools="${esc(item.key)}" aria-expanded="${open ? 'true' : 'false'}">
            <span class="rc-tool-caret">${open ? '▾' : '▸'}</span>
            <span class="rc-tool-summary">${esc(summary)}</span>
          </button>
          ${details}
        </div>`;
      }
      return '';
    }).join('');

    const streaming = run.status === 'running'
      ? `<div class="rc-streaming"><span class="rc-stream-dots" aria-hidden="true"><i></i><i></i><i></i></span><span>${esc(agentLabel)} is working…</span></div>`
      : run.status === 'pending'
        ? `<div class="rc-streaming is-pending"><span>Waiting to start…</span></div>`
        : '';

    threadEl.innerHTML = (html || '<div class="dim small pad">No messages yet.</div>') + streaming;
    if (stick) threadEl.scrollTop = threadEl.scrollHeight;
  }

  function renderCompose(ctx) {
    const state = computeChatInputState(ctx);
    if (currentRunId !== ctx.run?.id) {
      inputEl.value = '';
      transientError = '';
      currentRunId = ctx.run?.id || null;
      attach.clear();
    }
    currentMode = state.mode;
    attach.setVisible(state.mode === 'followup' && !state.disabled);
    inputEl.placeholder = state.placeholder;
    const isBlocked = state.disabled || sending;
    inputEl.disabled = state.disabled;
    sendBtn.disabled = isBlocked;
    sendBtn.textContent = sending ? 'Sending…' : 'Send';

    const stick = threadEl.scrollHeight - threadEl.scrollTop - threadEl.clientHeight < 64;
    const noticeText = state.reason || transientError;
    if (noticeText) {
      noticeEl.hidden = false;
      noticeEl.textContent = noticeText;
      noticeEl.className = `rc-notice${state.updateNeeded || transientError ? ' is-warn' : ''}`;
    } else {
      noticeEl.hidden = true;
      noticeEl.textContent = '';
    }

    if (!state.disabled && state.hint) {
      hintEl.hidden = false;
      hintEl.textContent = state.hint;
    } else {
      hintEl.hidden = true;
      hintEl.textContent = '';
    }
    if (stick) threadEl.scrollTop = threadEl.scrollHeight;
  }

  async function submit() {
    if (!lastCtx?.run || sending) return;
    const state = computeChatInputState(lastCtx);
    if (state.disabled) return;
    const text = inputEl.value.trim();
    if (!text) return;
    sending = true;
    transientError = '';
    renderCompose(lastCtx);
    try {
      const res = await onSend?.({ run: lastCtx.run, text, mode: currentMode, attachments: currentMode === 'followup' ? attach.items : [] });
      if (res?.ok !== false) {
        inputEl.value = '';
        attach.clear();
        if (threadEl) threadEl.scrollTop = threadEl.scrollHeight;
      } else if (res?.error && !res?.updateNeeded) {
        transientError = res.error;
      }
    } catch (e) {
      transientError = e?.message || String(e);
    } finally {
      sending = false;
      if (lastCtx) renderCompose(lastCtx);
      if (!inputEl.disabled) inputEl.focus();
    }
  }

  host.addEventListener('click', (e) => {
    const toolBtn = e.target.closest('[data-rc-tools]');
    if (toolBtn) {
      const k = toolBtn.dataset.rcTools;
      expandedGroups.has(k) ? expandedGroups.delete(k) : expandedGroups.add(k);
      if (lastCtx) renderThread(lastCtx, false);
      return;
    }
    if (e.target.closest('[data-rc-back]')) {
      onBack?.();
      return;
    }
    const parentBtn = e.target.closest('[data-rc-parent]');
    if (parentBtn) {
      onOpenParent?.(parentBtn.dataset.rcParent);
      return;
    }
    const actBtn = e.target.closest('[data-rc-act]');
    if (actBtn) {
      onAction?.(actBtn);
    }
  });

  formEl.addEventListener('submit', (e) => {
    e.preventDefault();
    submit();
  });

  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  });

  return {
    render(ctx, { scrollToBottom = false } = {}) {
      const changedRun = currentRunId !== ctx?.run?.id;
      lastCtx = ctx;
      renderHeader(ctx);
      renderThread(ctx, changedRun || scrollToBottom);
      renderCompose(ctx);
    },
    updateStream(ctx) {
      if (!lastCtx || !ctx?.run || ctx.run.id !== currentRunId) return;
      lastCtx = ctx;
      renderHeader(ctx);
      renderThread(ctx, false);
      renderCompose(ctx);
    },
    focusInput() {
      if (!inputEl.disabled) inputEl.focus();
    },
    get runId() { return currentRunId; },
  };
}
