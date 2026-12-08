// Boot screen: the pixel ZENRES mark flies together block by block, the wordmark types itself in,
// a light sweep passes over it, and a segmented pixel bar tracks real start-up progress.
// Plain script (no imports) placed right after the overlay, so it paints before app.js is parsed.
// app.js calls window.__bootStep(text, pct) for progress and window.__bootDone() when the UI is ready.
(() => {
  const root = document.getElementById('boot');
  if (!root) return;
  // Apply the saved theme and accent before anything paints, so there is no flash of the wrong theme.
  try {
    const pref = localStorage.getItem('theme') || 'dark';
    const light = pref === 'light' || (pref === 'system' && matchMedia('(prefers-color-scheme: light)').matches);
    document.body.classList.toggle('light', light);
    const accent = localStorage.getItem('accent');
    if (accent && accent !== 'ice') document.body.classList.add(`accent-${accent}`);
  } catch {}
  const NS = 'http://www.w3.org/2000/svg';
  const started = performance.now();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || localStorage.getItem('reduceMotion') === '1';
  // Seeded random, so the fly-in looks the same every start.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  // The ZENRES mark on a 16 × 16 grid: two triangles split by a diagonal, the Dev Hub node in the cut.
  const G = 16, mark = [];
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const cx = ((x + 0.5) / G) * 100, cy = ((y + 0.5) / G) * 100;
    if (Math.abs(cx - 50) + Math.abs(cy - 50) <= 13) mark.push([x, y, 'a']);
    else if (cx + cy <= 80) mark.push([x, y, 'w']);
    else if (cx + cy >= 120) mark.push([x, y, 'g']);
  }
  // 5 × 7 pixel letters.
  const FONT = {
    Z: ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
    E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
    N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
    R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
    S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  };
  const word = [];
  [...'ZENRES'].forEach((ch, i) => FONT[ch].forEach((row, y) => [...row].forEach((bit, x) => bit === '1' && word.push([i * 6 + x, y]))));

  const svg = (w, h, cls) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', `0 0 ${w} ${h}`); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); return s; };
  const px = (parent, x, y, cls, delay, dx, dy) => {
    const r = document.createElementNS(NS, 'rect');
    r.setAttribute('x', x + 0.06); r.setAttribute('y', y + 0.06); r.setAttribute('width', 0.88); r.setAttribute('height', 0.88);
    r.setAttribute('class', `px ${cls}`);
    r.style.animationDelay = `${delay}ms`;
    r.style.setProperty('--dx', `${dx}px`); r.style.setProperty('--dy', `${dy}px`);
    parent.appendChild(r);
  };
  const m = svg(G, G, 'boot-mark');
  for (const [x, y, c] of mark) {
    // Each block starts scattered around the centre and converges; the blue node lands last.
    const ang = rnd() * Math.PI * 2, dist = 5 + rnd() * 9;
    px(m, x, y, c, reduce ? 0 : 60 + (x + y) * 26 + rnd() * 120 + (c === 'a' ? 560 : 0), Math.cos(ang) * dist, Math.sin(ang) * dist);
  }
  const w = svg(35, 7, 'boot-word');
  for (const [x, y] of word) px(w, x, y, 'w', reduce ? 0 : 900 + x * 20 + y * 6, 0, -2.5);
  root.querySelector('.boot-art').prepend(m, w);
  if (reduce) root.classList.add('still');

  const status = root.querySelector('.boot-status');
  const bar = root.querySelector('.boot-bar');
  const SEG = 22;
  for (let i = 0; i < SEG; i++) bar.appendChild(document.createElement('i'));
  const segs = [...bar.children];
  let pct = 6;
  const set = (p) => { pct = Math.max(pct, p); const lit = Math.round((pct / 100) * SEG); segs.forEach((s, i) => s.classList.toggle('on', i < lit)); };
  set(6);
  const creep = setInterval(() => set(Math.min(88, pct + (90 - pct) * 0.05)), 120);
  try { window.tide?.call('app:info').then((i) => { const v = document.getElementById('bootVer'); if (v && i?.version) v.textContent = `v${i.version}`; }).catch(() => {}); } catch {}
  window.__bootStep = (text, p) => { if (text) status.textContent = text; if (p) set(p); };
  window.__bootDone = () => {
    if (root.classList.contains('out')) return;
    clearInterval(creep); set(100); status.textContent = 'Ready';
    const wait = Math.max(0, (reduce ? 150 : 2200) - (performance.now() - started)); // let the logo finish drawing
    setTimeout(() => { root.classList.add('out'); setTimeout(() => root.remove(), 750); }, wait);
  };
  setTimeout(() => window.__bootDone(), 15000); // never trap anyone behind the splash
})();
