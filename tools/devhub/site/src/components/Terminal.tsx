// A terminal that types out a first run of Podspace when it scrolls into view: make the AppImage
// executable, start it, join the hub, open the repo. Illustrative output; replays on click.
import { useEffect, useRef, useState } from 'react'
import { FILE_NAME, HUB_HOST, VERSION } from '@/config'

type Line = { kind: 'cmd' | 'out' | 'ok'; text: string }
const SCRIPT: Line[] = [
  { kind: 'cmd', text: `chmod +x ${FILE_NAME}` },
  { kind: 'cmd', text: `./${FILE_NAME}` },
  { kind: 'out', text: `podspace ${VERSION} · starting` },
  { kind: 'ok', text: `joined ${HUB_HOST} as you` },
  { kind: 'ok', text: 'opened ~/code/zenres · project zenres · branch dev' },
  { kind: 'out', text: '3 teammates online · 2 agents running' },
  { kind: 'ok', text: 'your pod is ready' },
]

export default function Terminal() {
  const box = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState<{ i: number; chars: number }>({ i: -1, chars: 0 })
  const [run, setRun] = useState(0)

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) { setShown({ i: SCRIPT.length, chars: 0 }); return }
    let timer = 0, started = false
    const step = (i: number, chars: number) => {
      if (i >= SCRIPT.length) { setShown({ i, chars: 0 }); return }
      const line = SCRIPT[i]
      if (line.kind === 'cmd' && chars < line.text.length) {
        setShown({ i, chars: chars + 1 }); timer = window.setTimeout(() => step(i, chars + 1), 22 + Math.random() * 40)
      } else {
        setShown({ i: i + 1, chars: 0 }); timer = window.setTimeout(() => step(i + 1, 0), line.kind === 'cmd' ? 380 : 260)
      }
    }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !started) { started = true; setShown({ i: 0, chars: 0 }); timer = window.setTimeout(() => step(0, 0), 400) } }, { threshold: 0.4 })
    if (box.current) io.observe(box.current)
    return () => { io.disconnect(); clearTimeout(timer) }
  }, [run])

  const lines = SCRIPT.slice(0, Math.max(0, shown.i))
  const typing = shown.i >= 0 && shown.i < SCRIPT.length ? SCRIPT[shown.i] : null
  return (
    <div ref={box} data-no-pod className="overflow-hidden rounded-[10px] border border-line-strong bg-deep font-mono text-[12.5px] leading-6">
      <div className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-[11px] text-faint">
        <span className="flex gap-1.5"><i className="size-2.5 rounded-full bg-line-strong" /><i className="size-2.5 rounded-full bg-line-strong" /><i className="size-2.5 rounded-full bg-line-strong" /></span>
        <span className="ml-2">~/Downloads</span>
        <button type="button" onClick={() => setRun((r) => r + 1)} className="ml-auto rounded-[5px] px-1.5 text-faint transition hover:bg-raised-2 hover:text-ink">replay</button>
      </div>
      <div className="min-h-[214px] px-4 py-3">
        {lines.map((l, i) => <TLine key={i} l={l} text={l.text} />)}
        {typing && typing.kind === 'cmd' && <TLine l={typing} text={typing.text.slice(0, shown.chars)} caret />}
        {!typing && shown.i >= SCRIPT.length && <div className="text-ink"><span className="text-faint">$</span> <span className="caret" /></div>}
      </div>
    </div>
  )
}

function TLine({ l, text, caret = false }: { l: Line; text: string; caret?: boolean }) {
  if (l.kind === 'cmd') return <div className="truncate text-ink"><span className="text-faint">$</span> {text}{caret && <span className="caret" />}</div>
  return <div className={`truncate ${l.kind === 'ok' ? 'text-ink/80' : 'text-faint'}`}><span className={l.kind === 'ok' ? 'text-ok' : 'text-faint'}>{l.kind === 'ok' ? '✓' : '›'}</span> {text}</div>
}
