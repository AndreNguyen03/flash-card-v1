/**
 * FlashLearn Design Tokens — Single Source of Truth
 * Spec: Dark Mode First | Inter | Neon Purple #7B61FF → Cyan #00FFFF | Clean Minimal (Linear/Vercel)
 * Synced with landing.html — Deep Slate #050510, Surface #0F1020, Elevated #13151C
 *
 * Tokens are defined as CSS-compatible values. Desktop resolves via CSS vars,
 * Mobile consumes raw hex/rgba. Tailwind configs in both apps extend from here
 * conceptually — keep in sync manually (no runtime import to avoid bundler coupling).
 */

// ─── 1. Color Tokens ────────────────────────────────────────────────────
export const colors = {
  dark: {
    bg: '#050510',
    surface: '#0F1020',
    elevated: '#13151C',
    border: 'rgba(255,255,255,0.06)',
    borderStrong: 'rgba(255,255,255,0.10)',
    accent: '#7B61FF', // Neon Purple — landing primary
    accentHover: '#6B4FE0',
    accentMuted: 'rgba(123,97,255,0.12)',
    accentSubtle: 'rgba(123,97,255,0.08)',
    text1: '#F0F2F5',
    text2: '#8B919E',
    text3: '#5A6070',
    // Semantic — subtle, sparing, never dashboard-y
    success: '#34D399',
    successMuted: 'rgba(52,211,153,0.10)',
    warning: '#F59E0B',
    warningMuted: 'rgba(245,158,11,0.10)',
    error: '#F87171',
    errorMuted: 'rgba(239,68,68,0.08)',
    // Glassmorphism (overlay)
    glassBg: 'rgba(10,12,18,0.78)',
    glassBorder: 'rgba(255,255,255,0.07)',
  },
  light: {
    bg: '#F8F9FB',
    surface: '#FFFFFF',
    elevated: '#F2F3F7',
    border: 'rgba(0,0,0,0.07)',
    borderStrong: 'rgba(0,0,0,0.12)',
    accent: '#4F46E5', // darker indigo for light contrast
    accentHover: '#6366F1',
    accentMuted: 'rgba(79,70,229,0.10)',
    accentSubtle: 'rgba(79,70,229,0.06)',
    text1: '#0F1115',
    text2: '#6B7280',
    text3: '#9CA3AF',
    success: '#059669',
    successMuted: 'rgba(5,150,105,0.08)',
    warning: '#D97706',
    warningMuted: 'rgba(217,119,6,0.08)',
    error: '#EF4444',
    errorMuted: 'rgba(239,68,68,0.07)',
    glassBg: 'rgba(255,255,255,0.82)',
    glassBorder: 'rgba(0,0,0,0.06)',
  },
} as const

/** CSS variable channels (rgb triplet) — enables alpha modifiers: rgb(var(--fl-accent) / 0.12) */
export const cssVars = {
  dark: {
    '--fl-bg': '5 5 16',
    '--fl-surface': '15 16 32',
    '--fl-elev': '19 21 28',
    '--fl-border': '255 255 255',
    '--fl-accent': '123 97 255',
    '--fl-t1': '240 242 245',
    '--fl-t2': '139 145 158',
    '--fl-t3': '90 96 112',
  },
  light: {
    '--fl-bg': '248 249 251',
    '--fl-surface': '255 255 255',
    '--fl-elev': '242 243 247',
    '--fl-border': '0 0 0',
    '--fl-accent': '79 70 229',
    '--fl-t1': '15 17 21',
    '--fl-t2': '107 114 128',
    '--fl-t3': '156 163 175',
  },
} as const

// ─── 2. Typography Tokens ───────────────────────────────────────────────
export const typography = {
  fontFamily: {
    sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
    mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
  },
  // Scale — ONLY these sizes. No arbitrary values.
  scale: {
    xs: 12, // label, caption, overline
    sm: 14, // body secondary, UI text
    base: 16, // body
    lg: 20, // h4 / card title
    xl: 24, // h3 / section title
    '2xl': 32, // h2
    '3xl': 48, // h1 hero
  },
  // Semantic presets
  presets: {
    display: { size: 48, weight: 600, lineHeight: 1, letterSpacing: '-0.03em', family: 'Inter' },
    h1: { size: 32, weight: 600, lineHeight: 1.15, letterSpacing: '-0.025em' },
    h2: { size: 24, weight: 600, lineHeight: 1.25, letterSpacing: '-0.02em' },
    h3: { size: 20, weight: 600, lineHeight: 1.3, letterSpacing: '-0.015em' },
    body: { size: 16, weight: 400, lineHeight: 1.6 },
    bodySm: { size: 14, weight: 400, lineHeight: 1.6 },
    label: { size: 12, weight: 500, lineHeight: 1.4, letterSpacing: '0.02em' },
    overline: { size: 11, weight: 600, lineHeight: 1.2, letterSpacing: '0.10em', transform: 'uppercase' as const },
    caption: { size: 12, weight: 400, lineHeight: 1.5 },
    mono: { size: 13, weight: 400, lineHeight: 1.6, family: 'JetBrains Mono' },
  },
  weights: { regular: 400, medium: 500, semibold: 600, bold: 700 },
} as const

// ─── 3. Spacing Tokens ──────────────────────────────────────────────────
export const spacing = {
  scale: {
    1: 4,
    2: 8,
    3: 12,
    4: 16,
    6: 24,
    8: 32,
    12: 48,
    16: 64,
  },
  // Semantic aliases
  semantic: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 24,
    '2xl': 32,
    '3xl': 48,
    '4xl': 64,
  },
  layout: {
    pagePadding: 32, // p-8
    cardPadding: 24, // p-6
    sectionGap: 48, // gap-12
    cardGap: 12, // gap-3
  },
} as const

// ─── 4. Radius Tokens ───────────────────────────────────────────────────
export const radius = {
  scale: {
    sm: 4,
    md: 8,
    lg: 12,
    xl: 16, // ★ Primary — flashcard, modal, primary surfaces
    '2xl': 24,
    full: 9999,
  },
  semantic: {
    button: 8, // md → lg range
    card: 16, // xl — premium physical card
    modal: 16, // xl
    pill: 9999,
    input: 12, // lg
    elevated: 16,
  },
} as const

// ─── 5. Shadow Tokens ───────────────────────────────────────────────────
export const shadows = {
  // Subtle only — never aggressive. Dark mode tuned for #0F1115 bg.
  sm: '0 1px 3px rgba(0,0,0,0.12), 0 0 0 1px rgba(255,255,255,0.04)',
  md: '0 4px 24px rgba(0,0,0,0.16), 0 0 0 1px rgba(255,255,255,0.06)',
  lg: '0 8px 32px rgba(0,0,0,0.28), 0 0 0 1px rgba(255,255,255,0.06)',
  float: '0 16px 48px rgba(0,0,0,0.40), 0 0 0 1px rgba(255,255,255,0.06)',
  card: '0 4px 24px rgba(0,0,0,0.16)',
  // Light mode alternative (used via CSS var switching if needed)
  light: {
    sm: '0 1px 3px rgba(0,0,0,0.06), 0 0 0 1px rgba(0,0,0,0.04)',
    md: '0 4px 16px rgba(0,0,0,0.08), 0 0 0 1px rgba(0,0,0,0.04)',
    lg: '0 12px 32px rgba(0,0,0,0.12), 0 0 0 1px rgba(0,0,0,0.05)',
  },
} as const

// ─── 6. Motion Tokens ───────────────────────────────────────────────────
export const motion = {
  duration: {
    hover: 100, // hover/focus micro
    reveal: 160, // card flip squish/expand (150–200 spec → 160)
    page: 200, // page/route transition
    modal: 150, // modal in/out
  },
  easing: {
    // Invisible, improves perceived performance — never bounce
    default: 'ease',
    in: 'ease-in',
    out: 'ease-out',
    smooth: 'cubic-bezier(0.32,0.72,0,1)', // Linear-style spring without bounce
  },
  // Tailwind keyframes reference (kept here for doc sync)
  keyframes: {
    fadeIn: 'fade-in 0.15s ease',
    slideIn: 'slide-in 0.20s cubic-bezier(0.32,0.72,0,1)',
    cardSquish: 'scaleX 0.15s ease-in',
    cardExpand: 'scaleX 0.15s ease-out',
  },
} as const

// ─── 7. Z & Layout ──────────────────────────────────────────────────────
export const layout = {
  maxContentWidth: 672, // max-w-2xl ≈ 672px (dashboard, study)
  maxWide: 768, // max-w-3xl for lists
  sidebarWidth: 224, // w-56
  overlay: { width: 480, height: 320 },
  desktop: { width: 1200, height: 800 },
} as const

export const zIndex = {
  base: 0,
  sticky: 10,
  dropdown: 20,
  modal: 50,
  overlay: 60,
  toast: 70,
} as const

// ─── 8. Rating (Flashcard) — calm, unobtrusive ────────────────────────
export const ratings = {
  // muted tonal — not dashboard-y, not bright red/green combo
  again: { label: 'Again', bg: 'rgba(239,68,68,0.08)', bgHover: 'rgba(239,68,68,0.13)', text: '#F87171', key: '1' as const },
  hard:  { label: 'Hard',  bg: 'rgba(245,158,11,0.08)', bgHover: 'rgba(245,158,11,0.13)', text: '#FBBF24', key: '2' as const },
  good:  { label: 'Good',  bg: 'rgba(99,102,241,0.10)', bgHover: 'rgba(99,102,241,0.16)', text: '#818CF8', key: '3' as const },
  easy:  { label: 'Easy',  bg: 'rgba(52,211,153,0.08)', bgHover: 'rgba(52,211,153,0.13)', text: '#34D399', key: '4' as const },
} as const

// ─── 9. Topic Icons — subtle optional mapping ───────────────────────────
export const topicIcons: Record<string, string> = {
  java: '☕',
  'spring boot': '🍃',
  spring: '🍃',
  kafka: '⚡',
  sql: '🗄',
  database: '🗄',
  ai: '🤖',
  ml: '🤖',
  python: '🐍',
  javascript: '◐',
  typescript: '◐',
  react: '⚛',
  go: '🐹',
  rust: '🦀',
  docker: '🐳',
  kubernetes: '☸',
  aws: '☁',
  default: '◍',
}

export function getTopicIcon(name: string): string {
  const key = name.toLowerCase().trim()
  if (topicIcons[key]) return topicIcons[key]
  for (const [k, v] of Object.entries(topicIcons)) {
    if (key.includes(k)) return v
  }
  return topicIcons.default
}

export const tokens = { colors, cssVars, typography, spacing, radius, shadows, motion, layout, zIndex, ratings, topicIcons, getTopicIcon } as const
export default tokens
