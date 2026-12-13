// The footer's sign-off: "podspace" drawn in halftone dots. Your cursor bulges the dots, and a small
// pod wanders across, merging into the letters as it passes.
import DotField, { pod, type Scene } from '@/components/DotField'

const mask = (w: number, h: number) => {
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h))
  const g = c.getContext('2d'); if (!g) return null
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height)
  const size = Math.min(w * 0.215, h * 0.82)
  g.font = `600 ${size}px "Geist Variable", ui-sans-serif, sans-serif`
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'
  g.fillStyle = '#fff'
  g.save(); g.translate(w / 2, h * 0.5 + size * 0.36); g.scale(1, 1)
  // tight tracking, like the wordmark
  const text = 'podspace', track = -size * 0.045
  const widths = [...text].map((ch) => g.measureText(ch).width)
  const total = widths.reduce((a, b) => a + b, 0) + track * (text.length - 1)
  let x = -total / 2
  g.textAlign = 'left'
  ;[...text].forEach((ch, i) => { g.fillText(ch, x, 0); x += widths[i] + track })
  g.restore()
  return c
}

const scene: Scene = ({ t, w, h }) => {
  const balls: number[] = [], holes: number[] = []
  const R = Math.min(h * 0.16, 40)
  const x = ((t * 26) % (w + R * 8)) - R * 4
  pod(balls, holes, x, h * 0.5 + Math.sin(t * 0.8) * h * 0.18, R, t, 4)
  return { balls, holes }
}

export default function FooterWord({ className = '' }: { className?: string }) {
  return <DotField scene={scene} mask={mask} pitch={7} base={0.1} className={className} />
}
