import { useMemo } from 'react'
import { useAppStore } from '../../store'
import { t } from '@flashlearn/shared-utils'

type Props = {
  data: Record<string, number> // YYYY-MM-DD -> count
  weeks?: number
  title?: string
}

function toKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function level(count: number) {
  if (count === 0) return 0
  if (count <= 2) return 1
  if (count <= 5) return 2
  if (count <= 9) return 3
  return 4
}

const GAP = 2
const LABEL_COL_W = 22

const colorByLevel = [
  'transparent',
  'rgba(139,92,246,0.32)',
  'rgba(124,92,255,0.60)',
  '#6366F1',
  undefined,
]
const GRAD4 = 'linear-gradient(135deg, #7C3AED 0%, #6366F1 55%, #06B6D4 100%)'

export function ContributionHeatmap({ data, weeks = 53, title }: Props) {
  const lang = useAppStore((s: any) => s.language) as 'vi'|'en'
  const locale = lang === 'vi' ? 'vi-VN' : 'en-US'

  const { days, months, start, end } = useMemo(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const dayOfWeek = (today.getDay() + 6) % 7
    const end = new Date(today)
    end.setDate(today.getDate() - dayOfWeek + 6)
    const totalDays = weeks * 7
    const start = new Date(end)
    start.setDate(end.getDate() - totalDays + 1)

    const days: { date: Date; key: string; count: number }[] = []
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const k = toKey(d)
      days.push({ date: new Date(d), key: k, count: data[k] ?? 0 })
    }

    const months: { label: string; col: number }[] = []
    let lastMonth = -1
    days.forEach((d, i) => {
      const m = d.date.getMonth()
      if (m !== lastMonth && d.date.getDate() <= 7) {
        const monthLabel = lang === 'vi'
          ? `Th${d.date.getMonth() + 1}`
          : d.date.toLocaleString(locale, { month: 'short' })
        months.push({ label: monthLabel, col: Math.floor(i / 7) })
        lastMonth = m
      }
    })
    return { days, months, start, end }
  }, [data, weeks, locale])

  const total = Object.values(data).reduce((a, b) => a + b, 0)
  const yearLabel = start.getFullYear() === end.getFullYear()
    ? `${start.getFullYear()}`
    : `${start.getFullYear()} – ${end.getFullYear()}`
  const fmt = (d: Date) => d.toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' })
  const displayTitle = title
    ? `${title} · ${yearLabel}`
    : t(lang, 'heatmap.activity', { year: yearLabel })

  // Mon / Wed / Fri only (GitHub style)
  const dayLabels = lang === 'vi'
    ? ['', 'T2', '', 'T4', '', 'T6', '']
    : ['', 'Mon', '', 'Wed', '', 'Fri', '']

  const monthMap = new Map(months.map(m => [m.col, m.label]))

  return (
    <div
      className="rounded-xl border"
      style={{
        background: 'rgb(var(--fl-surface))',
        borderColor: 'rgb(var(--fl-border) / 0.10)',
        borderRadius: 16,
        boxShadow: '0 2px 12px rgba(0,0,0,0.10)',
        padding: '14px 16px 12px',
      }}
    >
      {/* Header */}
      <div className="flex justify-between items-center gap-3 mb-4">
        <p className="text-[11px] font-semibold uppercase tracking-widest" style={{ color: 'rgb(var(--fl-t3))' }}>
          {displayTitle}
        </p>
        <p className="text-[11px] shrink-0" style={{ color: 'rgb(var(--fl-t3))' }}>
          {total} {lang === 'vi' ? 'lượt ôn' : 'reviews'}
        </p>
      </div>

      {/* Month labels row — spacer + 53 columns to align with grid below */}
      <div style={{ display: 'flex', gap: GAP, marginBottom: 4 }}>
        <div style={{ width: LABEL_COL_W, flexShrink: 0 }} />
        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: `repeat(${weeks}, 1fr)`, height: 14 }}>
          {Array.from({ length: weeks }).map((_, col) => (
            <span
              key={col}
              style={{ fontSize: 9, color: 'rgb(var(--fl-t3))', overflow: 'hidden', whiteSpace: 'nowrap' }}
            >
              {monthMap.get(col) ?? ''}
            </span>
          ))}
        </div>
      </div>

      {/* Main grid: [day-label col] [53 week cols] — all in one grid so rows self-align */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `${LABEL_COL_W}px repeat(${weeks}, 1fr)`,
          gap: GAP,
        }}
      >
        {Array.from({ length: 7 }).flatMap((_, row) => [
          /* Day label */
          <div
            key={`lbl-${row}`}
            style={{
              fontSize: 9,
              color: 'rgb(var(--fl-t3))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              paddingRight: 4,
              lineHeight: 1,
            }}
          >
            {dayLabels[row]}
          </div>,

          /* 53 data cells for this row */
          ...Array.from({ length: weeks }).map((_, col) => {
            const idx = col * 7 + row
            const d = days[idx]
            if (!d) return <div key={`empty-${col}-${row}`} style={{ aspectRatio: '1/1' }} />
            const lv = level(d.count)
            return (
              <div
                key={d.key}
                title={`${fmt(d.date)}: ${d.count} review${d.count !== 1 ? 's' : ''}`}
                aria-label={`${fmt(d.date)}: ${d.count} reviews`}
                style={{
                  aspectRatio: '1 / 1',
                  background: lv === 4 ? undefined : colorByLevel[lv] as string,
                  backgroundImage: lv === 4 ? GRAD4 : undefined,
                  borderRadius: 2,
                  border: lv === 0 ? '1px solid rgb(var(--fl-border) / 0.28)' : 'none',
                  cursor: d.count > 0 ? 'pointer' : 'default',
                  transition: 'filter 0.1s, transform 0.1s',
                }}
                className={d.count > 0 ? 'hover:brightness-110 hover:scale-110' : ''}
              />
            )
          }),
        ])}
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 10, justifyContent: 'flex-end' }}>
        <span style={{ fontSize: 9, color: 'rgb(var(--fl-t3))' }}>{t(lang, 'heatmap.less')}</span>
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            style={{
              width: 11,
              height: 11,
              background: i === 4 ? undefined : colorByLevel[i] as string,
              backgroundImage: i === 4 ? GRAD4 : undefined,
              borderRadius: 2,
              border: i === 0 ? '1px solid rgb(var(--fl-border) / 0.28)' : 'none',
            }}
          />
        ))}
        <span style={{ fontSize: 9, color: 'rgb(var(--fl-t3))' }}>{t(lang, 'heatmap.more')}</span>
      </div>
    </div>
  )
}
