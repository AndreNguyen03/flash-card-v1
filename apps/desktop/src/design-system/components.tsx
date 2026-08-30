import React from 'react'

// ─── Primitive tokens (inline to avoid cross-package import in build) ─
const t = {
  radiusCard: '16px',
  radiusBtn: '8px',
  radiusLg: '12px',
  shadowSm: '0 1px 3px rgba(0,0,0,0.12), 0 0 0 1px rgba(255,255,255,0.04)',
  shadowMd: '0 4px 24px rgba(0,0,0,0.16), 0 0 0 1px rgba(255,255,255,0.06)',
  shadowLg: '0 8px 32px rgba(0,0,0,0.28), 0 0 0 1px rgba(255,255,255,0.06)',
}

// ─── Button ──────────────────────────────────────────────────────────
// Calm, premium — no rainbow. Primary = indigo, ghost = elevated, danger = muted red.
type BtnVariant = 'primary' | 'ghost' | 'subtle' | 'danger' | 'accent-ghost'
type BtnSize = 'sm' | 'md' | 'lg'

export function Button({
  variant = 'primary',
  size = 'md',
  children,
  className = '',
  style,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: BtnSize }) {
  const base = 'inline-flex items-center justify-center font-medium transition-all duration-100 select-none focus-visible:outline-none disabled:opacity-40'
  const sizes: Record<BtnSize, string> = {
    sm: 'px-3 py-1.5 text-xs rounded-lg', // 12px text, 8px radius
    md: 'px-4 py-2.5 text-sm rounded-lg', // 14px text, 8px radius
    lg: 'px-5 py-3 text-sm rounded-xl',   // 14px text, 12px radius
  }
  const variants: Record<BtnVariant, React.CSSProperties> = {
    primary:      { background: 'rgb(var(--fl-accent))', color: '#fff' },
    'accent-ghost': { background: 'rgb(var(--fl-accent) / 0.12)', color: 'rgb(var(--fl-accent))' },
    ghost:        { background: 'rgb(var(--fl-elev))', color: 'rgb(var(--fl-t1))', border: '1px solid rgb(var(--fl-border) / 0.08)' },
    subtle:       { background: 'transparent', color: 'rgb(var(--fl-t2))' },
    danger:       { background: 'rgba(239,68,68,0.10)', color: '#F87171' },
  }
  return (
    <button
      className={`${base} ${sizes[size]} ${className}`}
      style={{ ...variants[variant], borderRadius: size === 'lg' ? t.radiusLg : t.radiusBtn, ...style }}
      onMouseEnter={(e) => {
        if (variant === 'primary') (e.currentTarget as HTMLElement).style.filter = 'brightness(1.08)'
        if (variant === 'accent-ghost') (e.currentTarget as HTMLElement).style.background = 'rgb(var(--fl-accent) / 0.18)'
        if (variant === 'danger') (e.currentTarget as HTMLElement).style.background = 'rgba(239,68,68,0.16)'
        props.onMouseEnter?.(e as never)
      }}
      onMouseLeave={(e) => {
        if (variant === 'primary') (e.currentTarget as HTMLElement).style.filter = ''
        if (variant === 'accent-ghost') (e.currentTarget as HTMLElement).style.background = 'rgb(var(--fl-accent) / 0.12)'
        if (variant === 'danger') (e.currentTarget as HTMLElement).style.background = 'rgba(239,68,68,0.10)'
        props.onMouseLeave?.(e as never)
      }}
      {...props}
    >
      {children}
    </button>
  )
}

// ─── Card — premium physical card ──────────────────────────────────
export function Card({
  children, className = '', elevated = false, hover = false, ...props
}: React.HTMLAttributes<HTMLDivElement> & { elevated?: boolean; hover?: boolean }) {
  return (
    <div
      className={`transition-all duration-100 ${className}`}
      style={{
        background: elevated ? 'rgb(var(--fl-elev))' : 'rgb(var(--fl-surface))',
        border: '1px solid rgb(var(--fl-border) / 0.08)',
        borderRadius: t.radiusCard,
        boxShadow: elevated ? t.shadowLg : t.shadowMd,
        ...(hover ? {} : {}),
      }}
      onMouseEnter={hover ? (e) => { (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--fl-border) / 0.14)'; props.onMouseEnter?.(e as never) } : props.onMouseEnter}
      onMouseLeave={hover ? (e) => { (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--fl-border) / 0.08)'; props.onMouseLeave?.(e as never) } : props.onMouseLeave}
      {...props}
    >
      {children}
    </div>
  )
}

// ─── Flashcard Container — spec exact ───────────────────────────────
// Rounded 16, soft border 0.08, soft shadow md, comfortable padding 40/48, whitespace breathes.
export function FlashcardShell({
  children, revealed = false, flipState = 'idle', onFlip, onTransitionEnd,
}: {
  children: React.ReactNode
  revealed?: boolean
  flipState?: 'idle' | 'squishing' | 'expanding'
  onFlip?: () => void
  onTransitionEnd?: () => void
}) {
  return (
    <div
      onClick={onFlip}
      onTransitionEnd={onTransitionEnd}
      className="flex-1 mb-6 cursor-pointer select-none flex flex-col items-center justify-center px-10 py-12 relative"
      style={{
        background: revealed ? 'rgb(var(--fl-elev))' : 'rgb(var(--fl-surface))',
        border: '1px solid rgb(var(--fl-border) / 0.08)',
        borderRadius: '16px',
        boxShadow: '0 4px 24px rgba(0,0,0,0.16)',
        transform: `scaleX(${flipState === 'squishing' ? 0 : 1})`,
        transition: `transform ${flipState === 'squishing' ? '0.15s ease-in' : '0.15s ease-out'}, background 0.15s, border-color 0.1s`,
      }}
    >
      {children}
    </div>
  )
}

// Calm rating buttons — subtle, not bright red/green dashboard
const RATING_STYLE = {
  again: { bg: 'rgba(239,68,68,0.08)', hover: 'rgba(239,68,68,0.13)', text: '#F87171' },
  hard:  { bg: 'rgba(245,158,11,0.08)', hover: 'rgba(245,158,11,0.13)', text: '#FBBF24' },
  good:  { bg: 'rgba(99,102,241,0.10)',  hover: 'rgba(99,102,241,0.16)', text: '#818CF8' },
  easy:  { bg: 'rgba(52,211,153,0.08)',  hover: 'rgba(52,211,153,0.13)', text: '#34D399' },
} as const

export function RatingBar({
  onRate,
}: {
  onRate: (v: 'again' | 'hard' | 'good' | 'easy') => void
}) {
  return (
    <div className="grid grid-cols-4 gap-3 shrink-0">
      {(Object.entries(RATING_STYLE) as [keyof typeof RATING_STYLE, typeof RATING_STYLE[keyof typeof RATING_STYLE]][]).map(
        ([value, { bg, hover, text }]) => (
          <button
            key={value}
            onClick={() => onRate(value)}
            className="py-3 rounded-xl text-sm font-medium transition-all duration-100 capitalize"
            style={{ background: bg, color: text, borderRadius: '12px' }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = hover }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = bg }}
            aria-label={`Rate ${value}`}
          >
            {value}
            <span className="ml-1.5 text-[10px] opacity-60 hidden sm:inline">{value === 'again' ? '1' : value === 'hard' ? '2' : value === 'good' ? '3' : '4'}</span>
          </button>
        ),
      )}
    </div>
  )
}

// ─── Topic icon helper ─────────────────────────────────────────────
const ICON_MAP: Record<string, string> = {
  java: '☕', 'spring boot': '🍃', spring: '🍃', kafka: '⚡', sql: '🗄', database: '🗄',
  ai: '🤖', ml: '🤖', python: '🐍', javascript: '◐', typescript: '◐', react: '⚛',
  go: '🐹', rust: '🦀', docker: '🐳', kubernetes: '☸', aws: '☁',
}
export function topicIcon(name: string): string {
  const k = name.toLowerCase().trim()
  if (ICON_MAP[k]) return ICON_MAP[k]
  for (const [key, icon] of Object.entries(ICON_MAP)) if (k.includes(key)) return icon
  return '◍'
}

// ─── StatCard — minimal dashboard ──────────────────────────────────
export function StatCard({
  label, value, to, accentColor, sublabel, onClick,
}: {
  label: string; value: string | number; to?: string; accentColor?: string; sublabel?: string; onClick?: () => void
}) {
  const inner = (
    <div
      className="rounded-xl border p-5 flex flex-col gap-2 transition-all duration-100 group"
      style={{
        background: 'rgb(var(--fl-surface))',
        borderColor: 'rgb(var(--fl-border) / 0.08)',
        borderRadius: '16px',
      }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--fl-border) / 0.14)' }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--fl-border) / 0.08)' }}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
    >
      <span className="text-[11px] font-medium uppercase tracking-widest" style={{ color: 'rgb(var(--fl-t3))' }}>
        {label}
      </span>
      <span className="text-3xl font-semibold tracking-tight" style={{ color: accentColor ?? 'rgb(var(--fl-t1))' }}>
        {value}
      </span>
      {sublabel && <span className="text-xs" style={{ color: 'rgb(var(--fl-t3))' }}>{sublabel}</span>}
    </div>
  )
  if (to) return <a href={to} className="block no-underline">{inner}</a>
  return inner
}

// ─── PageHeader ─────────────────────────────────────────────────────
export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="flex justify-between items-start mb-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight" style={{ color: 'rgb(var(--fl-t1))' }}>{title}</h1>
        {subtitle && <p className="text-sm mt-1" style={{ color: 'rgb(var(--fl-t2))' }}>{subtitle}</p>}
      </div>
      {action && <div className="shrink-0 ml-4">{action}</div>}
    </div>
  )
}

// ─── SectionLabel ───────────────────────────────────────────────────
export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[10px] font-semibold uppercase tracking-[0.12em] mb-3" style={{ color: 'rgb(var(--fl-t3))' }}>
      {children}
    </p>
  )
}

// ─── EmptyState ─────────────────────────────────────────────────────
export function EmptyState({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="text-center py-16">
      <p className="text-sm font-medium mb-1" style={{ color: 'rgb(var(--fl-t1))' }}>{title}</p>
      {description && <p className="text-sm mb-6" style={{ color: 'rgb(var(--fl-t2))' }}>{description}</p>}
      {action}
    </div>
  )
}
