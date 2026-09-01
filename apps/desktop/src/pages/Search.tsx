import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Search as SearchIcon, X } from 'lucide-react'
import { useAppStore } from '../store'
import { flashcardsApi } from '../api/flashcards'
import { topicsApi } from '../api/topics'
import { t } from '@flashlearn/shared-utils'
import type { Flashcard } from '@flashlearn/shared-types'

export default function GlobalSearch() {
  const lang = useAppStore((s: any) => s.language) as 'vi'|'en'
  const user = useAppStore((s) => s.user)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<Flashcard[]>([])
  const [topicMap, setTopicMap] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)

  const loadTopics = useCallback(async () => {
    if (!user) return
    const topics = await topicsApi.getAll(user.id)
    const m: Record<string, string> = {}
    topics.forEach((tt) => { m[tt.id] = tt.name })
    setTopicMap(m)
  }, [user])

  useEffect(() => { loadTopics() }, [loadTopics])

  useEffect(() => {
    if (!user) return
    const q = query.trim()
    if (q.length < 2) { setResults([]); setHasSearched(false); return }
    const id = setTimeout(async () => {
      setLoading(true)
      try {
        const data = await flashcardsApi.search(user.id, q)
        setResults(data)
        setHasSearched(true)
      } catch { setResults([]) }
      finally { setLoading(false) }
    }, 300)
    return () => clearTimeout(id)
  }, [query, user])

  if (!user) return null

  return (
    <div className="w-full max-w-5xl xl:max-w-6xl mx-auto px-8 py-8 space-y-6">
      {/* ── Page header ── */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight" style={{ color: 'rgb(var(--fl-t1))' }}>
          {t(lang, 'search.title')}
        </h1>
        <p className="text-sm mt-1" style={{ color: 'rgb(var(--fl-t2))' }}>{t(lang, 'search.subtitle')}</p>
      </div>

      {/* ── Search bar ── */}
      <div className="relative max-w-xl">
        <SearchIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" style={{ color: 'rgb(var(--fl-t3))' }} />
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(lang, 'search.placeholder')}
          className="w-full pl-10 pr-10 py-2.5 text-sm rounded-xl border transition-colors"
          style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.10)', color: 'rgb(var(--fl-t1))' }}
          onFocus={(e) => { e.target.style.borderColor = 'rgb(var(--fl-accent) / 0.40)' }}
          onBlur={(e)  => { e.target.style.borderColor = 'rgb(var(--fl-border) / 0.10)' }}
        />
        {query && (
          <button onClick={() => setQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 rounded-full" style={{ color: 'rgb(var(--fl-t3))' }}>
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {loading && <p className="text-sm" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'search.searching')}</p>}

      {!loading && hasSearched && results.length === 0 && query.trim().length >= 2 && (
        <div className="text-center py-12 rounded-xl border" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
          <SearchIcon className="w-8 h-8 mx-auto mb-3" style={{ color: 'rgb(var(--fl-t3))' }} />
          <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>{t(lang, 'search.noResults')}</p>
          <p className="text-xs mt-1" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'search.noMatch', { query })}</p>
        </div>
      )}

      {!loading && results.length > 0 && (() => {
        const grouped = results.reduce<Record<string, typeof results>>((acc, c) => {
          const key = c.topicId
          if (!acc[key]) acc[key] = []
          acc[key].push(c)
          return acc
        }, {})
        return (
          <div className="space-y-5">
            <p className="text-xs" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'search.results', { count: String(results.length), topics: String(Object.keys(grouped).length) })}</p>
            {Object.entries(grouped).map(([topicId, cards]) => (
              <div key={topicId}>
                <div className="flex items-center gap-2 mb-2">
                  <Link to={`/topics/${topicId}`} className="flex items-center gap-1.5 hover:opacity-80 transition-opacity">
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full" style={{ background: 'rgb(var(--fl-accent) / 0.12)', color: 'rgb(var(--fl-accent))' }}>
                      {topicMap[topicId] ?? t(lang, 'search.topicFallback')}
                    </span>
                    <span className="text-[11px]" style={{ color: 'rgb(var(--fl-t3))' }}>{cards.length} {cards.length === 1 ? t(lang, 'search.result') : t(lang, 'search.resultsLabel')}</span>
                  </Link>
                </div>
                <div className="space-y-2">
                  {cards.map((c) => (
                    <Link
                      key={c.id}
                      to={`/topics/${c.topicId}`}
                      className="block rounded-xl border p-4 transition-all duration-100 group"
                      style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)' }}
                      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--fl-border) / 0.14)'; (e.currentTarget as HTMLElement).style.background = 'rgb(var(--fl-elev))' }}
                      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--fl-border) / 0.08)'; (e.currentTarget as HTMLElement).style.background = 'rgb(var(--fl-surface))' }}
                    >
                      <p className="text-sm font-semibold" style={{ color: 'rgb(var(--fl-t1))' }}>{c.question}</p>
                      <p className="text-sm mt-1 line-clamp-2" style={{ color: 'rgb(var(--fl-t2))' }}>{c.answer}</p>
                      <span className="text-[11px] mt-2 inline-block opacity-0 group-hover:opacity-100 transition-opacity" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'search.open')}</span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      })()}

      {!hasSearched && !loading && (
        <p className="text-xs" style={{ color: 'rgb(var(--fl-t3))' }}>{t(lang, 'search.hint')}</p>
      )}
    </div>
  )
}
