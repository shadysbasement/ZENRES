// Podspace lockup: the amoeba mark (body reaching out with one pseudopod, nucleus off-centre)
// and the lowercase wordmark in Geist. Single ink, with the nucleus cut out so the page shows through.
export const MARK_PATH =
  'M10 38C10 26 19.5 19 30 20.5C36.5 21.5 40 19.5 43 15C46.5 9.5 52 7 56 9.5C60 12 59.5 18 56 21.5C51.5 26 50 30 51 35.5C52.5 46 45 55.5 32 56C19 56.5 10 49.5 10 38Z'
const NUCLEUS_PATH = 'M22 38.5a7 7 0 1 0 14 0a7 7 0 1 0-14 0Z'

export function BrandMark({ size = 24, className = '', color = '#f4f3f1' }: { size?: number; className?: string; color?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={className} aria-hidden="true">
      <path d={`${MARK_PATH}${NUCLEUS_PATH}`} fill={color} fillRule="evenodd" />
    </svg>
  )
}

export default function Brand({ size = 26, className = '' }: { size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-ink ${className}`} aria-label="Podspace">
      <BrandMark size={size} />
      <span className="font-display font-semibold tracking-[-0.035em]" style={{ fontSize: size * 0.8, lineHeight: 1 }}>podspace</span>
    </span>
  )
}
