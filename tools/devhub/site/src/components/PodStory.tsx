// "How it works" as a scroll-driven story in halftone dots. The section is tall; the stage stays
// pinned while you scroll, and scroll progress drives the scene:
//   1. Reach out: your pod sends pseudopods to what the team is doing (files, memory, other agents).
//   2. Own space: a bud splits off into its own branch and worktree.
//   3. Ship: the bud rides up into the dev → production lane once a teammate approves.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import DotField, { pod, pseudopod, lerp, clamp01, ease, type Scene } from '@/components/DotField'

export type Step = { verb: string; body: string; icon: ReactNode }

export default function PodStory({ steps }: { steps: Step[] }) {
  const section = useRef<HTMLElement>(null)
  const progress = useRef(0)
  const [active, setActive] = useState(0)
  const [p, setP] = useState(0)

  useEffect(() => {
    let raf = 0
    const update = () => {
      raf = 0
      const el = section.current; if (!el) return
      const r = el.getBoundingClientRect()
      const span = Math.max(1, r.height - window.innerHeight)
      const v = clamp01(-r.top / span)
      progress.current = v; setP(v)
      setActive(v < 0.34 ? 0 : v < 0.67 ? 1 : 2)
    }
    const on = () => { if (!raf) raf = requestAnimationFrame(update) }
    update()
    window.addEventListener('scroll', on, { passive: true }); window.addEventListener('resize', on)
    return () => { window.removeEventListener('scroll', on); window.removeEventListener('resize', on); cancelAnimationFrame(raf) }
  }, [])

  const scene: Scene = ({ t, w, h, progress: pr }) => {
    const balls: number[] = [], holes: number[] = []
    const wide = w > h * 1.05
    const R = Math.min(w, h) * (wide ? 0.12 : 0.13)
    const C = { x: w * (wide ? 0.28 : 0.27), y: h * 0.55 }
    pod(balls, holes, C.x, C.y, R, t, 0)

    // 1. reach out
    const N = [{ x: w * 0.78, y: h * 0.2 }, { x: w * 0.86, y: h * 0.52 }, { x: w * 0.76, y: h * 0.84 }]
    const a = ease(pr / 0.28), aOut = 1 - ease((pr - 0.34) / 0.08)
    N.forEach((n, i) => {
      const nr = R * 0.32 * ease(pr / 0.18 - i * 0.25) * aOut
      if (nr > 1) pod(balls, holes, n.x + Math.sin(t * 0.4 + i) * 4, n.y + Math.cos(t * 0.5 + i) * 4, nr, t, i + 2, nr > R * 0.15)
      const len = a * aOut * 0.86
      if (len > 0.02) pseudopod(balls, C.x, C.y, n.x, n.y, R * 0.52, len, t + i)
    })

    // 2. a bud splits off into its own worktree
    const Wt = { x: w * 0.72, y: h * 0.55 }
    const b = ease((pr - 0.36) / 0.24)
    // 3. …and rides up into the production lane
    const c = ease((pr - 0.68) / 0.2)
    const laneY = h * 0.13
    let bx = lerp(C.x + R * 0.5, Wt.x, b), by = lerp(C.y, Wt.y, b)
    if (c > 0) { bx = lerp(Wt.x, Wt.x, c); by = lerp(Wt.y, laneY, c) }
    const merged = ease((pr - 0.86) / 0.08)
    const br = R * 0.62 * ease(b * 2.2) * (1 - merged * 0.75)
    if (b > 0.01) {
      if (b < 0.55) pseudopod(balls, C.x, C.y, bx, by, R * 0.7, 1 - b / 0.55, t)
      pod(balls, holes, bx, by, br, t * 1.2, 9, br > R * 0.2)
    }
    const laneOn = ease((pr - 0.62) / 0.12)
    if (laneOn > 0.01) {
      const x0 = w * (wide ? 0.42 : 0.12), x1 = w * 0.96, n = Math.round((x1 - x0) / (R * 0.3))
      for (let i = 0; i <= n; i++) {
        const x = lerp(x0, x1, i / n)
        if ((x - x0) / (x1 - x0) > laneOn) break
        const pulse = merged * Math.max(0, 1 - Math.abs(((t * 0.6) % 1.4) - (i / n) * 1.4) * 4)
        balls.push(x, laneY, R * (0.055 + 0.03 * merged + 0.05 * pulse))
      }
    }

    const L = (x: number, y: number, o: number) => ({ x, y, o: clamp01(o) })
    return {
      balls, holes,
      labels: [
        L(C.x, C.y + R * 1.3, 1),
        ...N.map((n, i) => L(n.x, n.y + R * 0.45, ease((pr - 0.04 - i * 0.05) / 0.08) * aOut)),
        L(Wt.x, Wt.y + R * 0.95, ease((pr - 0.42) / 0.1) * (1 - ease((pr - 0.7) / 0.06))),
        L(w * (wide ? 0.69 : 0.54), laneY + R * 0.45 + 6, ease((pr - 0.84) / 0.08)),
      ],
    }
  }

  return (
    <section ref={section} id="how" className="relative scroll-mt-14" style={{ height: '320vh' }}>
      <div className="sticky top-14 flex h-[calc(100svh-3.5rem)] flex-col overflow-hidden lg:flex-row">
        <div className="relative z-10 order-2 flex flex-col justify-center px-5 pb-8 lg:order-1 lg:w-[44%] lg:pl-[max(20px,calc((100vw-1152px)/2+20px))] lg:pr-10">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-faint">How it works</p>
          <h2 className="mt-4 font-display text-[clamp(1.8rem,3.6vw,3rem)] font-medium leading-[1.04] tracking-[-0.04em] text-ink">Every agent run is a pod. It does what a cell does.</h2>
          <ol className="relative mt-8 space-y-1 pl-6 lg:mt-10">
            <span className="absolute bottom-2 left-0 top-2 w-px bg-line-strong" aria-hidden />
            <span className="absolute left-0 top-2 w-px bg-ink transition-[height] duration-150" style={{ height: `calc(${p * 100}% - ${p * 16}px)` }} aria-hidden />
            {steps.map((s, i) => (
              <li key={s.verb} className={`transition-opacity duration-500 ${i === active ? 'opacity-100' : 'opacity-35'}`}>
                <div className="flex items-center gap-3 py-2">
                  <span className="font-mono text-xs text-faint">0{i + 1}</span>
                  <h3 className="font-display text-xl font-medium tracking-[-0.025em] text-ink">{s.verb}</h3>
                </div>
                <div className={`grid transition-[grid-template-rows] duration-500 ${i === active ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                  <p className="overflow-hidden pb-2 text-[15px] leading-relaxed text-muted">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <div className="relative order-1 h-[46%] min-h-0 lg:order-2 lg:h-auto lg:flex-1">
          <DotField scene={scene} progressRef={progress} interactive={false} pitch={8} className="absolute inset-0"
            labels={['your pod', 'auth.ts · juned has it open', 'team memory · 4 notes', "maya's agent · booking.js", 'teamide/you/claude-3f2a', 'dev → production · approved by juned']} />
          <p className="absolute bottom-4 right-5 hidden font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint lg:block">scroll</p>
        </div>
      </div>
    </section>
  )
}
