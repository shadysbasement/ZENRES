// Boot screen: a pixel-art ZENRES mark and wordmark that build themselves block by block while the
// editor bundle loads. Plain script (no imports) so it paints before app.js is parsed.
// app.js calls window.__bootStep(text) for progress and window.__bootDone() when the UI is ready.
(() => {
  const root = document.getElementById('boot');
  if (!root) return;
  const NS = 'http://www.w3.org/2000/svg';
  const started = performance.now();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || localStorage.getItem('reduceMotion') === '1';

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
  const px = (parent, x, y, cls, delay) => {
    const r = document.createElementNS(NS, 'rect');
    r.setAttribute('x', x + 0.06); r.setAttribute('y', y + 0.06); r.setAttribute('width', 0.88); r.setAttribute('height', 0.88);
    r.setAttribute('class', `px ${cls}`); r.style.animationDelay = `${delay}ms`;
    parent.appendChild(r);
  };
  const m = svg(G, G, 'boot-mark');
  for (const [x, y, c] of mark) px(m, x, y, c, reduce ? 0 : (x + y) * 34 + (c === 'a' ? 520 : 0));
  const w = svg(35, 7, 'boot-word');
  for (const [x, y] of word) px(w, x, y, 'w', reduce ? 0 : 640 + x * 22 + y * 8);
  root.querySelector('.boot-art').append(m, w);
  if (reduce) root.classList.add('still');

  const status = root.querySelector('.boot-status');
  const bar = root.querySelector('.boot-bar i');
  let pct = 8;
  const set = (p) => { pct = Math.max(pct, p); bar.style.transform = `scaleX(${pct / 100})`; };
  set(8);
  const creep = setInterval(() => set(Math.min(88, pct + (90 - pct) * 0.06)), 120);
  window.__bootStep = (text, p) => { if (text) status.textContent = text; if (p) set(p); };
  window.__bootDone = () => {
    if (root.classList.contains('out')) return;
    clearInterval(creep); set(100); status.textContent = 'Ready';
    const wait = Math.max(0, (reduce ? 200 : 2300) - (performance.now() - started)); // let the logo finish drawing
    setTimeout(() => { root.classList.add('out'); setTimeout(() => root.remove(), 650); }, wait);
  };
  setTimeout(() => window.__bootDone(), 15000); // never trap anyone behind the splash
})();
