// ZENRES Development Hub lockup: the ZENRES mark (two triangles, one diagonal cut)
// with a phosphor "hub" node in the cut, the Michroma wordmark and a DEV HUB tag.
export function BrandMark({ size = 22, className = '' }: { size?: number; className?: string }) {
  return (
    <svg viewBox="-2 -2 104 104" width={size} height={size} className={className} aria-hidden="true">
      <g strokeWidth={5} strokeLinejoin="round">
        <polygon points="2.5,2.5 76,2.5 2.5,76" fill="#F5F5F6" stroke="#F5F5F6" />
        <polygon points="97.5,24 97.5,97.5 24,97.5" fill="#8A8F98" stroke="#8A8F98" />
      </g>
      <rect x="41" y="41" width="18" height="18" rx="2" transform="rotate(45 50 50)" fill="#9BBDF1" />
    </svg>
  )
}

export default function Brand({ size = 22, tag = true, className = '' }: { size?: number; tag?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 text-[#F5F5F6] ${className}`} aria-label="ZENRES Development Hub">
      <BrandMark size={size} />
      <span className="font-mark tracking-[0.14em]" style={{ fontSize: size * 0.62 }}>ZENRES</span>
      {tag && <span className="rounded-[4px] border border-phosphor/40 px-1.5 py-px text-[10px] font-semibold uppercase tracking-[0.12em] text-phosphor">Dev Hub</span>}
    </span>
  )
}
