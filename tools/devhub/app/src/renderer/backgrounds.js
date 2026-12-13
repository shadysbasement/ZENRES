// Living backgrounds for the themed looks: one canvas behind the whole app, one scene per theme.
// Cheap on purpose: 30 frames a second at most, paused while the window is hidden or in the
// background, and a single still frame when motion is reduced or animation is switched off.

const TAU = Math.PI * 2;
const rand = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const grad = (ctx, x0, y0, x1, y1, stops) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
const radial = (ctx, x, y, r, stops) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; };
const offscreen = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
// A layer that never changes (sky gradients, vignettes, scanlines), painted once at a lower resolution:
// re-drawing it is one cheap copy instead of a full-screen gradient every frame.
const layer = (w, h, paint, k = 0.5) => { const c = offscreen(w * k, h * k), g = c.getContext('2d'); g.scale(k, k); paint(g, w, h); return c; };

// Each scene: setup(w, h, rnd) -> state, draw(ctx, state, t, dt, w, h, pointer).
const SCENES = {
  // The deep sea: light shafts swaying from the surface, plankton rising and glowing.
  abyss: {
    setup(w, h, rnd) {
      const n = Math.round(clamp((w * h) / 7000, 40, 320));
      const motes = Array.from({ length: n }, () => ({ x: rnd() * w, y: rnd() * h, r: 0.5 + rnd() ** 2 * 2.2, sp: 6 + rnd() * 22, ph: rnd() * TAU, tw: 0.6 + rnd() * 1.6, hue: rnd() < 0.8 ? 0 : 1 }));
      const rays = Array.from({ length: 6 }, (_, i) => ({ x: (i + 0.5 + (rnd() - 0.5) * 0.6) / 6, w: 0.05 + rnd() * 0.08, ph: rnd() * TAU, sp: 0.08 + rnd() * 0.1 }));
      const glow = offscreen(64, 64), g = glow.getContext('2d');
      g.fillStyle = radial(g, 32, 32, 32, [[0, 'rgba(140,255,240,1)'], [0.25, 'rgba(90,230,215,.45)'], [1, 'rgba(60,200,200,0)']]); g.fillRect(0, 0, 64, 64);
      const glow2 = offscreen(64, 64), g2 = glow2.getContext('2d');
      g2.fillStyle = radial(g2, 32, 32, 32, [[0, 'rgba(170,190,255,1)'], [0.25, 'rgba(120,140,255,.4)'], [1, 'rgba(110,120,255,0)']]); g2.fillRect(0, 0, 64, 64);
      const base = layer(w, h, (g) => { g.fillStyle = grad(g, 0, 0, 0, h, [[0, '#06344a'], [0.35, '#03192a'], [1, '#010810']]); g.fillRect(0, 0, w, h); });
      const over = layer(w, h, (g) => { g.fillStyle = radial(g, w / 2, h * 0.45, Math.max(w, h) * 0.75, [[0.5, 'rgba(1,8,14,0)'], [1, 'rgba(1,6,10,.7)']]); g.fillRect(0, 0, w, h); });
      return { motes, rays, glow, glow2, base, over };
    },
    draw(ctx, s, t, dt, w, h, p) {
      ctx.drawImage(s.base, 0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      for (const r of s.rays) {
        const sway = Math.sin(t * r.sp + r.ph) * w * 0.04, x = r.x * w + sway, top = r.w * w, a = 0.05 + 0.03 * Math.sin(t * r.sp * 1.7 + r.ph);
        ctx.fillStyle = grad(ctx, 0, 0, 0, h * 0.9, [[0, `rgba(120,220,235,${a})`], [1, 'rgba(120,220,235,0)']]);
        ctx.beginPath(); ctx.moveTo(x - top / 2, 0); ctx.lineTo(x + top / 2, 0); ctx.lineTo(x + top * 1.8 + sway * 2, h * 0.9); ctx.lineTo(x - top * 0.6 + sway * 2, h * 0.9); ctx.fill();
      }
      const px = (p.x / w - 0.5) * 14, py = (p.y / h - 0.5) * 10;
      for (const m of s.motes) {
        m.y -= m.sp * dt; m.x += Math.sin(t * 0.6 + m.ph) * 0.25;
        if (m.y < -10) { m.y = h + 10; m.x = Math.random() * w; }
        const a = clamp(0.35 + 0.65 * Math.sin(t * m.tw + m.ph)) * (0.5 + 0.5 * (m.y / h));
        const size = m.r * 7, d = m.r / 2.7;
        ctx.globalAlpha = a; ctx.drawImage(m.hue ? s.glow2 : s.glow, m.x + px * d - size / 2, m.y + py * d - size / 2, size, size);
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(s.over, 0, 0, w, h);
    },
  },

  // A petri dish under a microscope: amoeba-like pods drift, wobble and reach out; a lens reticle.
  petri: {
    setup(w, h, rnd) {
      const n = Math.round(clamp((w * h) / 140000, 5, 12));
      const cells = Array.from({ length: n }, () => ({ x: rnd() * w, y: rnd() * h, r: 44 + rnd() * 80, vx: (rnd() - 0.5) * 6, vy: (rnd() - 0.5) * 6, ph: rnd() * TAU,
        lobes: [2 + Math.floor(rnd() * 3), 3 + Math.floor(rnd() * 3), 5 + Math.floor(rnd() * 3)], nuc: rnd() * TAU, pod: rnd() * TAU, hue: rnd() }));
      const bugs = Array.from({ length: Math.round(n * 5) }, () => ({ x: rnd() * w, y: rnd() * h, a: rnd() * TAU, sp: 5 + rnd() * 12, l: 3 + rnd() * 5 }));
      const base = layer(w, h, (g) => { g.fillStyle = radial(g, w * 0.5, h * 0.48, Math.max(w, h) * 0.7, [[0, '#0e2a1c'], [0.55, '#071710'], [1, '#020604']]); g.fillRect(0, 0, w, h); });
      const over = layer(w, h, (g) => {
        const R = Math.min(w, h) * 0.46, cx = w / 2, cy = h / 2;
        g.strokeStyle = 'rgba(180,240,200,.07)'; g.lineWidth = 1;
        g.beginPath(); g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.stroke();
        g.beginPath();
        for (let i = -10; i <= 10; i++) { const d = (i / 10) * R, k = i % 5 ? 4 : 9; g.moveTo(cx + d, cy - k); g.lineTo(cx + d, cy + k); g.moveTo(cx - k, cy + d); g.lineTo(cx + k, cy + d); }
        g.stroke();
        g.fillStyle = radial(g, cx, cy, Math.hypot(w, h) * 0.55, [[0.62, 'rgba(2,6,4,0)'], [0.9, 'rgba(1,3,2,.75)'], [1, 'rgba(0,0,0,.92)']]); g.fillRect(0, 0, w, h);
      }, 0.75);
      return { cells, bugs, base, over };
    },
    draw(ctx, s, t, dt, w, h) {
      ctx.drawImage(s.base, 0, 0, w, h);
      // drifting rods
      ctx.strokeStyle = 'rgba(160,230,180,.18)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath();
      for (const b of s.bugs) {
        b.a += Math.sin(t * 0.7 + b.x) * dt * 0.6; b.x += Math.cos(b.a) * b.sp * dt; b.y += Math.sin(b.a) * b.sp * dt;
        if (b.x < -10) b.x = w + 10; if (b.x > w + 10) b.x = -10; if (b.y < -10) b.y = h + 10; if (b.y > h + 10) b.y = -10;
        ctx.moveTo(b.x - Math.cos(b.a) * b.l, b.y - Math.sin(b.a) * b.l); ctx.lineTo(b.x + Math.cos(b.a) * b.l, b.y + Math.sin(b.a) * b.l);
      }
      ctx.stroke();
      for (const c of s.cells) {
        c.x += c.vx * dt + Math.sin(t * 0.21 + c.ph) * 0.2; c.y += c.vy * dt + Math.cos(t * 0.17 + c.ph) * 0.2;
        const m = c.r * 1.6;
        if (c.x < -m) c.x = w + m; if (c.x > w + m) c.x = -m; if (c.y < -m) c.y = h + m; if (c.y > h + m) c.y = -m;
        const tint = c.hue < 0.7 ? '142,230,160' : c.hue < 0.88 ? '120,200,220' : '200,160,230';
        ctx.beginPath();
        for (let i = 0; i <= 64; i++) {
          const a = (i / 64) * TAU;
          let r = c.r * (1 + 0.08 * Math.sin(a * c.lobes[0] + t * 0.5 + c.ph) + 0.05 * Math.sin(a * c.lobes[1] - t * 0.7) + 0.03 * Math.sin(a * c.lobes[2] + t * 1.1));
          const reach = Math.cos(a - c.pod - Math.sin(t * 0.13 + c.ph) * 0.8);
          r *= 1 + 0.42 * Math.max(0, reach) ** 6 * (0.6 + 0.4 * Math.sin(t * 0.3 + c.ph));
          const x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.fillStyle = radial(ctx, c.x, c.y, c.r * 1.3, [[0, `rgba(${tint},.24)`], [1, `rgba(${tint},.08)`]]); ctx.fill();
        ctx.strokeStyle = `rgba(${tint},.6)`; ctx.lineWidth = 2; ctx.stroke();
        const nx = c.x + Math.cos(c.nuc + t * 0.1) * c.r * 0.28, ny = c.y + Math.sin(c.nuc + t * 0.1) * c.r * 0.28;
        ctx.beginPath(); ctx.arc(nx, ny, c.r * 0.24, 0, TAU); ctx.fillStyle = `rgba(${tint},.3)`; ctx.fill(); ctx.strokeStyle = `rgba(${tint},.5)`; ctx.stroke();
        ctx.fillStyle = `rgba(${tint},.35)`;
        for (let k = 0; k < 5; k++) { const a = c.ph * 3 + k * 1.7 + t * 0.05 * (k + 1), d = c.r * (0.45 + 0.1 * k); ctx.beginPath(); ctx.arc(c.x + Math.cos(a) * d * 0.7, c.y + Math.sin(a) * d * 0.7, 1.4, 0, TAU); ctx.fill(); }
      }
      // the lens: a reticle and a dark rim
      ctx.drawImage(s.over, 0, 0, w, h);
    },
  },

  // Deep space: three layers of twinkling stars with cursor parallax, nebula clouds, shooting stars.
  nebula: {
    setup(w, h, rnd) {
      const stars = Array.from({ length: Math.round(clamp((w * h) / 2200, 120, 900)) }, () => ({ x: rnd() * w, y: rnd() * h, z: rnd(), ph: rnd() * TAU, tw: 0.5 + rnd() * 2.5, c: rnd() }));
      const cloud = offscreen(w / 2, h / 2), g = cloud.getContext('2d');
      g.globalCompositeOperation = 'lighter';
      const blobs = [['150,70,230', 0.32], ['230,70,170', 0.24], ['70,110,240', 0.26], ['120,60,200', 0.2], ['240,110,200', 0.14], ['60,160,240', 0.12]];
      for (let i = 0; i < 14; i++) {
        const [c, a] = blobs[i % blobs.length], x = rnd() * cloud.width, y = (0.15 + rnd() * 0.7) * cloud.height, r = (0.18 + rnd() * 0.32) * cloud.width;
        g.fillStyle = radial(g, x, y, r, [[0, `rgba(${c},${a})`], [0.5, `rgba(${c},${a * 0.35})`], [1, `rgba(${c},0)`]]); g.fillRect(0, 0, cloud.width, cloud.height);
      }
      return { stars, cloud, shot: null, nextShot: 4 + rnd() * 6, rnd };
    },
    draw(ctx, s, t, dt, w, h, p) {
      ctx.fillStyle = '#07051a'; ctx.fillRect(0, 0, w, h);
      const dx = Math.sin(t * 0.02) * w * 0.03, dy = Math.cos(t * 0.017) * h * 0.03;
      ctx.globalAlpha = 0.85 + 0.15 * Math.sin(t * 0.1);
      ctx.drawImage(s.cloud, -w * 0.06 + dx, -h * 0.06 + dy, w * 1.12, h * 1.12);
      ctx.globalAlpha = 1;
      const px = (p.x / w - 0.5), py = (p.y / h - 0.5);
      for (const st of s.stars) {
        const depth = 0.2 + st.z * st.z, a = clamp((0.45 + 0.55 * Math.sin(t * st.tw + st.ph)) * (0.35 + 0.65 * st.z));
        const x = (st.x - px * 30 * depth + w) % w, y = (st.y - py * 22 * depth + h) % h, r = 0.4 + st.z * 1.3;
        ctx.fillStyle = st.c < 0.15 ? `rgba(255,190,230,${a})` : st.c < 0.3 ? `rgba(180,200,255,${a})` : `rgba(240,238,255,${a})`;
        ctx.fillRect(x - r / 2, y - r / 2, r, r);
        if (st.z > 0.93) { ctx.fillStyle = `rgba(220,215,255,${a * 0.25})`; ctx.fillRect(x - r * 2.5, y - 0.3, r * 5, 0.6); ctx.fillRect(x - 0.3, y - r * 2.5, 0.6, r * 5); }
      }
      s.nextShot -= dt;
      if (!s.shot && s.nextShot <= 0) { s.shot = { x: s.rnd() * w * 0.8 + w * 0.1, y: s.rnd() * h * 0.4, a: 0.35 + s.rnd() * 0.5, life: 0 }; s.nextShot = 6 + s.rnd() * 9; }
      if (s.shot) {
        const sh = s.shot; sh.life += dt;
        const k = sh.life / 0.9, x = sh.x + Math.cos(sh.a) * k * w * 0.35, y = sh.y + Math.sin(sh.a) * k * w * 0.35, len = 120;
        ctx.strokeStyle = grad(ctx, x, y, x - Math.cos(sh.a) * len, y - Math.sin(sh.a) * len, [[0, `rgba(255,240,255,${0.9 * (1 - k)})`], [1, 'rgba(255,240,255,0)']]);
        ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(sh.a) * len, y - Math.sin(sh.a) * len); ctx.stroke();
        if (k >= 1) s.shot = null;
      }
    },
  },

  // The Podspace dot field from the website: a grid of dots swelling with slow waves and the cursor.
  halftone: {
    setup(w, h, rnd) {
      const P = Math.max(7, Math.min(22, Math.round(Math.min(w, h) / 46))), pts = [];
      for (let y = P / 2; y < h + P; y += P) for (let x = P / 2; x < w + P; x += P) pts.push(x, y);
      const blobs = Array.from({ length: 4 }, () => ({ x: rnd(), y: rnd(), r: 0.18 + rnd() * 0.2, sx: 0.03 + rnd() * 0.05, sy: 0.03 + rnd() * 0.05, ph: rnd() * TAU }));
      return { P, pts, blobs, px: w / 2, py: h / 2 };
    },
    draw(ctx, s, t, dt, w, h, p) {
      ctx.fillStyle = '#08080a'; ctx.fillRect(0, 0, w, h);
      const k = 1 - Math.exp(-dt * 5); s.px += (p.x - s.px) * k; s.py += (p.y - s.py) * k;
      const B = s.blobs.map((b) => ({ x: (0.5 + 0.45 * Math.sin(t * b.sx * 6 + b.ph)) * w, y: (0.5 + 0.45 * Math.cos(t * b.sy * 6 + b.ph * 1.3)) * h, r2: (b.r * Math.max(w, h)) ** 2 }));
      const pr2 = (s.P * 9) ** 2, maxR = s.P * 0.3;
      // Small dots are drawn as squares (they look the same at that size and cost far less);
      // only the swollen ones are real circles. Three alpha levels, one fill each.
      const small = [[], [], []], big = [[], [], []];
      for (let i = 0; i < s.pts.length; i += 2) {
        const x = s.pts[i], y = s.pts[i + 1];
        let f = 0;
        for (const bl of B) { const d = (x - bl.x) ** 2 + (y - bl.y) ** 2; f += bl.r2 / (d + bl.r2); }
        const dp = (x - s.px) ** 2 + (y - s.py) ** 2; const bump = pr2 / (dp + pr2);
        const v = clamp((f - 0.9) * 0.55 + bump * 0.6);
        const r = 0.8 + v * maxR, j = v > 0.66 ? 2 : v > 0.33 ? 1 : 0;
        (r < 2.2 ? small : big)[j].push(x, y, r);
      }
      const alphas = [0.14, 0.24, 0.38];
      for (let j = 0; j < 3; j++) {
        ctx.fillStyle = `rgba(244,243,241,${alphas[j]})`;
        const sm = small[j]; for (let i = 0; i < sm.length; i += 3) { const r = sm[i + 2] * 0.9; ctx.fillRect(sm[i] - r, sm[i + 1] - r, r * 2, r * 2); }
        const bg = big[j]; if (!bg.length) continue;
        ctx.beginPath();
        for (let i = 0; i < bg.length; i += 3) { ctx.moveTo(bg[i] + bg[i + 2], bg[i + 1]); ctx.arc(bg[i], bg[i + 1], bg[i + 2], 0, TAU); }
        ctx.fill();
      }
    },
  },

  // Northern lights: ribbons of light rippling over a starry sky and a dark ridge.
  aurora: {
    setup(w, h, rnd) {
      const stars = Array.from({ length: Math.round(clamp((w * h) / 5000, 60, 360)) }, () => ({ x: rnd() * w, y: rnd() * h * 0.75, a: 0.2 + rnd() * 0.6, ph: rnd() * TAU }));
      const strip = (c1, c2) => { const c = offscreen(2, 256), g = c.getContext('2d'); g.fillStyle = grad(g, 0, 0, 0, 256, [[0, 'rgba(0,0,0,0)'], [0.55, c2], [0.85, c1], [1, 'rgba(0,0,0,0)']]); g.fillRect(0, 0, 2, 256); return c; };
      const ribbons = [
        { img: strip('rgba(110,231,183,.9)', 'rgba(60,200,170,.25)'), y: 0.3, A: 0.07, f: 1.6, s: 0.16, len: 0.42, ph: rnd() * TAU },
        { img: strip('rgba(125,211,252,.75)', 'rgba(110,150,240,.2)'), y: 0.24, A: 0.06, f: 2.3, s: 0.11, len: 0.34, ph: rnd() * TAU },
        { img: strip('rgba(192,132,252,.6)', 'rgba(150,90,240,.16)'), y: 0.36, A: 0.05, f: 1.2, s: 0.09, len: 0.3, ph: rnd() * TAU },
      ];
      const ridge = (base, amp, seed) => { const r = rand(seed), pts = []; let y = 0; for (let x = 0; x <= w + 40; x += 40) { y = y * 0.6 + (r() - 0.5) * amp; pts.push([x, h * base + y]); } return pts; };
      const far = ridge(0.8, 60, 7), near = ridge(0.88, 50, 13);
      const base = layer(w, h, (g) => { g.fillStyle = grad(g, 0, 0, 0, h, [[0, '#02050c'], [0.6, '#04121c'], [1, '#08202a']]); g.fillRect(0, 0, w, h); });
      const over = layer(w, h, (g) => {
        const fill = (pts, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (const [x, y] of pts) g.lineTo(x, y); g.lineTo(w + 40, h); g.fill(); };
        fill(far, '#041019'); fill(near, '#02080d');
      }, 0.75);
      return { stars, ribbons, base, over };
    },
    draw(ctx, s, t, dt, w, h) {
      ctx.drawImage(s.base, 0, 0, w, h);
      for (const st of s.stars) { ctx.fillStyle = `rgba(230,245,255,${st.a * (0.6 + 0.4 * Math.sin(t * 1.3 + st.ph))})`; ctx.fillRect(st.x, st.y, 1.2, 1.2); }
      ctx.globalCompositeOperation = 'lighter';
      const step = 14;
      for (const rb of s.ribbons) {
        for (let x = -step; x < w + step; x += step) {
          const u = x / w;
          const y = h * rb.y + Math.sin(u * TAU * rb.f + t * rb.s + rb.ph) * h * rb.A + Math.sin(u * TAU * rb.f * 2.7 - t * rb.s * 1.6) * h * rb.A * 0.4;
          const a = clamp(0.25 + 0.75 * Math.sin(u * TAU * 1.3 + t * rb.s * 2 + rb.ph) ** 2) * (0.75 + 0.25 * Math.sin(u * 40 + t * 2.2));
          ctx.globalAlpha = a * 0.55;
          ctx.drawImage(rb.img, x, y - h * rb.len, step + 1, h * rb.len * 1.15);
        }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(s.over, 0, 0, w, h);
    },
  },

  // Retro horizon: a striped sunset and a neon grid scrolling toward you.
  horizon: {
    setup(w, h, rnd) {
      const hy = h * 0.64;
      const base = layer(w, h, (g) => {
        g.fillStyle = grad(g, 0, 0, 0, hy, [[0, '#0b0414'], [0.6, '#24093a'], [1, '#4a1050']]); g.fillRect(0, 0, w, hy);
        g.fillStyle = grad(g, 0, hy, 0, h, [[0, '#1a0626'], [1, '#07020c']]); g.fillRect(0, hy, w, h - hy);
      });
      const band = layer(w, 70, (g) => { g.fillStyle = grad(g, 0, 0, 0, 70, [[0, 'rgba(255,110,199,0)'], [0.45, 'rgba(255,110,199,.35)'], [1, 'rgba(255,110,199,0)']]); g.fillRect(0, 0, w, 70); });
      return { base, band, stars: Array.from({ length: Math.round(clamp((w * h) / 9000, 40, 200)) }, () => ({ x: rnd() * w, y: rnd() * h * 0.55, a: 0.2 + rnd() * 0.6, ph: rnd() * TAU })) };
    },
    draw(ctx, s, t, dt, w, h) {
      const hy = h * 0.64;
      ctx.drawImage(s.base, 0, 0, w, h);
      for (const st of s.stars) { ctx.fillStyle = `rgba(255,230,250,${st.a * (0.6 + 0.4 * Math.sin(t * 1.1 + st.ph))})`; ctx.fillRect(st.x, st.y, 1.3, 1.3); }
      // the sun: pink to violet, with stripes that slide down
      const R = Math.min(w, h) * 0.2, cx = w / 2, cy = hy - R * 0.32;
      ctx.fillStyle = radial(ctx, cx, cy, R * 2.4, [[0, 'rgba(255,90,190,.35)'], [1, 'rgba(255,90,190,0)']]); ctx.fillRect(cx - R * 2.4, cy - R * 2.4, R * 4.8, R * 4.8);
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip();
      ctx.fillStyle = grad(ctx, 0, cy - R, 0, cy + R, [[0, '#ff7ad1'], [0.55, '#ff4fa3'], [1, '#8c5cff']]); ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      ctx.fillStyle = '#24093a';
      for (let i = 0; i < 7; i++) { const k = ((i + (t * 0.25) % 1) / 7), y = cy + k * R, gap = 1 + k * R * 0.09; ctx.fillRect(cx - R, y, R * 2, gap); }
      ctx.restore();
      // the ground grid
      ctx.save(); ctx.beginPath(); ctx.rect(0, hy, w, h - hy); ctx.clip();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = 'rgba(255,110,199,.55)'; ctx.beginPath();
      for (let i = -24; i <= 24; i++) { const xb = cx + i * w * 0.09; ctx.moveTo(cx + i * 6, hy); ctx.lineTo(xb, h); }
      ctx.stroke();
      const scroll = (t * 0.5) % 1;
      for (let i = 0; i < 18; i++) {
        const z = (i + 1 - scroll) / 18, y = hy + (h - hy) * z ** 2.4;
        ctx.strokeStyle = `rgba(255,110,199,${0.15 + 0.6 * z})`; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
      ctx.restore();
      ctx.drawImage(s.band, 0, hy - 30, w, 70);
    },
  },

  // A green CRT: a slow rain of glyphs, scanlines, glow and a dark rim.
  phosphor: {
    setup(w, h, rnd) {
      const size = 17, cols = Math.ceil(w / size), glyphs = 'ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉ0123456789<>/{}[]=+*#$%&';
      const drops = Array.from({ length: cols }, () => ({ y: rnd() * h, sp: 30 + rnd() * 70, on: rnd() < 0.45, len: 8 + Math.floor(rnd() * 16), seed: Math.floor(rnd() * 1e6) }));
      const lines = offscreen(4, 4), g = lines.getContext('2d'); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, 4, 1.4);
      // Every glyph pre-drawn twice (bright head, green trail): drawing from this sheet is far cheaper than fillText.
      const cell = size * 2, atlas = offscreen(glyphs.length * cell, cell * 2), a = atlas.getContext('2d');
      a.font = `600 ${(size - 1) * 2}px 'Geist Mono Variable', monospace`; a.textBaseline = 'top';
      [...glyphs].forEach((ch, i) => { a.fillStyle = '#c8ffd7'; a.fillText(ch, i * cell, 0); a.fillStyle = '#4ade80'; a.fillText(ch, i * cell, cell); });
      const base = layer(w, h, (g) => { g.fillStyle = radial(g, w / 2, h / 2, Math.max(w, h) * 0.7, [[0, '#06200c'], [1, '#010602']]); g.fillRect(0, 0, w, h); });
      const over = layer(w, h, (g) => {
        g.fillStyle = g.createPattern(lines, 'repeat'); g.fillRect(0, 0, w, h);
        g.fillStyle = radial(g, w / 2, h / 2, Math.hypot(w, h) * 0.6, [[0.55, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.75)']]); g.fillRect(0, 0, w, h);
      }, 1);
      const roll = layer(w, 160, (g) => { g.fillStyle = grad(g, 0, 0, 0, 160, [[0, 'rgba(120,255,160,0)'], [0.5, 'rgba(120,255,160,.035)'], [1, 'rgba(120,255,160,0)']]); g.fillRect(0, 0, w, 160); });
      return { size, drops, glyphs, rnd, atlas, cell, base, over, roll };
    },
    draw(ctx, s, t, dt, w, h) {
      ctx.drawImage(s.base, 0, 0, w, h);
      s.drops.forEach((d, i) => {
        if (!d.on) { if (s.rnd() < dt * 0.05) { d.on = true; d.y = -d.len * s.size; } return; }
        d.y += d.sp * dt;
        if (d.y - d.len * s.size > h) { d.on = s.rnd() < 0.5; d.y = -s.rnd() * h * 0.5; d.sp = 30 + s.rnd() * 70; }
        const head = Math.floor(d.y / s.size);
        for (let k = 0; k < d.len; k++) {
          const row = head - k; if (row < 0) continue;
          const gi = (row * 7 + d.seed + Math.floor(t * (k === 0 ? 6 : 0.5))) % s.glyphs.length;
          ctx.globalAlpha = k === 0 ? 0.95 : 0.62 * (1 - k / d.len);
          ctx.drawImage(s.atlas, gi * s.cell, k === 0 ? 0 : s.cell, s.cell, s.cell, i * s.size, row * s.size, s.size, s.size);
        }
      });
      ctx.globalAlpha = 1;
      ctx.drawImage(s.roll, 0, ((t * 40) % (h + 200)) - 180, w, 160);
      ctx.drawImage(s.over, 0, 0, w, h);
    },
  },

  // Embers: sparks rising off a warm glow at the bottom, flickering as they go.
  ember: {
    setup(w, h, rnd) {
      const make = () => ({ x: rnd() * w, y: h + rnd() * h, vx: (rnd() - 0.5) * 12, vy: -(25 + rnd() * 70), r: 0.8 + rnd() ** 2 * 2.8, ph: rnd() * TAU, hue: rnd(), life: 0.6 + rnd() * 0.4 });
      const sparks = Array.from({ length: Math.round(clamp((w * h) / 9000, 50, 260)) }, make);
      for (const s of sparks) s.y = rnd() * h;
      const base = layer(w, h, (g) => { g.fillStyle = grad(g, 0, 0, 0, h, [[0, '#0b0605'], [0.6, '#160806'], [1, '#2a0b05']]); g.fillRect(0, 0, w, h); });
      const glow = layer(w, h, (g) => { g.fillStyle = radial(g, w * 0.5, h * 1.08, Math.max(w, h) * 0.75, [[0, 'rgba(255,95,40,.36)'], [0.45, 'rgba(200,40,40,.13)'], [1, 'rgba(120,20,20,0)']]); g.fillRect(0, 0, w, h); });
      return { sparks, make, base, glow };
    },
    draw(ctx, s, t, dt, w, h) {
      ctx.drawImage(s.base, 0, 0, w, h);
      ctx.globalAlpha = 0.85 + 0.15 * Math.sin(t * 1.7) * Math.sin(t * 2.9);
      ctx.drawImage(s.glow, 0, 0, w, h); ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      for (const p of s.sparks) {
        const ox = p.x, oy = p.y;
        p.vx += Math.sin(t * 1.3 + p.ph) * 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.y < -20 || p.x < -20 || p.x > w + 20) Object.assign(p, s.make(), { y: h + 10 });
        const heat = clamp(p.y / h), a = clamp((0.4 + 0.6 * heat) * (0.7 + 0.3 * Math.sin(t * 9 + p.ph)));
        const c = p.hue < 0.6 ? `255,${120 + Math.round(40 * heat)},60` : p.hue < 0.9 ? '255,80,70' : '255,90,140';
        ctx.strokeStyle = `rgba(${c},${a})`; ctx.lineWidth = p.r * 1.6;
        ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(p.x - p.vx * dt * 2, p.y - p.vy * dt * 2.5); ctx.stroke();
        ctx.fillStyle = `rgba(${c},${a * 0.22})`; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 6, 0, TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    },
  },

  // Frost: soft icy light and snow drifting in a wind that follows the cursor.
  frost: {
    setup(w, h, rnd) {
      const flakes = Array.from({ length: Math.round(clamp((w * h) / 6000, 60, 380)) }, () => ({ x: rnd() * w, y: rnd() * h, z: rnd(), ph: rnd() * TAU, rot: rnd() * TAU }));
      const glow = offscreen(w / 3, h / 3), g = glow.getContext('2d');
      for (const [x, y, r, c] of [[0.2, 0.15, 0.5, '160,200,255'], [0.85, 0.3, 0.45, '200,180,255'], [0.5, 0.95, 0.6, '150,225,245']]) {
        g.fillStyle = radial(g, x * glow.width, y * glow.height, r * glow.width, [[0, `rgba(${c},.55)`], [1, `rgba(${c},0)`]]); g.fillRect(0, 0, glow.width, glow.height);
      }
      const base = layer(w, h, (g) => { g.fillStyle = grad(g, 0, 0, 0, h, [[0, '#f3f8fc'], [1, '#d6e5f1']]); g.fillRect(0, 0, w, h); });
      return { flakes, glow, base, wind: 0 };
    },
    draw(ctx, s, t, dt, w, h, p) {
      ctx.drawImage(s.base, 0, 0, w, h);
      ctx.drawImage(s.glow, Math.sin(t * 0.05) * 30 - 30, Math.cos(t * 0.04) * 20 - 20, w + 60, h + 40);
      s.wind += (((p.x / w) - 0.5) * 40 - s.wind) * (1 - Math.exp(-dt));
      for (const f of s.flakes) {
        const size = 1 + f.z * 3.4, sp = 12 + f.z * 38;
        f.y += sp * dt; f.x += (Math.sin(t * 0.8 + f.ph) * 10 + s.wind * (0.4 + f.z)) * dt; f.rot += dt * 0.3;
        if (f.y > h + 8) { f.y = -8; f.x = Math.random() * w; }
        if (f.x < -8) f.x = w + 8; if (f.x > w + 8) f.x = -8;
        const a = 0.45 + f.z * 0.5;
        if (f.z > 0.82) {
          ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.rot); ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = 1.1; ctx.beginPath();
          for (let k = 0; k < 6; k++) { const a2 = (k / 6) * TAU, c = Math.cos(a2), s2 = Math.sin(a2); ctx.moveTo(0, 0); ctx.lineTo(c * size * 1.6, s2 * size * 1.6); ctx.moveTo(c * size, s2 * size); ctx.lineTo(c * size + Math.cos(a2 + 0.7) * size * 0.5, s2 * size + Math.sin(a2 + 0.7) * size * 0.5); }
          ctx.stroke(); ctx.strokeStyle = `rgba(40,90,150,${a * 0.18})`; ctx.lineWidth = 2.6; ctx.stroke(); ctx.restore();
        } else {
          ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.beginPath(); ctx.arc(f.x, f.y, size * 0.6, 0, TAU); ctx.fill();
          ctx.strokeStyle = `rgba(60,100,160,${a * 0.14})`; ctx.lineWidth = 1; ctx.stroke();
        }
      }
    },
  },
};

export const SCENE_IDS = Object.keys(SCENES);
// Render scale per scene: soft scenes sit behind frosted glass, so fewer pixels look the same and
// cost a quarter as much. Crisp ones (dots, stars, glyphs) keep more.
const SCALE = { abyss: 0.5, petri: 0.55, nebula: 0.75, halftone: 0.75, aurora: 0.45, horizon: 0.6, phosphor: 0.7, ember: 0.55, frost: 0.6 };

// One still frame of a scene into a canvas: the theme picker's previews.
export function snapshot(id, canvas, t = 14) {
  const scene = SCENES[id]; if (!scene) return;
  const w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d');
  const s = scene.setup(w, h, rand(1234));
  scene.draw(ctx, s, t, 0.016, w, h, { x: w * 0.62, y: h * 0.45 });
}

// The live background behind the app.
export function createBackground(host) {
  const canvas = document.createElement('canvas');
  canvas.className = 'bg-scene';
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);
  const ctx = canvas.getContext('2d', { alpha: false });
  const pointer = { x: innerWidth / 2, y: innerHeight / 2 };
  let id = null, scene = null, state = null, animate = true, raf = 0, last = 0, t = 0, W = 0, H = 0, dpr = 1;
  // Governor: if frames take too long on this machine, draw fewer pixels (down to a floor).
  let quality = 1, slow = 0, fast = 0;

  const fit = () => {
    dpr = Math.min(1.5, devicePixelRatio || 1) * (SCALE[id] || 0.6) * quality;
    canvas.width = Math.max(1, Math.round(W * dpr)); canvas.height = Math.max(1, Math.round(H * dpr));
  };
  const size = () => {
    W = innerWidth; H = innerHeight; fit();
    if (scene) state = scene.setup(W, H, rand(4242));
  };
  const paint = (dt) => {
    if (!scene) return;
    const t0 = performance.now();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    scene.draw(ctx, state, t, dt, W, H, pointer);
    const ms = performance.now() - t0;
    if (ms > 9) { fast = 0; if (++slow > 20 && quality > 0.5) { quality = Math.max(0.5, quality * 0.8); slow = 0; fit(); } }
    else if (ms < 3 && quality < 1) { slow = 0; if (++fast > 90) { quality = Math.min(1, quality * 1.15); fast = 0; fit(); } }
    else slow = Math.max(0, slow - 1);
  };
  const paused = () => document.hidden || document.body.classList.contains('idle');
  const loop = (now) => {
    raf = 0;
    if (!scene || !animate) return;
    if (!paused()) {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 30;
      if (now - last >= 32) { last = now; t += dt; paint(dt); }
    } else last = 0;
    raf = requestAnimationFrame(loop);
  };
  const kick = () => { if (!raf && scene && animate) raf = requestAnimationFrame(loop); };

  let resizeTimer = 0;
  addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (scene) { size(); paint(0.016); } }, 120); });
  addEventListener('pointermove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });
  document.addEventListener('visibilitychange', kick);
  addEventListener('focus', kick);

  return {
    set(nextId, { animated = true } = {}) {
      animate = animated;
      if (nextId !== id) {
        id = nextId; scene = SCENES[id] || null;
        canvas.hidden = !scene;
        if (scene) { t = 12; quality = 1; slow = fast = 0; size(); }
        else state = null;
      }
      if (scene) { paint(0.016); last = 0; kick(); }
      else { cancelAnimationFrame(raf); raf = 0; }
    },
  };
}
