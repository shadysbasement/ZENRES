// Boot screen: the Podspace mark and wordmark fade in, and a thin line tracks real start-up progress.
// Plain script (no imports) placed right after the overlay, so it paints before app.js is parsed.
// app.js calls window.__bootStep(text, pct) for progress and window.__bootDone() when the UI is ready.
(() => {
  const root = document.getElementById('boot');
  if (!root) return;
  // Apply the saved theme and accent before anything paints, so there is no flash of the wrong theme.
  try {
    const pref = localStorage.getItem('theme') || 'dark';
    const saved = localStorage.getItem('themeLight');
    const light = pref === 'system' ? matchMedia('(prefers-color-scheme: light)').matches : saved != null ? saved === '1' : pref === 'light';
    document.body.classList.toggle('light', light);
    // Themed looks: paint their colours before anything else so the boot screen already wears them.
    const vars = pref !== 'system' && localStorage.getItem('themeVars');
    if (vars) {
      for (const [k, v] of Object.entries(JSON.parse(vars))) document.body.style.setProperty(k, v);
      document.body.classList.add('themed', `theme-${localStorage.getItem('themeId') || pref}`);
    }
    const accent = localStorage.getItem('accent');
    if (accent && accent !== 'ice') document.body.classList.add(`accent-${accent}`);
  } catch {}
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || localStorage.getItem('reduceMotion') === '1';
  const started = performance.now();
  // The Podspace mark fades in, the wordmark follows, and a thin line tracks progress.
  const art = root.querySelector('.boot-art');
  art.insertAdjacentHTML('afterbegin', `<svg class="boot-pod" viewBox="0 0 64 64" aria-hidden="true"><path fill-rule="evenodd" d="M10 38C10 26 19.5 19 30 20.5C36.5 21.5 40 19.5 43 15C46.5 9.5 52 7 56 9.5C60 12 59.5 18 56 21.5C51.5 26 50 30 51 35.5C52.5 46 45 55.5 32 56C19 56.5 10 49.5 10 38ZM22 38.5a7 7 0 1 0 14 0a7 7 0 1 0-14 0Z"/></svg><div class="boot-word">podspace</div>`);
  if (reduce) root.classList.add('still');

  const status = root.querySelector('.boot-status');
  const bar = root.querySelector('.boot-bar');
  const SEG = 60;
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
