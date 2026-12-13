// Preloader: the Podspace mark fills in, in halftone dots, rippling out from the nucleus as the page
// loads. When everything is ready, the nucleus opens up and you fall through it into the page.
// Plain script, loaded before the app bundle so it paints at once. Skipped for reduced motion.
(() => {
  const root = document.getElementById('pre');
  if (!root) return;
  const html = document.documentElement;
  const done = () => { html.classList.remove('pre-on'); root.remove(); };
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return done();

  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const count = root.querySelector('[data-count]');
  const seen = (() => { try { return sessionStorage.getItem('pre') === '1'; } catch { return false; } })();
  const MIN = seen ? 650 : 1700;           // never flash; first visit gets the full show
  const started = performance.now();

  // The mark, in its own 64×64 units (the same path as the logo), with the nucleus cut out.
  const body = new Path2D('M10 38C10 26 19.5 19 30 20.5C36.5 21.5 40 19.5 43 15C46.5 9.5 52 7 56 9.5C60 12 59.5 18 56 21.5C51.5 26 50 30 51 35.5C52.5 46 45 55.5 32 56C19 56.5 10 49.5 10 38Z');
  const NX = 29, NY = 38.5, NR = 7;

  let W = 0, H = 0, dpr = 1, P = 9, S = 1, OX = 0, OY = 0, bg = null, dots = [];
  const layout = () => {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    P = W < 640 ? 7 : 9;
    S = Math.min(W, H) * (W < 640 ? 0.62 : 0.44) / 50;   // the mark is ~50 units across
    OX = W / 2 - 34.75 * S; OY = H * 0.47 - 32 * S;      // centre the mark's box
    // Faint background grid, rendered once.
    bg = document.createElement('canvas'); bg.width = canvas.width; bg.height = canvas.height;
    const b = bg.getContext('2d'); b.scale(dpr, dpr); b.fillStyle = 'rgba(244,243,241,.13)'; b.beginPath();
    for (let y = P / 2; y < H; y += P) for (let x = P / 2; x < W; x += P) { b.moveTo(x + P * 0.12, y); b.arc(x, y, P * 0.12, 0, 6.2832); }
    b.fill();
    // Dots inside the mark, ordered by distance from the nucleus so they fill in as a ripple.
    dots = [];
    const maxD = 32;
    for (let y = P / 2; y < H; y += P) for (let x = P / 2; x < W; x += P) {
      const mx = (x - OX) / S, my = (y - OY) / S;
      if (mx < 8 || mx > 61 || my < 5 || my > 58) continue;
      const dn = Math.hypot(mx - NX, my - NY);
      if (dn < NR + 0.6 || !ctx.isPointInPath(body, mx, my)) continue;
      // How deep inside the outline this dot sits, so the rim reads lighter than the core.
      let edge = 1;
      for (const [ex, ey] of [[1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]]) if (!ctx.isPointInPath(body, mx + ex, my + ey)) edge = 0.62;
      if (dn < NR + 2) edge = Math.min(edge, 0.7);
      dots.push({ x, y, d: (dn - NR) / maxD + Math.random() * 0.12, e: edge });
    }
  };
  layout();
  let resized = 0; addEventListener('resize', () => { cancelAnimationFrame(resized); resized = requestAnimationFrame(layout); });

  const ptr = { x: -1e4, y: -1e4 };
  addEventListener('pointermove', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; }, { passive: true });

  // Progress follows real loading: the app mounting, fonts, then the window load event.
  let p = 0, cap = 0.35, exitAt = 0;
  const raise = (v) => { cap = Math.max(cap, v); };
  const mounted = () => document.getElementById('root')?.childElementCount > 0;
  const loaded = new Promise((r) => (document.readyState === 'complete' ? r() : addEventListener('load', r, { once: true })));
  loaded.then(() => raise(0.8));
  Promise.all([loaded, document.fonts?.ready]).then(() => {
    const wait = () => (mounted() ? raise(1) : setTimeout(wait, 50)); wait();
  });
  setTimeout(() => raise(1), 6000); // never trap anyone behind the splash

  const easeIn = (k) => k * k * k;
  const back = (k) => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
  const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

  const frame = (now) => {
    const t = (now - started) / 1000;
    if (mounted()) raise(0.6);
    // Time paces the fill, so even a cached load gets its moment.
    const timeCap = clamp((now - started) / MIN);
    const target = Math.min(cap, timeCap), gap = target - p;
    if (gap > 0) p += Math.max(gap * 0.12, Math.min(gap, 0.014)); // eases in, but never crawls at the end
    if (p >= 1 && !exitAt) {
      p = 1; exitAt = now;
      root.classList.add('out');
      setTimeout(() => html.classList.remove('pre-on'), 260); // the headline starts as the nucleus opens
      try { sessionStorage.setItem('pre', '1'); } catch {}
    }
    count.textContent = String(Math.round(p * 100)).padStart(3, '0');

    const x = exitAt ? clamp((now - exitAt) / 900) : 0;
    const cx = OX + NX * S, cy = OY + NY * S;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#0a0a0a'; ctx.fillRect(0, 0, W, H);
    // Falling through: everything zooms toward the nucleus as it opens.
    const z = 1 + easeIn(x) * 2.6;
    ctx.translate(cx, cy); ctx.scale(z, z); ctx.translate(-cx, -cy);
    ctx.drawImage(bg, 0, 0, W, H);
    ctx.fillStyle = '#f4f3f1'; ctx.beginPath();
    const R = P * 0.43, fill = p * 1.18;
    for (const o of dots) {
      const k = clamp((fill - o.d) / 0.16);
      if (k <= 0) continue;
      const wave = 0.86 + 0.14 * Math.sin(t * 3.2 - o.d * 14);
      const near = Math.max(0, 1 - Math.hypot(o.x - ptr.x, o.y - ptr.y) / 90);
      const r = R * back(k) * o.e * wave * (1 + near * 0.35);
      ctx.moveTo(o.x + r, o.y); ctx.arc(o.x, o.y, r, 0, 6.2832);
    }
    ctx.fill();
    // A faint ring marks the nucleus while it waits.
    ctx.strokeStyle = `rgba(244,243,241,${0.25 * (1 - x)})`; ctx.lineWidth = 1 / z;
    ctx.beginPath(); ctx.arc(cx, cy, NR * S * (0.98 + 0.03 * Math.sin(t * 2.4)), 0, 6.2832); ctx.stroke();
    // The nucleus opens and the page shows through.
    if (x > 0) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'destination-out';
      const far = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy));
      const k = x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
      ctx.beginPath(); ctx.arc(cx, cy, NR * S * z + (far - NR * S * z) * k + 1, 0, 6.2832); ctx.fill();
    }
    if (x >= 1) return done();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
})();
