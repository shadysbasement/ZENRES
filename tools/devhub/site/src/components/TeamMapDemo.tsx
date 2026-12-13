// A small, live version of the app's Team Map: people, their agents, and the files those agents are
// writing. Nodes float on a spring layout; drag them, hover to trace who touches what. Messages fly
// between agents, and a file two agents are both writing pulses red (a collision).
import { useEffect, useRef, useState } from 'react'

type Kind = 'person' | 'agent' | 'file'
type N = { id: string; kind: Kind; label: string; color?: string; info: string; x: number; y: number; vx: number; vy: number; fixed?: boolean }
const NODES: Omit<N, 'x' | 'y' | 'vx' | 'vy'>[] = [
  { id: 'you', kind: 'person', label: 'you', color: '#a3b9d6', info: 'You, with one agent running and a helper it started.' },
  { id: 'juned', kind: 'person', label: 'juned', color: '#8fb8a8', info: 'Juned is editing auth.ts and running Codex.' },
  { id: 'maya', kind: 'person', label: 'maya', color: '#a8a3d1', info: "Maya's Antigravity agent is adding a lock to booking.js." },
  { id: 'sufyan', kind: 'person', label: 'sufyan', color: '#c99b9b', info: 'Sufyan is reviewing; he approves ships today.' },
  { id: 'a-you', kind: 'agent', label: 'claude', info: 'Your Claude Code run, on its own branch and worktree.' },
  { id: 'a-help', kind: 'agent', label: 'helper', info: 'A Codex helper your agent started for a parallel subtask.' },
  { id: 'a-juned', kind: 'agent', label: 'codex', info: "Juned's Codex run." },
  { id: 'a-maya', kind: 'agent', label: 'agy', info: "Maya's Antigravity run." },
  { id: 'f-pricing', kind: 'file', label: 'pricing.ts', info: 'pricing.ts: your agent is writing it.' },
  { id: 'f-test', kind: 'file', label: 'pricing.test.ts', info: 'pricing.test.ts: written by your helper.' },
  { id: 'f-booking', kind: 'file', label: 'booking.js', info: 'booking.js: two agents are writing it. Both get a collision warning and ask before editing.' },
  { id: 'f-auth', kind: 'file', label: 'auth.ts', info: 'auth.ts: Juned has it open; his agent reads it.' },
]
const EDGES: [string, string][] = [
  ['you', 'a-you'], ['a-you', 'a-help'], ['juned', 'a-juned'], ['maya', 'a-maya'],
  ['a-you', 'f-pricing'], ['a-help', 'f-test'], ['a-maya', 'f-booking'], ['a-juned', 'f-booking'], ['a-juned', 'f-auth'], ['juned', 'f-auth'], ['sufyan', 'a-maya'],
]
const MSGS: [string, string][] = [['a-you', 'a-help'], ['a-maya', 'a-juned'], ['a-help', 'a-you'], ['a-juned', 'a-maya']]
const COLLISION = 'f-booking'

export default function TeamMapDemo() {
  const host = useRef<HTMLDivElement>(null)
  const cv = useRef<HTMLCanvasElement>(null)
  const [info, setInfo] = useState('Drag anything. Hover a node to see who touches what.')

  useEffect(() => {
    const el = host.current!, canvas = cv.current!, ctx = canvas.getContext('2d')!
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let W = 0, H = 0, dpr = 1, placed = false
    const nodes: N[] = NODES.map((n, i) => ({ ...n, x: 0, y: 0, vx: 0, vy: 0, _i: i } as N))
    const byId = new Map(nodes.map((n) => [n.id, n]))
    const place = () => {
      nodes.forEach((n, i) => {
        const a = (i / nodes.length) * Math.PI * 2
        const r = n.kind === 'person' ? 0.38 : n.kind === 'agent' ? 0.22 : 0.3
        n.x = W / 2 + Math.cos(a) * W * r; n.y = H / 2 + Math.sin(a) * H * r
      })
    }
    const resize = () => {
      const r = el.getBoundingClientRect(); dpr = Math.min(devicePixelRatio || 1, 2)
      W = r.width; H = r.height
      canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (!placed && W > 50 && H > 50) { placed = true; place(); for (let i = 0; i < 300; i++) physics(0.016) }
    }
    const rad = (n: N) => (n.kind === 'person' ? 19 : n.kind === 'agent' ? 14 : 6)
    function physics(dt: number) {
      for (const a of nodes) for (const b of nodes) {
        if (a === b) continue
        const dx = a.x - b.x, dy = a.y - b.y, d2 = Math.max(dx * dx + dy * dy, 120), f = 52000 / d2
        a.vx += (dx / Math.sqrt(d2)) * f * dt; a.vy += (dy / Math.sqrt(d2)) * f * dt
      }
      for (const [s, t] of EDGES) {
        const a = byId.get(s)!, b = byId.get(t)!, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1
        const rest = a.kind === 'person' || b.kind === 'person' ? 112 : 128, k = (d - rest) * 2.4 * dt
        a.vx += (dx / d) * k; a.vy += (dy / d) * k; b.vx -= (dx / d) * k; b.vy -= (dy / d) * k
      }
      for (const n of nodes) {
        n.vx += (W / 2 - n.x) * 0.12 * dt; n.vy += (H / 2 - n.y) * 0.18 * dt
        if (n.fixed) { n.vx = 0; n.vy = 0; continue }
        n.vx *= 0.86; n.vy *= 0.86; n.x += n.vx; n.y += n.vy
        const m = rad(n) + 26; n.x = Math.max(m, Math.min(W - m, n.x)); n.y = Math.max(m, Math.min(H - m - 10, n.y))
      }
    }

    let hover: N | null = null, drag: N | null = null
    const hit = (x: number, y: number) => nodes.find((n) => Math.hypot(n.x - x, n.y - y) < rad(n) + 10) || null
    const pos = (e: PointerEvent) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
    const onMove = (e: PointerEvent) => {
      const [x, y] = pos(e)
      if (drag) { drag.x = x; drag.y = y; return }
      const h = hit(x, y); if (h !== hover) { hover = h; setInfo(h ? h.info : 'Drag anything. Hover a node to see who touches what.') }
      canvas.style.cursor = h ? 'grab' : 'default'
    }
    const onDown = (e: PointerEvent) => { const [x, y] = pos(e); const h = hit(x, y); if (h) { drag = h; h.fixed = true; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing' } }
    const onUp = () => { if (drag) drag.fixed = false; drag = null; canvas.style.cursor = hover ? 'grab' : 'default' }
    canvas.addEventListener('pointermove', onMove); canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointerup', onUp); canvas.addEventListener('pointerleave', () => { if (!drag) { hover = null; setInfo('Drag anything. Hover a node to see who touches what.') } })

    const linked = (n: N) => new Set(EDGES.filter(([a, b]) => a === n.id || b === n.id).flatMap(([a, b]) => [a, b]))
    let raf = 0, running = false, last = performance.now()
    const draw = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.04); last = now
      if (!reduced) physics(dt)
      ctx.clearRect(0, 0, W, H)
      const focus = hover || drag, near = focus ? linked(focus) : null
      // edges
      for (const [s, t] of EDGES) {
        const a = byId.get(s)!, b = byId.get(t)!, lit = !near || (near.has(s) && near.has(t) && (s === focus!.id || t === focus!.id))
        ctx.strokeStyle = lit ? (near ? 'rgba(244,243,241,.7)' : 'rgba(244,243,241,.18)') : 'rgba(244,243,241,.06)'
        ctx.lineWidth = 1; ctx.setLineDash(a.kind === 'agent' && b.kind === 'agent' ? [3, 4] : [])
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
      }
      ctx.setLineDash([])
      // messages flying between agents
      if (!reduced) MSGS.forEach(([s, t], i) => {
        const ph = ((now / 1000 + i * 1.3) % 3.2) / 1.1; if (ph > 1) return
        const a = byId.get(s)!, b = byId.get(t)!, e = ph * ph * (3 - 2 * ph)
        ctx.fillStyle = '#f4f3f1'; ctx.beginPath(); ctx.arc(a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e, 2.6, 0, Math.PI * 2); ctx.fill()
      })
      // nodes
      for (const n of nodes) {
        const dim = near && !near.has(n.id) ? 0.25 : 1
        ctx.globalAlpha = dim
        if (n.id === COLLISION) {
          const k = reduced ? 0.5 : (Math.sin(now / 260) + 1) / 2
          ctx.strokeStyle = `rgba(242,112,111,${0.25 + 0.5 * k})`; ctx.lineWidth = 1.5
          ctx.beginPath(); ctx.arc(n.x, n.y, 12 + 6 * k, 0, Math.PI * 2); ctx.stroke()
        }
        if (n.kind === 'person') {
          ctx.fillStyle = '#0a0a0a'; ctx.strokeStyle = n.color!; ctx.lineWidth = 1.5
          ctx.beginPath(); ctx.arc(n.x, n.y, 19, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
          ctx.fillStyle = n.color!; ctx.font = '600 13px "Geist Variable", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
          ctx.fillText(n.label[0].toUpperCase(), n.x, n.y + 0.5)
          ctx.fillStyle = 'rgba(244,243,241,.7)'; ctx.font = '500 11px "Geist Mono Variable", monospace'; ctx.fillText(n.label, n.x, n.y + 33)
        } else if (n.kind === 'agent') {
          ctx.fillStyle = '#f4f3f1'; roundRect(ctx, n.x - 13, n.y - 13, 26, 26, 7); ctx.fill()
          ctx.fillStyle = '#0a0a0a'; ctx.font = '600 11px "Geist Mono Variable", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
          ctx.fillText(n.label === 'helper' ? 'h' : n.label[0].toUpperCase(), n.x, n.y + 0.5)
          ctx.fillStyle = 'rgba(244,243,241,.55)'; ctx.font = '500 10.5px "Geist Mono Variable", monospace'; ctx.fillText(n.label, n.x, n.y + 26)
        } else {
          ctx.fillStyle = n.id === COLLISION ? '#f2706f' : 'rgba(244,243,241,.85)'; ctx.fillRect(n.x - 4, n.y - 4, 8, 8)
          ctx.fillStyle = n.id === COLLISION ? '#f2706f' : 'rgba(244,243,241,.6)'; ctx.font = '500 10.5px "Geist Mono Variable", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
          ctx.fillText(n.label, n.x, n.y + 17)
        }
        ctx.globalAlpha = 1
      }
      if (running && !reduced) raf = requestAnimationFrame(draw)
    }
    resize()
    const ro = new ResizeObserver(() => { resize(); if (reduced) draw(performance.now()) }); ro.observe(el)
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !running) { running = true; last = performance.now(); raf = requestAnimationFrame(draw) }
      else if (!e.isIntersecting) { running = false; cancelAnimationFrame(raf) }
    })
    io.observe(el)
    if (reduced) draw(performance.now())
    return () => { running = false; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect() }
  }, [])

  return (
    <div className="overflow-hidden rounded-[14px] border border-line bg-deep">
      <div className="flex items-center gap-3 border-b border-line px-4 py-2.5 font-mono text-[11px] text-faint">
        <span className="uppercase tracking-[0.14em] text-muted">Team map</span>
        <span className="hidden gap-4 sm:flex">
          <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-full border border-[#a3b9d6]" />person</span>
          <span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-[3px] bg-ink" />agent</span>
          <span className="inline-flex items-center gap-1.5"><i className="size-2 bg-ink/80" />file</span>
          <span className="inline-flex items-center gap-1.5"><i className="size-2 bg-bad" />two agents, one file</span>
        </span>
        <span className="ml-auto inline-flex items-center gap-1.5"><i className="size-1.5 rounded-full bg-ok" />live</span>
      </div>
      <div ref={host} className="relative h-[440px] sm:h-[500px]">
        <canvas ref={cv} className="absolute inset-0 size-full touch-none" aria-label="Interactive team map: people, their agents and the files the agents are writing" role="img" />
      </div>
      <p className="min-h-[44px] border-t border-line px-4 py-3 text-sm text-muted" aria-live="polite">{info}</p>
    </div>
  )
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath()
}
