// Teammates' cursors drifting around the hero, the way they do in a shared Podspace session.
// Each follows its own slow path, pauses, and now and then clicks (a ring). Purely decorative.
import { useEffect, useRef } from 'react'

const PEOPLE = [
  { name: 'juned', color: '#8fb8a8', path: (t: number) => [0.1 + 0.07 * Math.sin(t * 0.31), 0.6 + 0.2 * Math.sin(t * 0.23 + 1)] },
  { name: 'sufyan', color: '#c99b9b', path: (t: number) => [0.83 + 0.07 * Math.cos(t * 0.27 + 2), 0.72 + 0.14 * Math.sin(t * 0.19)] },
]

export default function Cursors({ className = '' }: { className?: string }) {
  const host = useRef<HTMLDivElement>(null)
  const els = useRef<(HTMLDivElement | null)[]>([])
  const rings = useRef<(HTMLSpanElement | null)[]>([])

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0, running = false
    const lastClick = PEOPLE.map(() => 0)
    const frame = (now: number) => {
      const el = host.current; if (!el) return
      const w = el.clientWidth, h = el.clientHeight, t = reduced ? 4 : now / 1000
      PEOPLE.forEach((p, i) => {
        const [fx, fy] = p.path(t + i * 7)
        const c = els.current[i]; if (c) c.style.transform = `translate(${fx * w}px, ${fy * h}px)`
        // a click every ~6 s, staggered
        if (!reduced && now - lastClick[i] > 6000 + i * 1700) {
          lastClick[i] = now
          const r = rings.current[i]; if (r) { r.classList.remove('ring-go'); void r.offsetWidth; r.classList.add('ring-go') }
        }
      })
      if (running && !reduced) raf = requestAnimationFrame(frame)
    }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !running) { running = true; raf = requestAnimationFrame(frame) }
      else if (!e.isIntersecting) { running = false; cancelAnimationFrame(raf) }
    })
    if (host.current) io.observe(host.current)
    if (reduced) requestAnimationFrame(frame)
    return () => { running = false; cancelAnimationFrame(raf); io.disconnect() }
  }, [])

  return (
    <div ref={host} className={`pointer-events-none ${className}`} aria-hidden="true">
      {PEOPLE.map((p, i) => (
        <div key={p.name} ref={(e) => { els.current[i] = e }} className="absolute left-0 top-0 will-change-transform">
          <span ref={(e) => { rings.current[i] = e }} className="cursor-ring absolute -left-3 -top-3 size-6 rounded-full border" style={{ borderColor: p.color }} />
          <svg width="16" height="18" viewBox="0 0 16 18" className="relative drop-shadow-[0_1px_1px_rgba(0,0,0,.6)]"><path d="M1 1l13 7.5-5.7 1.4L5.6 16z" fill={p.color} stroke="#0a0a0a" strokeWidth="1" strokeLinejoin="round" /></svg>
          <span className="absolute left-3.5 top-4 whitespace-nowrap rounded-[4px] px-1.5 py-px font-mono text-[10.5px] font-medium leading-4 text-[#0a0a0a]" style={{ background: p.color }}>{p.name}</span>
        </div>
      ))}
    </div>
  )
}
