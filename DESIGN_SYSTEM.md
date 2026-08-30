# FlashLearn Design System — Personal Knowledge Companion

> Calm · Focused · Premium · Minimal · Lightweight · Distraction-free  
> *40% Obsidian · 30% Linear · 20% Raycast · 10% Arc Browser*

Design target: **Dark Mode First**, Light supported. Users should want to open this app every day for years without visual fatigue. Not a social platform, not an enterprise dashboard, not an LMS.

---

## 1. Color Tokens

**Philosophy:** One primary accent only (Indigo). Semantic colors subtle & sparing. No rainbow, no monitoring-dashboard.

### Dark Theme (Primary)
| Token | Value | Usage |
|-------|-------|-------|
| `bg` | `#0F1115` | App background |
| `surface` | `#13161C` | Cards, panels, sidebar |
| `elevated` | `#171B22` | Inputs, modal, answer state, hover |
| `border` | `rgba(255,255,255,0.08)` | Spec exact — all borders |
| `borderStrong` | `rgba(255,255,255,0.14)` | Hover / focus emphasis |
| `accent` | `#6366F1` (Indigo) | Primary CTA, active nav, progress, Good rating |
| `accentMuted` | `rgba(99,102,241,0.12)` | Accent ghost bg |
| `text1` | `#F0F2F5` | Primary text |
| `text2` | `#8B919E` | Secondary |
| `text3` | `#5A6070` | Tertiary / caption / overline |

### Light Theme (Supported)
| `bg` | `#F8F9FB` | `surface` `#FFFFFF` | `elevated` `#F2F3F7` | `border` `rgba(0,0,0,0.07)` | `accent` `#4F46E5` (darker indigo for contrast) |

### Semantic (Sparing)
`success #34D399 / 0.08`, `warning #F59E0B / 0.08`, `error #F87171 / 0.08` — only for streak/diagnostics at low opacity, never as solid blocks. Rating buttons use these at **0.08–0.10** opacity with `1px` tinted border, not flat red/green panels.

### Glassmorphism (Overlay)
`glassBg rgba(10,12,18,0.78)`, `glassBorder rgba(255,255,255,0.07)`, `blur 28px saturate 180%`

### CSS Variables
```css
:root  { --fl-bg:248 249 251; --fl-surface:255 255 255; --fl-elev:242 243 247; --fl-border:0 0 0; --fl-accent:79 70 229; --fl-t1:15 17 21; --fl-t2:107 114 128; --fl-t3:156 163 175; }
.dark  { --fl-bg:15 17 21; --fl-surface:19 22 28; --fl-elev:23 27 34; --fl-border:255 255 255; --fl-accent:99 102 241; --fl-t1:240 242 245; --fl-t2:139 145 158; --fl-t3:90 96 112; }
/* usage: rgb(var(--fl-accent) / 0.12) — opacity modifiers via Tailwind */
```
Tailwind: `colors.fl.{bg,surface,elevated,border,accent,1,2,3}`

**Source:** `packages/design-tokens/src/tokens.ts` + `apps/desktop/src/index.css` + `apps/mobile/src/lib/colors.ts`

---

## 2. Typography Tokens

**Primary:** `Inter` everywhere (desktop + mobile). Loaded via `Inter 300/400/500/600/700`, `antialiased`, `optimizeLegibility`.

**Scale — strictly 7 sizes. No arbitrary values.**
| Name | Size | Usage |
|------|------|-------|
| `xs` | 12px | Caption, overline, badge, hint |
| `sm` | 14px | Body secondary, UI text, inputs |
| `base` | 16px | Body |
| `lg` | 20px | Card title / h4 |
| `xl` | 24px | Section title / h3 |
| `2xl` | 32px | Page title / h2 |
| `3xl` | 48px | Display / hero |

**Semantic presets:**
- `display: 48/600/-0.03em`
- `h1: 32/600/-0.025em` · `h2: 24/600/-0.02em` · `h3: 20/600/-0.015em`
- `body 16/400/1.6` · `bodySm 14/400/1.6` · `label 12/500/0.02em` · `overline 11/600/0.10em uppercase` · `mono 13 JetBrains Mono`

Tailwind: `fontSize.{xs,sm,base,lg,xl,2xl,3xl}` enforced. Desktop uses native class `text-2xl` → 32px.

---

## 3. Spacing Tokens

**Scale — 8 values only:** `4 · 8 · 12 · 16 · 24 · 32 · 48 · 64`

Tailwind: `spacing.{1:4px, 2:8px, 3:12px, 4:16px, 6:24px, 8:32px, 12:48px, 16:64px}`

**Semantic:**
- `pagePadding 32` (`p-8` max-w-3xl/2xl)
- `cardPadding 24` (`p-6`), flashcard `px-10 py-12` (breathing)
- `sectionGap 48` (`gap-12` between sections)
- `cardGap 12` (`gap-3` within grids)

**Layout principle:** Whitespace breathes. Content max-width `672px` (study/dashboard) and `768px` (lists). Never crowded, one task at a time.

---

## 4. Radius Tokens

**Scale:** `4 · 8 · 12 · 16 · 24` — Primary `16`.

| Token | Value | Usage |
|-------|-------|-------|
| `sm` | 4px | Focus ring, tiny badge |
| `md` | 8px | Buttons (`rounded-lg`), small chips |
| `lg` | 12px | Inputs, rating buttons, elevated chips |
| `xl` **★** | **16px** | **Flashcard, topic card, modal, stat card — premium physical card** |
| `2xl` | 24px | Large hero / onboarding |
| `full` | 9999 | Pills, avatar |

Tailwind: `borderRadius.{sm:4, md:8, lg:12, xl:16, 2xl:24}`

---

## 5. Shadow Tokens

**Subtle only.** Never aggressive elevation.

| Token | Value |
|-------|-------|
| `sm / card` | `0 1px 3px rgba(0,0,0,0.12), 0 0 0 1px rgba(255,255,255,0.04)` |
| `md` | `0 4px 24px rgba(0,0,0,0.16), 0 0 0 1px rgba(255,255,255,0.06)` — flashcard |
| `lg / modal` | `0 8px 32px rgba(0,0,0,0.28), 0 0 0 1px rgba(255,255,255,0.06)` |
| `float` | `0 16px 48px rgba(0,0,0,0.40), 0 0 0 1px rgba(255,255,255,0.06)` — overlay outer |

Light variants use `rgba(0,0,0,0.06–0.12)`. Tailwind: `boxShadow.{sm,card,md,modal,lg,float}`

---

## 6. Component Library

Located: `apps/desktop/src/design-system/components.tsx` (primitives) + page-level compositions. Mobile mirrors via `src/lib/colors.ts`.

### Button
Variants: `primary` (indigo `#6366F1`, white text), `accent-ghost` (`accent/0.12`), `ghost` (`elevated` + `border/0.08`), `subtle` (transparent), `danger` (`red/0.10`).  
Sizes: `sm px-3 py-1.5 text-xs`, `md px-4 py-2.5 text-sm`, `lg px-5 py-3`. Radius `8/12`. Hover `100ms` brightness/border shift, not scale. Focus: `2px solid accent/0.55`.

### Card — Premium Physical Card
```tsx
<Card> — surface, border 0.08, radius 16, shadow md
<Card elevated> — elev bg, shadow lg
```
Hover: border `0.08 → 0.14` in `100ms`, no lift. Used for stat, topic, settings sections.

### Flashcard Container (Hero)
Spec exact: `rounded 16`, `border 0.08`, `shadow 0 4px 24px rgba(0,0,0,0.16)`, `px-10 py-12`. Question state: surface bg, centered 20px medium; Answer state: elev bg, 10px indigo `ANSWER` overline, 18px muted answer, hint at bottom 10px `Space to flip`. Flip: `scaleX` squish `0.15s ease-in` → expand `0.15s ease-out`, `background 0.15s`. Keyboard: Space to reveal/flip, `1-4` to rate.

### Rating Bar — Calm & Unobtrusive
Not bright red/green dashboard. Each is tinted border + muted bg:
- `Again  rgba(239,68,68,0.08) → hover 0.14  #F87171  key 1`
- `Hard   rgba(245,158,11,0.08) → 0.14     #FBBF24  key 2`
- `Good   rgba(99,102,241,0.10) → 0.16     #818CF8  key 3` ★ accent
- `Easy   rgba(52,211,153,0.08) → 0.14     #34D399  key 4`
`grid-cols-4 gap-3`, `py-3 text-sm font-medium`, `rounded 12`, `border 1px solid text/0.09`, label + `10px` key hint.

### Topic Card
Grid `sm:grid-cols-2 gap-3`. Each: `surface`, `border 0.08`, `radius 16`, `shadow sm`, `p-5`. Icon `36px` square `elev` + `border 0.06`, subtle emoji/text (`☕ ⚡ 🗄 🤖 …`). Title 14 medium, `cards` 12 tertiary. Actions: `Study` accent-ghost primary, `Edit` subtle, `Delete` muted red — all `12px` `8px` radius, thumb 44px min.

### Stat Card (Dashboard)
`surface 0.08 border 16 radius 5/2/3 gap-2`. Overline `11px tracking 0.12em`, value `3xl 28-32 semibold`, optional sub `12 tertiary`.

### Other
`PageHeader`, `SectionLabel (10px/0.12em overline)`, `EmptyState`, `Modal (16 radius, surface, blur backdrop 4px, fade-in 0.15s)`, `Input (elev bg, 12 radius, focus accent/0.45)`.

---

## 7. Layout Guidelines

**Whitespace:** Content breathes. `p-8` page padding, `max-w-2xl (672px)` for focus pages, `max-w-3xl (768px)` for lists. Sections separated by `48px` (`space-y-8`), cards by `12px`.

**Hierarchy:** One task per view. Dashboard answers *What to study now?* without scrolling. Study is full-bleed card + tiny progress + ratings — nothing competes with the question.

**Grid:** Topics `2-col` on ≥640px, `1-col` mobile. Dashboard `2-col` for Up next, `3-col` for Progress.

**Sidebar (Desktop):** `w-56`, `bg #0F1115`, `border 0.07`, nav `px-3 py-2 rounded-lg 8px` `14px` `100ms`, active `accent/0.12 + accent text`, hover `elev + t1`. Logo `28px 12px radius accent/0.15`. Footer hint `10px tracking 0.04em`.

**Accessibility:** Focus `2px solid accent/0.55 offset 2`, `prefers-reduced-motion` collapses durations to `0.01ms`, `tabIndex` & `role=button` on cards, `aria-label` on ratings.

---

## 8. Mobile Patterns

**Native feel:** Thumb-friendly, large tap targets (≥44px), minimal nav depth (1–2 taps to study), fast review.

- **Tabs:** Bottom nav, `Topics · Study · Settings` — icons text 11–13, accent active.
- **Dashboard:** `ScrollView p-20 (20px)` + same tokens as desktop but touch-tuned: stat cards `12 radius` touch `activeOpacity 0.75`, Up next cards `flex-row gap-10`.
- **Topics:** List `FlatList` with `TouchableOpacity` rows, `16 horizontal padding`, icons `28dp` subtle, actions `Study 12 semi-bold accentMuted` + swipe-friendly `Edit/Delete` `12`. Create/Edit via `Modal transparent fade` `20 radius` `elev` input.
- **Study:** `flex-1 p-20` hairline `2px` track + accent fill `duration 300`, card `flex-1 mb-20 rounded-16 border 1px padding 28 centered` with `Animated.Value scaleX` `160ms quad`, hint `10-11 tertiary bottom 14`. Ratings `flex-row gap-8 flex-1 py-14 rounded-12 muted bg` thumb large.
- **Typography/Radius/Spacing:** Same 12/14/16 scale via NativeWind, `Inter`, `4/8/12/16/24`.
- **Performance:** `useRealtimeSync` for live updates, `ActivityIndicator accent`.

---

## 9. Desktop Patterns

**Focused productivity:** Keyboard shortcuts, fast nav, efficient sessions.

- **Shortcuts:** `Space` reveal/flip, `1 Again · 2 Hard · 3 Good · 4 Easy` (study), `Alt+Q` toggle overlay, `Alt+A` reveal in overlay, `Esc` close overlay, `Enter` on cards.
- **Nav:** Sidebar + `react-router` with `200ms` page transition `fade-in`/`slide-in cubic-bezier(0.32,0.72,0,1)` — no bounce.
- **Study efficiency:** Progress `1px` hairline track `border/0.12` + accent fill `transition-all 300`. Counter `xs tabular-nums tertiary`. Breadcrumbs `← Topic · Alt+Q hint`. Done state `Study Again / Back` pair.
- **Mixed review:** Selection checklist with `18px` custom checkbox `accent fill` checkmark, `Select all` accent link, disabled `0.3` if empty, CTA `Start Review · N cards`.
- **Topics:** Card grid `2-col` as above, Study CTA per topic if `count>0`.
- **Window:** Tauri `1200×800` normal, `480×320` overlay. `setDecorations` / `setAlwaysOnTop`.

---

## 10. Overlay Patterns

**Flagship, always-on-top, non-intrusive helper** — keep visible while coding/reading/watching.

**Visual:**
- Outer: `rgba(10,12,18,0.78)`, `blur 28px saturate 180%`, `border 1px rgba(255,255,255,0.07)`, `radius 16`, `shadow float 0 16px 48px rgba(0,0,0,0.40)` — `.glass-strong`.
- Title bar: `px-3.5 py-2.5`, `border-bottom 1px 0.07`, `drag-region` (`data-tauri-drag-region`), logo `24px 8 radius accent/0.16`, title `11 medium 0.03em white/55`, counter `10 white/28`, drag hint `⋮⋮ white/16`, close `24 circle white/0.08 → hover red/0.55` `100ms`.
- Body: `p-3` compact, progress `1px white/0.08` + `accent/0.85`.
- Card inner: `rgba(19,22,28,0.75)` q / `rgba(23,27,34,0.75)` a, `border 0.07`, `radius 12`, `scaleX 0.12s`, question `14 medium white/92`, answer `13 white/70` + `9 overline #A5B4FC`, hint `10 white/22-24`.
- Ratings: same muted palette as main but overlay-tuned (`0.12–0.14 bg`, `A5B4FC` etc), `8 radius`, `12px` border tint `14/1A`. Placeholder when not revealed: `Keep overlay visible while coding` `10 white/18`.

**Behavior:**
- `480×320` `setAlwaysOnTop(true)` `setDecorations(false)` `setFocus` on enter; restore `1200×800` on exit.
- Draggable via `data-tauri-drag-region` entire title bar + dots.
- Minimal controls: only close `×` + Refresh; ratings hide until revealed.
- Performance: loads **due cards only**; refresh re-queries; `Alt+A / Space` to reveal, `1-4` to rate.

---

## Implementation Map

| Deliverable | File |
|-------------|------|
| Color / Typo / Spacing / Radius / Shadow / Motion | `packages/design-tokens/src/tokens.ts` |
| CSS vars + utilities (`.fl-card`, `.glass`) | `apps/desktop/src/index.css` |
| Tailwind desktop | `apps/desktop/tailwind.config.js` |
| Tailwind mobile | `apps/mobile/tailwind.config.js` + `apps/mobile/src/lib/colors.ts` |
| Component library | `apps/desktop/src/design-system/components.tsx` |
| Dashboard | `apps/desktop/src/pages/Dashboard.tsx` + `apps/mobile/app/(tabs)/index.tsx` |
| Flashcard | `apps/desktop/src/pages/Study.tsx`, `DueCards.tsx`, `WeakCards.tsx`, `MixedReview.tsx` |
| Topic list | `apps/desktop/src/pages/Topics.tsx` |
| Overlay | `apps/desktop/src/pages/Overlay.tsx` |
| Layout / Mobile / Desktop / Overlay guidelines | this document |

**Success check:** Open app → dark `#0F1115` calm, single indigo accent, Inter, 16-radius cards with soft shadow, generous whitespace, card flip 160ms nearly invisible, dashboard answers *What to study?* in 2 cards, topic grid with subtle ☕⚡🗄🤖, overlay glass floats while coding, Space + 1-4 flow without mouse, mobile thumb-study in 1–2 taps — feels like Obsidian + Linear + Raycast + Arc, not an enterprise dashboard.

