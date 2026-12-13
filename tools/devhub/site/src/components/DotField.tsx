// A halftone dot field rendered in one WebGL2 fragment shader. Every cell of a fixed grid draws one
// off-white dot; its size comes from a metaball field (the pods), an optional mask texture (text), and
// a soft bulge under the cursor. Nuclei punch holes. Everything stays monochrome.
// A "scene" function decides, every frame, where the pods, holes and labels are.
import { useEffect, useRef, type CSSProperties } from 'react'

export type Pointer = { x: number; y: number; inside: boolean; moved: number }
export type SceneInput = { t: number; dt: number; w: number; h: number; pointer: Pointer; progress: number; reduced: boolean; clicks: { x: number; y: number; at: number }[] }
export type LabelPos = { x: number; y: number; o: number } // o = opacity 0..1
export type SceneOutput = { balls: number[]; holes: number[]; labels?: LabelPos[]; quiet?: [number, number, number, number] | null }
export type Scene = (s: SceneInput) => SceneOutput

const MAXB = 48, MAXH = 12

const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uDpr; uniform float uPitch; uniform float uBase;
uniform vec3 uB[${MAXB}]; uniform int uNB;
uniform vec3 uH[${MAXH}]; uniform int uNH;
uniform vec4 uPtr;            // x, y, strength, radius
uniform vec4 uQuiet;          // x0, y0, x1, y1 (device px, gl coords); x1 < x0 = none
uniform sampler2D uMask; uniform float uHasMask;
out vec4 o;
void main() {
  vec2 p = gl_FragCoord.xy;
  float pitch = uPitch * uDpr;
  vec2 cell = floor(p / pitch);
  vec2 c = (cell + 0.5) * pitch;
  float f = 0.0;
  for (int i = 0; i < ${MAXB}; i++) {
    if (i >= uNB) break;
    vec3 b = uB[i];
    vec2 d = c - b.xy;
    f += (b.z * b.z) / max(dot(d, d), 1.0);
  }
  float hole = 0.0;
  for (int i = 0; i < ${MAXH}; i++) {
    if (i >= uNH) break;
    vec3 h = uH[i];
    hole = max(hole, 1.0 - smoothstep(h.z * 0.8, h.z, length(c - h.xy)));
  }
  float body = smoothstep(0.8, 1.25, f);
  float halo = smoothstep(0.28, 0.8, f) * 0.42;
  float v = max(body * (1.0 - hole), halo * (1.0 - hole));
  if (uHasMask > 0.5) v = max(v, texture(uMask, vec2(c.x / uRes.x, 1.0 - c.y / uRes.y)).r);
  float pd = length(c - uPtr.xy);
  float bulge = exp(-(pd * pd) / (2.0 * uPtr.w * uPtr.w)) * uPtr.z;
  v = clamp(max(v, bulge * 0.5) + bulge * 0.25 * v, 0.0, 1.0);
  float r = mix(0.55 * uDpr, pitch * 0.47, v);
  float a = mix(uBase, 1.0, v);
  if (uQuiet.z > uQuiet.x) {
    vec2 q0 = uQuiet.xy, q1 = uQuiet.zw;
    vec2 e = max(max(q0 - c, c - q1), 0.0);
    float inQ = 1.0 - smoothstep(0.0, 60.0 * uDpr, length(e));
    float k = inQ * (1.0 - v);   // quiet the background dots behind text, never the pods
    a *= mix(1.0, 0.3, k); r *= mix(1.0, 0.75, k);
  }
  float d = length(p - c);
  float cov = clamp(r - d + 0.5, 0.0, 1.0) * a;
  o = vec4(vec3(0.957, 0.953, 0.945) * cov, cov);
}`

export default function DotField({
  scene, labels = [], pitch = 9, base = 0.16, mask, progressRef, className = '', style, interactive = true, ariaHidden = true,
}: {
  scene: Scene; labels?: string[]; pitch?: number; base?: number; mask?: (w: number, h: number) => HTMLCanvasElement | null
  progressRef?: { current: number }; className?: string; style?: CSSProperties; interactive?: boolean; ariaHidden?: boolean
}) {
  const host = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const chips = useRef<(HTMLSpanElement | null)[]>([])
  const sceneRef = useRef(scene); sceneRef.current = scene

  useEffect(() => {
    const el = host.current!, cv = canvas.current!
    const gl = cv.getContext('webgl2', { premultipliedAlpha: true, antialias: false, alpha: true })
    const hideAll = () => { cv.hidden = true; chips.current.forEach((c) => c && (c.hidden = true)) }
    if (!gl) { hideAll(); return }
    const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || ''); return s }
    let prog: WebGLProgram
    try {
      prog = gl.createProgram()!
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog)
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link')
    } catch { hideAll(); return }
    gl.useProgram(prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const U = (n: string) => gl.getUniformLocation(prog, n)
    const u = { res: U('uRes'), dpr: U('uDpr'), pitch: U('uPitch'), base: U('uBase'), b: U('uB'), nb: U('uNB'), h: U('uH'), nh: U('uNH'), ptr: U('uPtr'), quiet: U('uQuiet'), mask: U('uMask'), hasMask: U('uHasMask') }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    const tex = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]))
    let hasMask = 0

    let W = 0, H = 0, dpr = 1
    const resize = () => {
      const r = el.getBoundingClientRect()
      dpr = Math.min(window.devicePixelRatio || 1, 2); W = r.width; H = r.height
      cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr))
      gl.viewport(0, 0, cv.width, cv.height)
      if (mask) {
        const m = mask(W, H)
        if (m) { gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, m); hasMask = 1 }
      }
      if (reduced) draw(performance.now())
    }

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const pointer: Pointer = { x: -9999, y: -9999, inside: false, moved: -1e9 }
    const clicks: SceneInput['clicks'] = []
    let bulge = 0
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      pointer.x = e.clientX - r.left; pointer.y = e.clientY - r.top
      pointer.inside = pointer.x >= 0 && pointer.y >= 0 && pointer.x <= r.width && pointer.y <= r.height
      pointer.moved = performance.now()
    }
    const onDown = (e: PointerEvent) => {
      if (!interactive) return
      const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
      if (x < 0 || y < 0 || x > r.width || y > r.height) return
      if ((e.target as HTMLElement)?.closest?.('a,button,input,code,pre,[data-no-pod]')) return
      clicks.push({ x, y, at: performance.now() }); if (clicks.length > 8) clicks.shift()
    }
    if (interactive) { window.addEventListener('pointermove', onMove, { passive: true }); window.addEventListener('pointerdown', onDown, { passive: true }) }

    const B = new Float32Array(MAXB * 3), Hh = new Float32Array(MAXH * 3)
    let raf = 0, running = false, last = performance.now()
    const draw = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05); last = now
      const out = sceneRef.current({ t: reduced ? 6 : now / 1000, dt, w: W, h: H, pointer, progress: progressRef?.current ?? 0, reduced, clicks })
      const nb = Math.min(MAXB, Math.floor(out.balls.length / 3)), nh = Math.min(MAXH, Math.floor(out.holes.length / 3))
      for (let i = 0; i < nb; i++) { B[i * 3] = out.balls[i * 3] * dpr; B[i * 3 + 1] = (H - out.balls[i * 3 + 1]) * dpr; B[i * 3 + 2] = out.balls[i * 3 + 2] * dpr }
      for (let i = 0; i < nh; i++) { Hh[i * 3] = out.holes[i * 3] * dpr; Hh[i * 3 + 1] = (H - out.holes[i * 3 + 1]) * dpr; Hh[i * 3 + 2] = out.holes[i * 3 + 2] * dpr }
      const target = interactive && pointer.inside && !reduced && now - pointer.moved < 1800 ? 1 : 0
      bulge += (target - bulge) * Math.min(1, dt * 5)
      gl.uniform2f(u.res, cv.width, cv.height); gl.uniform1f(u.dpr, dpr); gl.uniform1f(u.pitch, pitch); gl.uniform1f(u.base, base)
      gl.uniform3fv(u.b, B); gl.uniform1i(u.nb, nb); gl.uniform3fv(u.h, Hh); gl.uniform1i(u.nh, nh)
      gl.uniform4f(u.ptr, pointer.x * dpr, (H - pointer.y) * dpr, bulge, 90 * dpr)
      const q = out.quiet
      if (q) gl.uniform4f(u.quiet, q[0] * dpr, (H - q[3]) * dpr, q[2] * dpr, (H - q[1]) * dpr); else gl.uniform4f(u.quiet, 1, 1, 0, 0)
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u.mask, 0); gl.uniform1f(u.hasMask, hasMask)
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3)
      out.labels?.forEach((l, i) => {
        const c = chips.current[i]; if (!c) return
        c.style.transform = `translate(${l.x}px, ${l.y}px) translate(-50%, 0)`; c.style.opacity = String(l.o)
      })
      if (running && !reduced) raf = requestAnimationFrame(draw)
    }
    resize()
    if (mask) document.fonts?.ready.then(() => resize()).catch(() => {}) // redraw the mask once the webfont is in
    const ro = new ResizeObserver(resize); ro.observe(el)
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(draw) }
      else if (!e.isIntersecting && running) { running = false; cancelAnimationFrame(raf) }
    })
    io.observe(el)
    if (reduced) draw(performance.now())
    return () => { running = false; cancelAnimationFrame(raf); io.disconnect(); ro.disconnect(); window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerdown', onDown) }
  }, [])

  return (
    <div ref={host} className={`pointer-events-none ${className}`} style={style} aria-hidden={ariaHidden}>
      <canvas ref={canvas} className="absolute inset-0 size-full" />
      {labels.map((t, i) => (
        <span key={t + i} ref={(e) => { chips.current[i] = e }}
          className="absolute left-0 top-0 whitespace-nowrap rounded-[5px] border border-line-strong bg-surface/85 px-1.5 py-px font-mono text-[10.5px] leading-4 text-muted opacity-0 will-change-transform">
          {t}
        </span>
      ))}
    </div>
  )
}

// Shared helpers for scenes.
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
export const ease = (x: number) => { const k = clamp01(x); return k * k * (3 - 2 * k) }

// One pod: a wobbling body of lobes, plus its nucleus as a hole. Pushes into the given arrays.
export function pod(balls: number[], holes: number[], x: number, y: number, R: number, t: number, seed = 0, nucleus = true) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.sin(t * 0.4 + i + seed) * 0.35
    const off = R * (0.32 + 0.08 * Math.sin(t * 0.9 + i * 1.7 + seed))
    balls.push(x + Math.cos(a) * off, y + Math.sin(a) * off, R * (0.42 + 0.05 * Math.sin(t * 1.1 + i * 2.3 + seed)))
  }
  if (nucleus) holes.push(x - R * 0.12 + Math.sin(t * 0.7 + seed) * R * 0.05, y + R * 0.08 + Math.cos(t * 0.6 + seed) * R * 0.05, R * 0.24)
}

// A pseudopod: a thinning chain of balls from (x,y) toward (tx,ty), `len` of the way, with a small bulb.
export function pseudopod(balls: number[], x: number, y: number, tx: number, ty: number, R: number, len: number, t: number) {
  const dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d
  const L = d * len
  const n = Math.max(3, Math.round(L / (R * 0.22)))
  for (let i = 1; i <= n; i++) {
    const s = i / n, sway = Math.sin(t * 1.6 - i * 0.7) * R * 0.05 * s
    const r = R * (0.24 - 0.1 * s) + (i === n ? R * 0.06 : 0)
    balls.push(x + ux * L * s - uy * sway, y + uy * L * s + ux * sway, r)
  }
}
