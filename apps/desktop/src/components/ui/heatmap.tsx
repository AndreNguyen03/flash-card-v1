import { useMemo } from 'react'

type Props = {
  data: Record<string, number> // YYYY-MM-DD -> count
  weeks?: number // default 53 ~ 1 năm kiểu GitHub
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

const bgByLevel = [
  'rgb(var(--fl-elev))',            // 0 — xám xịn nhẹ, viền rõ để không chìm
  'rgba(124,92,255,0.28)',           // 1 — tím nhạt
  'rgba(124,92,255,0.55)',           // 2 — tím
  'rgba(99,102,241,0.85)',           // 3 — tím đậm
  'linear-gradient(135deg, #7C3AED 0%, #6366F1 55%, #06B6D4 100%)', // 4 — tím neon -> cyan rực như GitHub xanh
]

export function ContributionHeatmap({ data, weeks = 53, title = 'Activity' }: Props) {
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
        months.push({ label: d.date.toLocaleString('en', { month: 'short' }), col: Math.floor(i / 7) })
        lastMonth = m
      }
    })
    return { days, months, start, end }
  }, [data, weeks])

  const total = Object.values(data).reduce((a, b) => a + b, 0)
  const isFullYear = weeks >= 52
  const yearLabel = start.getFullYear() === end.getFullYear()
    ? `${start.getFullYear()}`
    : `${start.getFullYear()} – ${end.getFullYear()}`
  const fmt = (d: Date) => d.toLocaleDateString('vi-VN', { day: '2-digit', month: 'short', year: 'numeric' })

  return (
    <div className="rounded-xl border p-4" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)', borderRadius: '16px' }}>
      <div className="flex justify-between items-start gap-3 mb-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-widest" style={{ color: 'rgb(var(--fl-t3))' }}>
            {title} · {yearLabel}
          </p>
          <p className="text-[11px] mt-1" style={{ color: 'rgb(var(--fl-t3))' }}>
            {fmt(start)} → {fmt(end)}
          </p>
        </div>
        <p className="text-xs shrink-0" style={{ color: 'rgb(var(--fl-t3))' }}>
          {total} reviews · {isFullYear ? 'last year' : `last ${weeks} weeks`}
        </p>
      </div>

      {/* vừa khít, không cần kéo ngang — 53 tuần co lại vừa container */}
      <div className="w-full">
        {/* month labels */}
        <div className="relative mb-1 w-full" style={{ height: 14 }}>
          {months.map((m) => (
            <span key={`${m.label}-${m.col}`} className="absolute text-[10px] hidden sm:block" style={{ left: `${(m.col / weeks) * 100}%`, color: 'rgb(var(--fl-t3))' }}>
              {m.label}
            </span>
          ))}
        </div>

        {/* grid — tự co theo container, không scroll */}
        <div className="grid gap-[2px] w-full" style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }}>
          {Array.from({ length: weeks }).map((_, col) =>
            Array.from({ length: 7 }).map((_, row) => {
              const idx = col * 7 + row
              const d = days[idx]
              if (!d) return <div key={`${col}-${row}`} />
              const lv = level(d.count)
              const isGrad = lv === 4
              return (
                <div
                  key={d.key}
                  title={`${fmt(d.date)}: ${d.count} review${d.count !== 1 ? 's' : ''}`}
                  aria-label={`${fmt(d.date)}: ${d.count} reviews`}
                  className="transition-all duration-100 hover:brightness-125 hover:scale-[1.15] hover:z-10 aspect-square cursor-pointer"
                  style={{
                    background: isGrad ? undefined : bgByLevel[lv] as string,
                    backgroundImage: isGrad ? bgByLevel[lv] as string : undefined,
                    border: lv === 0 ? '1px solid rgb(var(--fl-border) / 0.14)' : lv === 4 ? '1px solid rgba(255,255,255,0.14)' : '1px solid transparent',
                    borderRadius: 3,
                    boxShadow: lv >= 3 ? '0 0 6px rgba(99,102,241,0.30)' : 'none',
                    minWidth: 0,
                  }}
                />
              )
            })
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 mt-3 justify-end">
        <span className="text-[10px]" style={{ color: 'rgb(var(--fl-t3))' }}>Less</span>
        {bgByLevel.map((bg, i) => {
          const isGrad = i === 4
          return <div key={i} style={{ width: 11, height: 11, background: isGrad ? undefined : bg as string, backgroundImage: isGrad ? bg as string : undefined, borderRadius: 3, border: i === 0 ? '1px solid rgb(var(--fl-border) / 0.14)' : i === 4 ? '1px solid rgba(255,255,255,0.14)' : '1px solid transparent', boxShadow: i >= 3 ? '0 0 6px rgba(99,102,241,0.35)' : 'none' }} />
        })}
        <span className="text-[10px]" style={{ color: 'rgb(var(--fl-t3))' }}>More</span>
      </div>
    </div>
  )
}
