// Attach files to an agent prompt: a paperclip button (file dialog), drag-and-drop onto the
// composer, and paste (files copied in a file manager, or a screenshot from the clipboard).
// Any type works: documents, PDFs, images, audio, video. The main process copies them into the
// run's worktree and prepares readable versions for the agent (see src/main/attachments.js).
import { ic, fileIcon } from './ui.js';
import { esc } from './live-helpers.mjs';

const api = window.tide;
const MAX_PASTE = 50 * 1024 * 1024;
const fmt = (n) => n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`;

// Drops onto a composer are handled here; the window-level "drop a folder to open it" handler skips them.
export const handledDrops = new WeakSet();

export function createAttachTray({ tray, button, dropTarget, input, onError = () => {}, enabled = () => true }) {
  let items = [];
  const render = () => {
    tray.hidden = !items.length;
    tray.innerHTML = items.map((it, i) => `<span class="att-chip" title="${esc(it.path || it.name)}">${fileIcon(it.name)}<span class="att-name">${esc(it.name)}</span><span class="att-size">${fmt(it.size)}</span><button type="button" class="att-x" data-att-x="${i}" title="Remove">✕</button></span>`).join('');
  };
  const add = (list) => {
    for (const it of list) {
      if (items.length >= 20) { onError('Attach at most 20 files at a time'); break; }
      if (it.path && items.some((x) => x.path === it.path)) continue;
      items.push(it);
    }
    render();
  };
  const fromFiles = async (files) => {
    const out = [];
    for (const f of files) {
      const p = api.pathForFile?.(f);
      if (p) { out.push({ path: p, name: f.name || p.split('/').pop(), size: f.size }); continue; }
      if (f.size > MAX_PASTE) { onError(`${f.name || 'Pasted file'} is too large to paste; use the paperclip to attach it from disk`); continue; }
      const ext = (f.type.split('/')[1] || 'bin').replace(/[^a-z0-9]/gi, '').slice(0, 8);
      const name = f.name && f.name !== 'image.png' ? f.name : `pasted-${new Date().toISOString().replace(/[:.]/g, '-')}.${ext}`;
      out.push({ name, size: f.size, data: new Uint8Array(await f.arrayBuffer()) });
    }
    return out;
  };

  tray.addEventListener('click', (e) => {
    const x = e.target.closest('[data-att-x]'); if (!x) return;
    items.splice(+x.dataset.attX, 1); render();
  });
  button.innerHTML = ic('paperclip');
  button.addEventListener('click', async () => {
    if (!enabled()) return;
    try { add(await api.call('run:pickAttachments')); } catch (e) { onError(e.message); }
  });
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  dropTarget.addEventListener('dragover', (e) => { if (hasFiles(e) && enabled()) { e.preventDefault(); dropTarget.classList.add('att-over'); } });
  dropTarget.addEventListener('dragleave', (e) => { if (!dropTarget.contains(e.relatedTarget)) dropTarget.classList.remove('att-over'); });
  dropTarget.addEventListener('drop', async (e) => {
    dropTarget.classList.remove('att-over');
    if (!hasFiles(e) || !enabled()) return;
    e.preventDefault(); handledDrops.add(e);
    const files = [...e.dataTransfer.files];
    // Folders can't be attached: they report size 0 and no type, and reading them fails.
    add((await fromFiles(files)).filter((it) => it.data || it.size > 0 || /\.[^/]+$/.test(it.name)));
  });
  input.addEventListener('paste', async (e) => {
    const files = [...(e.clipboardData?.files || [])];
    if (!files.length || !enabled()) return;
    e.preventDefault();
    add(await fromFiles(files));
  });

  return {
    get items() { return items.map(({ path, name, data }) => (data ? { name, data } : { path, name })); },
    take() { const draft = items; items = []; render(); return draft; },
    restore(draft) { items = draft; render(); },
    get count() { return items.length; },
    clear() { items = []; render(); },
    setVisible(v) { button.hidden = !v; if (!v) { items = []; render(); } },
  };
}
