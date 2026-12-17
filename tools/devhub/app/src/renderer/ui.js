// Shared UI building blocks for the 1.0 interface: icons, pixel avatars, file badges, toasts,
// menus, dialogs, splitters, the guided tour, fuzzy matching and pixel confetti.
import { esc } from './live-helpers.mjs';

// ---------------------------------------------------------------- icons (one stroke set, 24 × 24)
const P = {
  overview: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  bookmark: '<path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/>',
  stars: '<path d="M10 4c1 7 2 8 9 9-7 1-8 2-9 9-1-7-2-8-9-9 7-1 8-2 9-9ZM19 2v6m-3-3h6"/>',
  code: '<path d="m7 7-5 5 5 5M17 7l5 5-5 5M14 4l-4 16"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
  bell: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  play: '<path d="M7 5v14l11-7z"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
  ship: '<path d="M12 3c3 2 5 5.5 5 10l-2.5 3h-5L7 13c0-4.5 2-8 5-10z"/><circle cx="12" cy="10" r="1.6"/><path d="M9.5 16 8 20.5l4-2 4 2-1.5-4.5"/>',
  rocket: '<path d="M12 3c3 2 5 5.5 5 10l-2.5 3h-5L7 13c0-4.5 2-8 5-10z"/><circle cx="12" cy="10" r="1.6"/><path d="M9.5 16 8 20.5l4-2 4 2-1.5-4.5"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  diff: '<path d="M12 3v18M5 8h4M7 6v4M15 16h4"/><rect x="3" y="3" width="18" height="18" rx="3"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-5A8 8 0 1 1 21 12z"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.9M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  folderOpen: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v1"/><path d="M3 19 5.5 11h16L19 19z"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  chevDown: '<path d="m6 9 6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  cmd: '<path d="M4 6h16M4 12h10M4 18h7"/><path d="m17 15 3 3-3 3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 20a6.5 6.5 0 0 0-3-5.5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 9.2-9.2M17 6l3 3M15 8l2 2"/>',
  ticket: '<path d="M3 8a2 2 0 0 0 0 4v0a2 2 0 0 0 0 4v2h18v-2a2 2 0 0 1 0-4 2 2 0 0 1 0-4V6H3z"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
  server: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>',
  sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  palette: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.2"/><circle cx="12" cy="7.5" r="1.2"/><circle cx="16" cy="10" r="1.2"/><path d="M12 21a3 3 0 0 1 0-6h2a3 3 0 0 0 3-3"/>',
  monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  download: '<path d="M12 4v12M6 11l6 6 6-6M5 20h14"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.9-3.5M4 4v4h4M4 13a8 8 0 0 0 14.9 3.5M20 20v-4h-4"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m14 6 4 4"/>',
  note: '<path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4M8 12h8M8 16h5"/>',
  pin: '<path d="M9 4h6l-1 6 4 4H6l4-4z"/><path d="M12 14v7"/>',
  branch: '<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="8" r="2"/><path d="M6 7v10M18 10c0 5-8 3-11.2 7.4"/>',
  up: '<path d="M12 20V6M6 11l6-6 6 6"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  map: '<circle cx="12" cy="12" r="2.5"/><circle cx="5" cy="6" r="1.6"/><circle cx="19" cy="6" r="1.6"/><circle cx="6" cy="19" r="1.6"/><circle cx="18" cy="18" r="1.6"/><path d="m6.3 7.1 4 3.4M17.7 7.1l-4 3.4M7.2 17.8l3-3.8M16.7 16.8l-3-3"/>',
  terminal: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M12 15h5"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
  focus: '<path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/>',
  shield: '<path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"/>',
  bot: '<rect x="4" y="7" width="16" height="12" rx="3"/><path d="M12 3v4M9 12h.01M15 12h.01M9 16h6"/>',
  hash: '<path d="M5 9h14M5 15h14M10 3 8 21M16 3l-2 18"/>',
  paperclip: '<path d="m20.5 11.5-8.3 8.3a5 5 0 0 1-7.1-7.1l8.6-8.6a3.4 3.4 0 0 1 4.8 4.8l-8.6 8.6a1.7 1.7 0 0 1-2.4-2.4l7.9-7.9"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/>',
  power: '<path d="M12 3v8M6.3 6.3a8 8 0 1 0 11.4 0"/>',
  live: '<circle cx="12" cy="12" r="3"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2"/>',
  wifiOff: '<path d="M2 8.8a15 15 0 0 1 4.2-2.6M9.6 5.2A15 15 0 0 1 22 8.8M5 12.9a10 10 0 0 1 4.5-2.5M16.8 11.3a10 10 0 0 1 2.2 1.6M8.5 16.4a5 5 0 0 1 7 0M12 20h.01M3 3l18 18"/>',
};
export const ic = (name, cls = 'i') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || P.info}</svg>`;

// ---------------------------------------------------------------- pixel avatars (5 × 5, mirrored, like the boot mark)
const hash = (s) => { let h = 0x811c9dc5; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
export function avatarSvg(name, color = '#a9a9b1') {
  let h = hash(name || '?');
  let cells = '';
  for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) {
    const on = (h >> (y * 3 + x)) & 1;
    if (!on) continue;
    cells += `<rect x="${x + 1}" y="${y + 1}" width="1" height="1"/>`;
    if (x < 2) cells += `<rect x="${5 - x}" y="${y + 1}" width="1" height="1"/>`;
  }
  if (!cells) cells = '<rect x="3" y="3" width="1" height="1"/>';
  return `<svg viewBox="0 0 7 7" aria-hidden="true"><rect width="7" height="7" fill="${color}" opacity=".2"/><g fill="${color}">${cells}</g></svg>`;
}
export const avatarHtml = (name, color, size = 26, extra = '') => `<span class="av" style="width:${size}px;height:${size}px" title="${esc(name)}" ${extra}>${avatarSvg(name, color)}</span>`;

// ---------------------------------------------------------------- file type badges
const FT = {
  js: ['JS', '#c9c8c4'], mjs: ['JS', '#c9c8c4'], cjs: ['JS', '#c9c8c4'], ts: ['TS', '#6aa5f0'], tsx: ['TSX', '#6aa5f0'], jsx: ['JSX', '#6ad7f0'],
  svelte: ['SV', '#ff7a50'], vue: ['VUE', '#5fd39a'], json: ['{}', '#b4a2ff'], md: ['MD', '#9bbdf1'], css: ['CSS', '#7f9cf5'], scss: ['SC', '#f07ab6'],
  html: ['<>', '#f08a6a'], go: ['GO', '#6fd6e6'], py: ['PY', '#7fb4f0'], rs: ['RS', '#f0a58a'], sql: ['SQL', '#c79bff'], sh: ['SH', '#7fd99a'],
  yml: ['YML', '#f472b6'], yaml: ['YML', '#f472b6'], toml: ['TML', '#a0a6b8'], env: ['ENV', '#7fd99a'], lock: ['LCK', '#7d8296'], txt: ['TXT', '#a0a6b8'],
  png: ['IMG', '#6fe3d0'], jpg: ['IMG', '#6fe3d0'], jpeg: ['IMG', '#6fe3d0'], gif: ['IMG', '#6fe3d0'], svg: ['SVG', '#6fe3d0'], webp: ['IMG', '#6fe3d0'], ico: ['ICO', '#6fe3d0'],
  dockerfile: ['DK', '#6aa5f0'], makefile: ['MK', '#a0a6b8'],
};
// Yellow is off-brand: JS gets a muted sand-free tone instead.
FT.js[1] = FT.mjs[1] = FT.cjs[1] = '#e0a07a';
export function fileIcon(name, dir = false, open = false) {
  if (dir) return `<span class="fi dir">${ic(open ? 'folderOpen' : 'folder')}</span>`;
  const n = String(name).toLowerCase();
  const ext = n.includes('.') ? n.split('.').pop() : n;
  const [label, color] = FT[ext] || FT[n] || [ext.slice(0, 3).toUpperCase() || '·', '#8a90a3'];
  return `<span class="fi" style="--fic:${color}">${esc(label)}</span>`;
}
export const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|ico|avif|bmp)$/i;

// ---------------------------------------------------------------- toasts + notification history
const notifs = [];
let unread = 0;
const notifListeners = new Set();
export const onNotify = (fn) => { notifListeners.add(fn); return () => notifListeners.delete(fn); };
export const notifications = () => ({ list: notifs, unread });
export function markRead() { unread = 0; notifs.forEach((n) => { n.read = true; }); notifListeners.forEach((f) => f()); }
export function clearNotifications() { notifs.length = 0; unread = 0; notifListeners.forEach((f) => f()); }
function remember(n) { notifs.unshift(n); if (notifs.length > 80) notifs.pop(); if (n.kind && n.kind !== '') unread++; notifListeners.forEach((f) => f()); }

const KIND_ICON = { ok: 'check', bad: 'alert', warn: 'alert', '': 'info' };
// toast(text, kind, ms, { agentHtml, action: { label, run }, title, remember: bool, onClick })
export function showToast(text, kind = '', ms = 4500, opts = {}) {
  const host = document.getElementById('toasts');
  while (host.children.length >= 5) host.firstElementChild.remove();
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.setAttribute('role', kind === 'bad' ? 'alert' : 'status');
  t.innerHTML = `${opts.iconHtml ? `<span class="t-lead">${opts.iconHtml}</span>` : `<span class="t-ic">${ic(KIND_ICON[kind] || 'info')}</span>`}
    <div class="t-body"><span class="toast-msg"></span>${opts.action ? `<button class="t-act">${esc(opts.action.label)}</button>` : ''}</div>
    <button class="icon t-x" title="Dismiss">${ic('x')}</button><i class="t-bar" style="animation-duration:${ms}ms"></i>`;
  t.querySelector('.toast-msg').textContent = text;
  let timer;
  const close = () => { clearTimeout(timer); if (!t.isConnected) return; t.classList.add('out'); setTimeout(() => t.remove(), 220); };
  const arm = (left) => { clearTimeout(timer); timer = setTimeout(close, left); };
  let started = Date.now(), left = ms;
  t.onmouseenter = () => { clearTimeout(timer); left -= Date.now() - started; };
  t.onmouseleave = () => { started = Date.now(); arm(Math.max(1200, left)); };
  t.querySelector('.t-x').onclick = close;
  if (opts.action) t.querySelector('.t-act').onclick = () => { close(); opts.action.run(); };
  host.append(t); arm(ms);
  if (opts.remember !== false) remember({ text, kind, at: Date.now(), action: opts.action, iconHtml: opts.iconHtml });
  return close;
}

// ---------------------------------------------------------------- menus
let openMenu = null;
export function closeMenu() { openMenu?.remove(); openMenu = null; }
// items: [{ label, icon, kbd, run, danger, disabled } | '-' | { header }]
export function menu(x, y, items) {
  closeMenu();
  const m = document.createElement('div');
  m.className = 'menu'; m.setAttribute('role', 'menu');
  m.innerHTML = items.map((it, i) => it === '-' ? '<hr>' : it.header ? `<div class="mh">${esc(it.header)}</div>`
    : `<button role="menuitem" data-i="${i}" class="${it.danger ? 'danger' : ''}" ${it.disabled ? 'disabled' : ''}>${it.icon ? ic(it.icon) : ''}<span>${esc(it.label)}</span>${it.kbd ? `<kbd>${esc(it.kbd)}</kbd>` : ''}</button>`).join('');
  document.body.append(m);
  const r = m.getBoundingClientRect();
  m.style.left = `${Math.min(x, innerWidth - r.width - 8)}px`;
  m.style.top = `${Math.min(y, innerHeight - r.height - 8)}px`;
  m.onclick = (e) => { const b = e.target.closest('[data-i]'); if (!b) return; closeMenu(); items[+b.dataset.i].run?.(); };
  m.onkeydown = (e) => {
    const bs = [...m.querySelectorAll('button:not(:disabled)')]; const i = bs.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length]?.focus(); }
    if (e.key === 'Escape') { e.stopPropagation(); closeMenu(); }
  };
  openMenu = m;
  requestAnimationFrame(() => m.querySelector('button:not(:disabled)')?.focus());
  return m;
}
document.addEventListener('pointerdown', (e) => { if (openMenu && !openMenu.contains(e.target)) closeMenu(); }, true);
window.addEventListener('blur', closeMenu);

// ---------------------------------------------------------------- modal dialogs
export function modal(html, onMount, { cls = '' } = {}) {
  const m = document.getElementById('modal');
  m.classList.remove('closing');
  m.innerHTML = `<div class="box ${cls}" role="dialog" aria-modal="true">${html}</div>`; m.hidden = false;
  const prevFocus = document.activeElement;
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    m.classList.add('closing');
    setTimeout(() => { if (m.classList.contains('closing')) { m.hidden = true; m.innerHTML = ''; m.classList.remove('closing'); } }, 140);
    try { prevFocus?.focus?.(); } catch {}
  };
  m.onclick = (e) => { if (e.target === m) close(); };
  m._close = close;
  onMount?.(m.firstElementChild, close);
  if (!m.firstElementChild.contains(document.activeElement)) m.firstElementChild.querySelector('input, textarea, button.primary, button')?.focus();
  return close;
}
export const closeModal = () => document.getElementById('modal')._close?.();
// A styled replacement for confirm(): resolves true or false.
export function confirmDialog(title, body = '', { ok = 'OK', cancel = 'Cancel', danger = false } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const close = modal(`<h3>${esc(title)}</h3>${body ? `<p class="confirm-text">${esc(body)}</p>` : ''}
      <div class="row"><button id="cfNo">${esc(cancel)}</button><button id="cfOk" class="${danger ? 'danger' : 'primary'}">${esc(ok)}</button></div>`, (box) => {
      const finish = (v) => { if (done) return; done = true; close(); resolve(v); };
      box.querySelector('#cfOk').onclick = () => finish(true);
      box.querySelector('#cfNo').onclick = () => finish(false);
      box.addEventListener('keydown', (e) => { if (e.key === 'Enter') finish(true); });
      setTimeout(() => box.querySelector('#cfOk').focus(), 0);
      const m = document.getElementById('modal');
      const prev = m._close; m._close = () => { finish(false); prev?.(); };
      m.onclick = (e) => { if (e.target === m) finish(false); };
    });
  });
}

// ---------------------------------------------------------------- empty states with a tiny pixel picture
const ART = {
  bot: ['0011100', '0100010', '1101011', '1000001', '1011101', '0100010', '0011100'],
  check: ['0000000', '0000001', '0000010', '1000100', '0101000', '0010000', '0000000'],
  rocket: ['0001000', '0011100', '0011100', '0111110', '0110110', '0100010', '0010100'],
  note: ['1111100', '1000110', '1011101', '1000001', '1011101', '1000001', '1111111'],
  search: ['0111000', '1000100', '1000100', '1000100', '0111000', '0000110', '0000011'],
};
export function emptyState(art, title, text, action = '') {
  const rows = ART[art] || ART.bot;
  const cells = rows.flatMap((r, y) => [...r].map((c, x) => (c === '1' ? `<rect x="${x}" y="${y}" width="1" height="1"/>` : ''))).join('');
  return `<div class="empty"><svg class="em-art" viewBox="-.5 -.5 8 8"><g fill="rgb(var(--acc))" opacity=".85">${cells}</g></svg><b>${esc(title)}</b><p>${esc(text)}</p>${action}</div>`;
}

// ---------------------------------------------------------------- splitters (drag to resize, double-click resets)
export function splitter(handle, { cssVar, min, max, initial, invert = false, axis = 'x', storeKey }) {
  const root = document.documentElement.style;
  const saved = Number(localStorage.getItem(storeKey));
  const apply = (v) => { root.setProperty(cssVar, `${Math.round(Math.min(max(), Math.max(min, v)))}px`); };
  if (saved) apply(saved); else apply(initial());
  handle.addEventListener('pointerdown', (e) => {
    e.preventDefault(); handle.setPointerCapture(e.pointerId); handle.classList.add('drag');
    document.body.classList.add(axis === 'x' ? 'resizing' : 'resizing-row');
    const start = axis === 'x' ? e.clientX : e.clientY;
    const startV = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(cssVar)) || initial();
    const move = (ev) => { const d = (axis === 'x' ? ev.clientX : ev.clientY) - start; apply(startV + (invert ? -d : d)); };
    const up = () => {
      handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); handle.classList.remove('drag');
      document.body.classList.remove('resizing', 'resizing-row');
      localStorage.setItem(storeKey, parseFloat(getComputedStyle(document.documentElement).getPropertyValue(cssVar)));
    };
    handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up);
  });
  handle.addEventListener('dblclick', () => { localStorage.removeItem(storeKey); apply(initial()); });
  addEventListener('resize', () => apply(parseFloat(getComputedStyle(document.documentElement).getPropertyValue(cssVar)) || initial()));
}

// ---------------------------------------------------------------- fuzzy matching with highlight
export function fuzzy(text, q) {
  if (!q) return { score: 1, html: esc(text) };
  const t = String(text), lower = t.toLowerCase(); q = q.toLowerCase();
  let k = 0, score = 0, last = -2; const hits = [];
  for (let i = 0; i < t.length && k < q.length; i++) {
    if (lower[i] === q[k]) {
      hits.push(i);
      score += i === last + 1 ? 6 : 1;            // consecutive letters
      if (i === 0 || /[\s/_.\-]/.test(t[i - 1])) score += 5; // word starts
      last = i; k++;
    }
  }
  if (k < q.length) return null;
  const sub = lower.indexOf(q); if (sub >= 0) score += 20 - Math.min(10, sub);
  score -= t.length * 0.02;
  let html = '', j = 0;
  for (let i = 0; i < t.length; i++) { const c = esc(t[i]); if (hits[j] === i) { html += `<mark>${c}</mark>`; j++; } else html += c; }
  return { score, html };
}

// ---------------------------------------------------------------- guided tour
export function tour(steps, { onDone } = {}) {
  let i = 0;
  const host = document.createElement('div'); host.id = 'tour';
  host.innerHTML = '<div class="hole"></div><div class="tip" role="dialog" aria-live="polite"></div>';
  document.body.append(host);
  const hole = host.querySelector('.hole'), tip = host.querySelector('.tip');
  const end = () => { host.remove(); removeEventListener('resize', draw); removeEventListener('keydown', key, true); onDone?.(); };
  const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); end(); } if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); next(); } if (e.key === 'ArrowLeft') { i = Math.max(0, i - 1); draw(); } };
  const next = () => { if (++i >= steps.length) end(); else draw(); };
  function draw() {
    const s = steps[i]; s.before?.();
    const el = typeof s.el === 'function' ? s.el() : document.querySelector(s.el);
    const r = el?.getBoundingClientRect() || { left: innerWidth / 2 - 100, top: innerHeight / 2 - 40, width: 200, height: 80 };
    const pad = 6;
    Object.assign(hole.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    tip.innerHTML = `<b>${esc(s.title)}</b><p>${esc(s.text)}</p><div class="tnav"><span class="tdots">${steps.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</span>
      <button class="ghost" data-t="skip">Skip</button><button class="primary" data-t="next">${i === steps.length - 1 ? 'Done' : 'Next'}</button></div>`;
    const tw = 320, th = tip.offsetHeight || 150;
    let x = r.left + r.width + 16, y = r.top;
    if (x + tw > innerWidth - 12) x = r.left - tw - 16;
    if (x < 12) { x = Math.min(innerWidth - tw - 12, Math.max(12, r.left)); y = r.top + r.height + 14; if (y + th > innerHeight - 12) y = r.top - th - 14; }
    Object.assign(tip.style, { left: `${x}px`, top: `${Math.max(12, Math.min(innerHeight - th - 12, y))}px` });
    tip.querySelector('[data-t=next]').onclick = next;
    tip.querySelector('[data-t=skip]').onclick = end;
    tip.querySelector('[data-t=next]').focus();
  }
  addEventListener('resize', draw); addEventListener('keydown', key, true);
  draw();
  return end;
}

// ---------------------------------------------------------------- pixel confetti
export function confetti({ x = innerWidth / 2, y = innerHeight / 3, count = 140 } = {}) {
  if (document.body.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas'); c.className = 'confetti';
  const dpr = devicePixelRatio || 1; c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  document.body.append(c);
  const ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
  const cols = ['#f4f3f1', '#c9c8c4', '#a9a9b1', '#8a8a92', '#f4f3f1', '#5fd4a0'];
  const parts = Array.from({ length: count }, () => {
    const a = Math.random() * Math.PI * 2, v = 4 + Math.random() * 9;
    return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6, s: 3 + Math.floor(Math.random() * 3) * 2, c: cols[Math.floor(Math.random() * cols.length)], life: 0 };
  });
  const t0 = performance.now();
  const frame = (t) => {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) { p.vy += 0.32; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; ctx.globalAlpha = Math.max(0, 1 - (t - t0) / 2200); ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s); }
    if (t - t0 < 2200) requestAnimationFrame(frame); else c.remove();
  };
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- the Podspace mark (for screens)
// An amoeba reaching out with one pseudopod, nucleus cut out. Single ink: it takes the text colour.
// The function keeps its old name so every screen that drew the pixel ZENRES mark now draws the pod.
export const MARK_PATH = 'M10 38C10 26 19.5 19 30 20.5C36.5 21.5 40 19.5 43 15C46.5 9.5 52 7 56 9.5C60 12 59.5 18 56 21.5C51.5 26 50 30 51 35.5C52.5 46 45 55.5 32 56C19 56.5 10 49.5 10 38ZM22 38.5a7 7 0 1 0 14 0a7 7 0 1 0-14 0Z';
export function pixelMark(cls = 'pixmark') {
  return `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true"><path fill-rule="evenodd" d="${MARK_PATH}"/></svg>`;
}
export const markSvg = (cls = 'mark') => pixelMark(cls);
