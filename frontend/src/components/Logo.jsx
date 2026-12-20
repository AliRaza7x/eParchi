export function LogoMark({ size = 36, onDark = false }) {
  const badge = onDark ? 'url(#lg-light)' : 'url(#lg-dark)'
  const ink = onDark ? '#1D2D44' : '#FFFFFF'
  const fold = onDark ? '#9DB3CD' : '#3E5C76'
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" role="img" aria-label="eParchi logo">
      <defs>
        <linearGradient id="lg-dark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#26395A" />
          <stop offset="1" stopColor="#16243A" />
        </linearGradient>
        <linearGradient id="lg-light" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#C9D6E6" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill={badge} />
      <path d="M13 9h10l6 6v16a2 2 0 0 1-2 2H13a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2z" fill="none" stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      <path d="M23 9v4a2 2 0 0 0 2 2h4" fill={fold} stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      <path d="M14.5 24h2.5l2-4.5 3 8 2-3.5h2.5" fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export default function Logo({ onDark = false, size = 36 }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <LogoMark size={size} onDark={onDark} />
      <span className="brand-name" style={{ color: onDark ? '#FFFFFF' : '#0C1220' }}>
        <span style={{ color: onDark ? '#9DB3CD' : '#3E5C76' }}>e</span>Parchi
      </span>
    </span>
  )
}
