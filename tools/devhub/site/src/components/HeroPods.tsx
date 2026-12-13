// The hero's living specimen, in halftone dots: your pod reaches a pseudopod toward the cursor,
// teammates' pods drift around the headline and pass messages, and a click buds off a helper agent
// that travels to where you clicked.
import { useRef, type RefObject } from 'react'
import DotField, { pod, pseudopod, lerp, clamp01, type Scene } from '@/components/DotField'

type Bud = { x: number; y: number; tx: number; ty: number; born: number }

export default function HeroPods({ quietRef, className = '' }: { quietRef: RefObject<HTMLElement | null>; className?: string }) {
  const st = useRef({ tip: { x: 0, y: 0, init: false }, buds: [] as Bud[], seen: 0, quiet: null as [number, number, number, number] | null, qAt: -1 })
  const hostRef = useRef<HTMLDivElement>(null)

  const scene: Scene = ({ t, dt, w, h, pointer, clicks, reduced }) => {
    const s = st.current, now = performance.now()
    const balls: number[] = [], holes: number[] = []
    const wide = w >= 900
    const R = wide ? Math.min(h * 0.1, 78) : Math.min(w * 0.12, 50)
    const C = wide ? { x: w * 0.9, y: h * 0.36 } : { x: w * 0.84, y: R * 1.5 }

    // your pod and its pseudopod
    pod(balls, holes, C.x, C.y, R, t, 0)
    const live = pointer.inside && now - pointer.moved < 2500 && !reduced
    const idleA = Math.PI * 0.5 + Math.sin(t * 0.3) * 0.45 // reach down, away from the headline
    const target = live ? pointer : { x: C.x + Math.cos(idleA) * R * 2.2, y: C.y + Math.sin(idleA) * R * 2.2 }
    if (!s.tip.init) { s.tip.x = target.x; s.tip.y = target.y; s.tip.init = true }
    const k = reduced ? 1 : 1 - Math.exp(-dt * (live ? 4 : 1.2))
    s.tip.x = lerp(s.tip.x, target.x, k); s.tip.y = lerp(s.tip.y, target.y, k)
    const dist = Math.hypot(s.tip.x - C.x, s.tip.y - C.y)
    const reach = Math.min(1, (R * 2.6) / Math.max(dist, 1))
    pseudopod(balls, C.x, C.y, s.tip.x, s.tip.y, R * 0.72, reach, t)

    // teammates' pods
    const mates = wide
      ? [{ x: w * 0.1 + Math.sin(t * 0.21) * 14, y: h * 0.3 + Math.cos(t * 0.17) * 12, r: R * 0.58 },
         { x: w * 0.15 + Math.cos(t * 0.18) * 12, y: h * 0.8 + Math.sin(t * 0.23) * 10, r: R * 0.44 },
         { x: w * 0.8 + Math.sin(t * 0.15 + 2) * 12, y: h * 0.86 + Math.cos(t * 0.2) * 8, r: R * 0.36 }]
      : [{ x: w * 0.13 + Math.sin(t * 0.21) * 8, y: R * 1.2 + Math.cos(t * 0.17) * 6, r: R * 0.55 }]
    mates.forEach((m, i) => pod(balls, holes, m.x, m.y, m.r, t * 1.1, i * 3 + 1))

    // a message every few seconds: a dot that travels from a teammate's pod to yours
    if (wide && !reduced) {
      const period = 4.2, ph = (t % period) / period, from = mates[Math.floor(t / period) % mates.length]
      if (ph < 0.7) { const e = ph / 0.7, ee = e * e * (3 - 2 * e); balls.push(lerp(from.x, C.x, ee), lerp(from.y, C.y, ee) - Math.sin(ee * Math.PI) * 40, R * 0.11) }
    }

    // clicks bud off helper agents that travel to the click and drift there for a while
    for (; s.seen < clicks.length; s.seen++) {
      const c = clicks[s.seen]
      s.buds.push({ x: C.x, y: C.y, tx: c.x, ty: c.y, born: c.at })
      if (s.buds.length > 3) s.buds.shift()
    }
    if (clicks.length < s.seen) s.seen = clicks.length
    let newest: { x: number; y: number; o: number } | null = null
    s.buds = s.buds.filter((b) => now - b.born < 9000)
    for (const b of s.buds) {
      const age = (now - b.born) / 1000
      const go = clamp01(age / 1.4), e = 1 - Math.pow(1 - go, 3)
      const x = lerp(b.x, b.tx, e) + Math.sin(t * 0.8 + b.born) * 6 * go
      const y = lerp(b.y, b.ty, e) + Math.cos(t * 0.7 + b.born) * 6 * go
      const life = age > 7.5 ? 1 - clamp01((age - 7.5) / 1.5) : 1
      const r = R * 0.38 * (0.35 + 0.65 * clamp01(age / 0.6)) * life
      if (go < 1) pseudopod(balls, C.x, C.y, x, y, R * 0.6, 1 - go, t) // the stalk it splits off from
      pod(balls, holes, x, y, r, t * 1.3, b.born % 7, r > R * 0.15)
      newest = { x, y: y + r * 1.25, o: life * clamp01(age / 0.8) }
    }

    // keep the dots behind the headline quiet
    if (now - s.qAt > 500 && quietRef.current && hostRef.current) {
      const q = quietRef.current.getBoundingClientRect(), hb = hostRef.current.getBoundingClientRect()
      s.quiet = [q.left - hb.left, q.top - hb.top, q.right - hb.left, q.bottom - hb.top]; s.qAt = now
    }
    const L = (x: number, y: number, o = 1) => ({ x, y, o })
    const labels = [
      wide ? L(C.x, C.y - R * 1.45 - 14) : L(C.x - R * 1.9, C.y - 8),
      ...(wide ? mates.map((m) => L(m.x, m.y + m.r * 1.3)) : [L(mates[0].x, mates[0].y + mates[0].r * 1.3), L(0, 0, 0), L(0, 0, 0)]),
      newest ? L(newest.x, newest.y, newest.o) : L(0, 0, 0),
    ]
    return { balls, holes, labels, quiet: s.quiet }
  }

  return (
    <div ref={hostRef} className={className}>
      <DotField scene={scene} className="absolute inset-0" labels={['your pod', 'juned', "maya's agent", 'sufyan', 'helper agent']} />
    </div>
  )
}
