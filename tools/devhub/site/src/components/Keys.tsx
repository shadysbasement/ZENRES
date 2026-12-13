// The shortcuts as a little keyboard. It cycles through them on its own; hover or click a shortcut
// to show its keys, and the keys you press on your own keyboard light up too (nothing is intercepted).
import { useEffect, useRef, useState } from 'react'

const ROWS: [string, number][][] = [
  [['`', 1], ['1', 1], ['2', 1], ['3', 1], ['4', 1], ['5', 1], ['6', 1], ['7', 1], ['8', 1], ['9', 1], ['0', 1], ['⌫', 1.6]],
  [['Tab', 1.4], ['Q', 1], ['W', 1], ['E', 1], ['R', 1], ['T', 1], ['Y', 1], ['U', 1], ['I', 1], ['O', 1], ['P', 1], ['\\', 1.2]],
  [['Caps', 1.7], ['A', 1], ['S', 1], ['D', 1], ['F', 1], ['G', 1], ['H', 1], ['J', 1], ['K', 1], ['L', 1], ['Enter', 1.9]],
  [['Shift', 2.2], ['Z', 1], ['X', 1], ['C', 1], ['V', 1], ['B', 1], ['N', 1], ['M', 1], [',', 1], ['.', 1], ['Shift ', 2.4]],
  [['Ctrl', 1.5], ['Alt', 1.3], [' ', 6.2], ['Alt ', 1.3], ['Ctrl ', 1.5]],
]
const KEYS: Record<string, string[]> = {
  'Ctrl + Enter': ['Ctrl', 'Enter'], 'Ctrl + S': ['Ctrl', 'S'], 'Ctrl + P': ['Ctrl', 'P'], 'Ctrl + K': ['Ctrl', 'K'],
  'Ctrl + M': ['Ctrl', 'M'], 'Ctrl + `': ['Ctrl', '`'], 'Ctrl + W': ['Ctrl', 'W'], 'Right-click a file': [],
}
const fromEvent = (e: KeyboardEvent): string | null => {
  if (e.key === 'Control') return 'Ctrl'; if (e.key === 'Alt') return 'Alt'; if (e.key === 'Shift') return 'Shift'
  if (e.key === 'Enter') return 'Enter'; if (e.key === 'Tab') return 'Tab'; if (e.key === 'Backspace') return '⌫'; if (e.key === ' ') return ' '
  if (e.key === '`' || e.key === '~') return '`'
  return e.key.length === 1 ? e.key.toUpperCase() : null
}

export default function Keys({ shortcuts }: { shortcuts: [string, string][] }) {
  const [sel, setSel] = useState(0)
  const [held, setHeld] = useState<Set<string>>(new Set())
  const paused = useRef(false)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const id = window.setInterval(() => { if (!paused.current) setSel((s) => (s + 1) % (shortcuts.length - 1)) }, 2200)
    return () => clearInterval(id)
  }, [shortcuts.length])
  useEffect(() => {
    const down = (e: KeyboardEvent) => { const k = fromEvent(e); if (k) setHeld((h) => new Set(h).add(k)) }
    const up = (e: KeyboardEvent) => { const k = fromEvent(e); if (k) setHeld((h) => { const n = new Set(h); n.delete(k); return n }) }
    const clear = () => setHeld(new Set())
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', clear)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', clear) }
  }, [])

  const lit = new Set(held.size ? [...held] : KEYS[shortcuts[sel][0]] || [])
  const isLit = (k: string) => lit.has(k.trim())
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-center">
      <ul className="divide-y divide-line border-y border-line" onMouseLeave={() => { paused.current = false }}>
        {shortcuts.map(([k, d], i) => (
          <li key={k}>
            <button type="button" onMouseEnter={() => { paused.current = true; setSel(i) }} onFocus={() => { paused.current = true; setSel(i) }} onClick={() => setSel(i)}
              className={`flex w-full items-center gap-4 py-3 text-left text-sm transition ${i === sel && !held.size ? 'text-ink' : 'text-muted hover:text-ink'}`}>
              <kbd className={`shrink-0 transition ${i === sel && !held.size ? '!border-ink/60 !bg-ink !text-on-ink' : ''}`}>{k}</kbd>
              <span>{d}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="hidden select-none rounded-[14px] border border-line bg-deep p-3 sm:block" aria-hidden="true">
        <div className="flex flex-col gap-1.5">
          {ROWS.map((row, r) => (
            <div key={r} className="flex gap-1.5">
              {row.map(([k, w]) => (
                <span key={k + r} style={{ flex: w }}
                  className={`flex h-10 items-end rounded-[7px] border px-2 pb-1.5 font-mono text-[10.5px] transition-all duration-150 ${isLit(k)
                    ? 'translate-y-[2px] border-ink/70 bg-ink text-on-ink'
                    : 'border-line-strong border-b-[3px] bg-raised text-faint'}`}>{k.trim()}</span>
              ))}
            </div>
          ))}
        </div>
        <p className="mt-3 px-1 font-mono text-[10.5px] uppercase tracking-[0.14em] text-faint">Press keys on your keyboard too</p>
      </div>
    </div>
  )
}
