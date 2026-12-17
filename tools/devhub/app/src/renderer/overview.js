// Project navigation lives on this machine. Only paths, positions and user-chosen names
// persist. Opening a set uses the usual editor path, including its live editing checks.
import { createSprint } from './sprint.js';
import { esc, agoVerbose } from './live-helpers.mjs';
import { ic, fileIcon, confirmDialog } from './ui.js';

const $ = id => document.getElementById(id);
const nameOf = path => path.split('/').pop();
const isSource = t => t?.kind === 'file' || t?.kind === 'image';
const ref = ({ path, line }) => path + (line ? ':' + line : '');

export function createOverview({ S, editor, openFile, ask, toast, commands }) {
  const host = $('overview');
  let key, recent = [], sets = [], marks = [], closed = [], files = [], restoring = false;
  const sprint = createSprint({ button: $('tbSprint'), toast, saveSet, openFile,
    currentFile: () => isSource(current()) ? position(current()) : null });
  function persist() {
    if (!key) return;
    try { localStorage.setItem(key, JSON.stringify({ recent, sets, marks })); }
    catch { toast('Could not save project navigation. Local storage is full.', 'warn'); }
  }
  function load() {
    const next = 'overview.v1.' + JSON.stringify([S.cfg.hubUrl, S.cfg.name, S.info.root]);
    if (key === next) return;
    key = next;
    closed = []; files = [];
    let data;
    try { data = JSON.parse(localStorage.getItem(key)); } catch {}
    recent = data?.recent || []; sets = data?.sets || []; marks = data?.marks || [];
    sprint.init(key);
    renderMarks();
  }
  const current = () => S.tabs.find(t => t.id === S.active);
  const position = t => ({ path: t.path, line: t.kind === 'file' ? (t === current() ? editor.getPosition()?.lineNumber : t.lastLine) || 1 : null });

  function visit(t) {
    if (!key || !isSource(t)) return;
    sprint.visit(position(t));
    recent = [{ ...position(t), at: Date.now() }, ...recent.filter(x => x.path !== t.path)].slice(0, 12);
    closed = closed.filter(x => x.path !== t.path);
    persist();
  }
  function rememberLine(t) {
    if (t?.kind !== 'file') return;
    sprint.visit(position(t));
    t.lastLine = position(t).line;
    const entry = recent.find(x => x.path === t.path);
    if (entry && entry.line !== t.lastLine) { entry.line = t.lastLine; persist(); }
  }
  window.addEventListener('pagehide', () => rememberLine(current()));
  function rememberClosed(t) {
    if (!isSource(t)) return;
    if (current() === t) rememberLine(t);
    closed = [position(t), ...closed].slice(0, 25);
  }
  function reopen() {
    const t = closed.shift();
    if (!t) return toast('No closed files to reopen');
    return openFile(t.path, t.line);
  }

  function toggleMark() {
    if (current()?.kind !== 'file') return toast('Open a text file to bookmark a line.');
    const m = position(current());
    const i = marks.findIndex(x => x.path === m.path && x.line === m.line);
    if (i < 0) { marks.unshift(m); $('marks').open = true; }
    else marks.splice(i, 1);
    persist(); renderMarks();
    toast(i < 0 ? 'Bookmarked ' + ref(m) : 'Bookmark removed', '', 1600);
  }
  function markStatus() {
    const b = $('markLine');
    if (!b || current()?.kind !== 'file') return;
    const m = position(current());
    const on = marks.some(x => x.path === m.path && x.line === m.line);
    b.setAttribute('aria-pressed', String(on));
    b.title = (on ? 'Remove bookmark on line ' : 'Bookmark line ') + m.line + ' (Ctrl+Alt+L)';
  }
  function renderMarks() {
    $('markCount').textContent = marks.length || '';
    $('markList').innerHTML = marks.map((m, i) => `<div class="mark-row">
      <button data-mark="${i}" title="${esc(ref(m))}">${ic('bookmark')}<span>${esc(nameOf(m.path))}</span><small>L${m.line}</small></button>
      <button data-remove="${i}" class="icon" title="Remove bookmark">${ic('x')}</button></div>`).join('') ||
      '<p>Save a line with <kbd>Ctrl Alt L</kbd></p>';
    markStatus();
  }
  $('markList').onclick = e => {
    const b = e.target.closest('button')?.dataset;
    if (!b) return;
    if (b.remove != null) { marks.splice(+b.remove, 1); persist(); renderMarks(); }
    else { const m = marks[+b.mark]; openFile(m.path, m.line); }
  };

  async function saveSet(tabs = S.tabs.filter(isSource).map(position), goal = '') {
    if (!tabs.length) return toast('Open some files first, then save a tab set.');
    const project = key;
    const name = (await ask('Save ' + tabs.length + (tabs.length === 1 ? ' file' : ' files') + ' as a tab set', goal, { placeholder: 'e.g. Checkout flow' }))?.trim();
    if (!name || project !== key) return;
    const exists = sets.some(x => x.name === name);
    if (exists && !await confirmDialog('Replace this tab set?', name, { ok: 'Replace' })) return;
    if (project !== key) return;
    sets = [{ name, tabs, active: current()?.path }, ...sets.filter(x => x.name !== name)];
    persist(); render(); toast('Saved “' + name + '”', 'ok', 2200);
    return true;
  }
  async function restore(set) {
    if (restoring || !sets.includes(set)) return;
    restoring = true;
    const project = key;
    try {
      for (const file of set.tabs) {
        if (project !== key) return;
        await openFile(file.path, file.line);
      }
      const target = set.tabs.find(x => x.path === set.active);
      if (target && project === key && S.tabs.some(t => isSource(t) && t.path === target.path)) await openFile(target.path, target.line);
    } finally { restoring = false; }
  }
  const palette = () => [
    ...sets.map(s => ({ group: 'Tab sets', label: s.name, icon: 'layers', sub: s.tabs.length + ' files', run: () => restore(s) })),
    ...marks.map(m => ({ group: 'Bookmarks', label: ref(m), icon: 'bookmark', run: () => openFile(m.path, m.line) })),
  ];

  function render() {
    if (host.hidden || !S.info) return;
    const st = S.gitStatus;
    const changes = st?.files || [];
    const list = recent.length ? recent : files;
    const branch = st?.branch || S.repoLocal?.branch;
    const rows = list.slice(0, 5).map((f, i) => {
      const name = nameOf(f.path);
      const folder = f.path.slice(0, -name.length);
      const changed = changes.some(c => c.path === f.path);
      return `<button class="jump" data-file="${i}" title="${esc(ref(f))}">${fileIcon(name)}<b>${esc(name)}</b>
        ${changed ? '<i class="change-dot" title="Local changes"></i>' : ''}<span>${esc(folder)}</span>
        ${f.line ? `<code>L${f.line}</code>` : ''}${f.at ? `<small data-ago="${f.at}">${agoVerbose(f.at)}</small>` : ''}${ic('chev')}</button>`;
    }).join('');
    const html = `<div class="overview-inner">
      <div class="scenery project-hero">
        <span class="overline">${ic('folderOpen')} Workspace</span>
        <h1 title="${esc(S.info.root)}">${esc(S.info.name)}</h1>
        <button class="branch-link" data-action="git">${ic('branch')} ${esc(branch || (S.info.repo ? 'Source control' : 'Local folder'))}
          ${st?.repo ? `<span>·</span> ${changes.length ? changes.length + (changes.length === 1 ? ' change' : ' changes') : 'Clean'}` : ''}</button>
      </div>
      <div class="launch">
        <button data-action="find">${ic('search')}Find file<kbd>Ctrl P</kbd></button>
        <button data-action="new">${ic('plus')}New file</button>
        <button data-action="agent">${ic('stars')}Ask agent</button>
        <button data-action="sprint">${ic('clock')}Focus sprint</button>
      </div>
      <section class="jump-list">
        <div class="ov-head">${ic(recent.length ? 'clock' : 'folder')}<h2>${recent.length ? 'Jump back in' : 'Project files'}</h2>
          ${recent.length ? '<button data-action="clear">Clear history</button>' : '<button data-action="explore">Explorer</button>'}</div>
        ${rows || '<button class="set-empty" data-action="find">Browse files in this folder</button>'}
      </section>
      <section>
        <div class="ov-head">${ic('layers')}<h2>Tab sets</h2><button data-action="save">${ic('plus')} Save set</button></div>
        ${sets.map((set, i) => `<div class="set-row"><button class="jump" data-set="${i}" title="${esc(set.tabs.map(ref).join('\n'))}">
          ${ic('layers')}<b>${esc(set.name)}</b><span></span><small>${set.tabs.length} ${set.tabs.length === 1 ? 'file' : 'files'}</small>${ic('chev')}</button>
          <button class="icon" data-delete="${i}" title="Delete tab set">${ic('trash')}</button></div>`).join('') ||
          `<button class="set-empty" data-action="${S.tabs.some(isSource) ? 'save' : 'find'}">${ic('layers')}<span>Save open files and line numbers together. Reopen them with one click.</span>${ic('chev')}</button>`}
      </section></div>`;
    if (host._content !== html) { host.innerHTML = html; host._content = html; }
  }
  host.onclick = async e => {
    const b = e.target.closest('button')?.dataset;
    if (!b) return;
    if (b.file != null) { const f = (recent.length ? recent : files)[+b.file]; return openFile(f.path, f.line); }
    if (b.set != null) return restore(sets[+b.set]);
    if (b.delete != null) {
      const set = sets[+b.delete];
      if (await confirmDialog('Delete “' + set.name + '”?', 'Your files and open tabs will stay in place.', { ok: 'Delete set', danger: true })) {
        sets = sets.filter(x => x !== set); persist(); render();
      }
      return;
    }
    if (b.action === 'clear') { recent = []; persist(); render(); return; }
    if (b.action === 'save') return saveSet();
    if (b.action === 'sprint') return sprint.show();
    commands[b.action]?.();
  };
  function setFiles(items) {
    files = items.filter(x => !x.dir && !x.name.startsWith('.')).sort((a, b) => Number(/^readme/i.test(b.name)) - Number(/^readme/i.test(a.name)));
    render();
  }
  return { load, render, setFiles, visit, rememberLine, rememberClosed, reopen, markStatus, toggleMark, saveSet, palette, sprint };
}
