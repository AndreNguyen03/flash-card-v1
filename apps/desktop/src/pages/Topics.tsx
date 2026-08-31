import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Coffee, Zap, Database, Bot, Layers, MoreHorizontal, Pencil, Trash2, Search, X } from 'lucide-react'
import { useAppStore } from '../store'
import { topicsApi } from '../api/topics'
import { flashcardsApi } from '../api/flashcards'
import { useRealtimeSync } from '../hooks/useRealtimeSync'
import { Dialog } from '../components/ui/dialog'
import { Button } from '../components/ui/button'
import type { Topic } from '@flashlearn/shared-types'

const S = {
  input: `w-full px-3 py-2.5 text-sm rounded-xl border transition-all duration-100`,
  btn: (variant: 'primary' | 'ghost' | 'danger') => {
    if (variant === 'primary') return 'px-4 py-2 rounded-lg text-sm font-medium text-white transition-all duration-100'
    if (variant === 'danger')  return 'px-4 py-2 rounded-lg text-sm font-medium transition-all duration-100'
    return 'px-3 py-1.5 rounded-lg text-sm transition-all duration-100'
  },
}

// Topic icons — 100% lucide outline, stroke 1.5, không emoji
function TopicIcon({ name }: { name: string }) {
  const k = name.toLowerCase()
  const cls = 'w-[18px] h-[18px] stroke-[1.5] opacity-90'
  if (k.includes('java')) return <Coffee className={cls} />
  if (k.includes('kafka')) return <Zap className={cls} />
  if (k.includes('sql') || k.includes('database')) return <Database className={cls} />
  if (k.includes('ai') || k.includes('ml')) return <Bot className={cls} />
  return <Layers className={cls} />
}

export default function Topics() {
  const user = useAppStore((s) => s.user)
  const [topics, setTopics] = useState<Topic[]>([])
  const [cardCounts, setCardCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showCreate, setShowCreate] = useState(false)
  const [editing, setEditing]       = useState<Topic | null>(null)
  const [deleting, setDeleting]     = useState<Topic | null>(null)
  const [formName, setFormName]     = useState('')
  const [menuOpen, setMenuOpen]       = useState<string | null>(null)
  const [dueCounts, setDueCounts]     = useState<Record<string, number>>({})
  const [search, setSearch]           = useState('')

  const load = useCallback(async () => {
    if (!user) return
    const isInitial = topics.length === 0
    try {
      if (isInitial) setLoading(true)
      setError(null)
      const data = await topicsApi.getAll(user.id)
      setTopics(data)
      const counts = await flashcardsApi.getCountsByTopics(data.map((t) => t.id))
      setCardCounts(counts)
      const dueMap: Record<string, number> = {}
      await Promise.all(data.map(async (t) => {
        try {
          const cards = await flashcardsApi.getByTopic(t.id)
          dueMap[t.id] = cards.filter((c) => new Date(c.nextReviewAt) <= new Date()).length
        } catch { dueMap[t.id] = 0 }
      }))
      setDueCounts(dueMap)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load topics')
    } finally {
      if (isInitial) setLoading(false)
    }
  }, [user, topics.length])

  useEffect(() => { if (user) load() }, [user, load])
  useRealtimeSync(user?.id, ['topics', 'flashcards'], load)

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user || !formName.trim()) return
    try {
      await topicsApi.create(user.id, formName.trim())
      setFormName(''); setShowCreate(false); await load()
      toast.success('Topic created', { description: formName.trim() })
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to create'); toast.error('Failed to create topic') }
  }
  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editing || !formName.trim()) return
    try {
      await topicsApi.update(editing.id, formName.trim())
      setEditing(null); setFormName(''); await load()
      toast.success('Topic updated')
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to update'); toast.error('Failed to update') }
  }
  const handleDelete = async () => {
    if (!deleting) return
    try {
      await topicsApi.delete(deleting.id)
      setDeleting(null); await load()
      toast.success('Topic deleted')
    } catch (err) { setError(err instanceof Error ? err.message : 'Failed to delete'); setDeleting(null); toast.error('Failed to delete') }
  }

  if (!user) return null

  const inputStyle = {
    background: 'rgb(var(--fl-elev))',
    borderColor: 'rgb(var(--fl-border) / 0.08)',
    color: 'rgb(var(--fl-t1))',
    borderRadius: '12px',
  }

  const filtered = topics.filter(t => t.name.toLowerCase().includes(search.toLowerCase()))

  return (
    <div className="w-full max-w-3xl lg:max-w-5xl xl:max-w-6xl 2xl:max-w-7xl mx-auto p-6 md:p-8 lg:p-10 space-y-6" onClick={() => setMenuOpen(null)}>
      <div className="flex justify-between items-start gap-4">
        <div className="flex gap-3 items-center">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 hidden sm:flex" style={{ background: 'rgb(var(--fl-accent) / 0.12)', border: '1px solid rgb(var(--fl-accent) / 0.14)', color: 'rgb(var(--fl-accent))' }}>
            <Layers className="w-5 h-5 stroke-[1.7]" />
          </div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight" style={{ color: 'rgb(var(--fl-t1))' }}>Topics</h1>
            <p className="text-sm mt-1" style={{ color: 'rgb(var(--fl-t2))' }}>
              {!loading && `${filtered.length} / ${topics.length} ${topics.length === 1 ? 'topic' : 'topics'} · choose what to study`}
            </p>
          </div>
        </div>
        <Button onClick={(e) => { e.stopPropagation(); setFormName(''); setShowCreate(true) }}>
          New Topic
        </Button>
      </div>

      {/* Search — cần khi 100 topic */}
      {topics.length > 3 && (
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'rgb(var(--fl-t3))' }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            placeholder="Search topics…"
            className="w-full pl-9 pr-9 py-2.5 text-sm rounded-xl border transition-all duration-100"
            style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t1))' }}
            onFocus={(e) => { e.target.style.borderColor = 'rgb(var(--fl-accent) / 0.30)'; e.target.style.background = 'rgb(var(--fl-elev))' }}
            onBlur={(e) => { e.target.style.borderColor = 'rgb(var(--fl-border) / 0.08)'; e.target.style.background = 'rgb(var(--fl-surface))' }}
          />
          {search && (
            <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full hover:opacity-80" style={{ background: 'rgb(var(--fl-elev))' }}>
              <X className="w-3.5 h-3.5" style={{ color: 'rgb(var(--fl-t2))' }} />
            </button>
          )}
        </div>
      )}

      {error && (
        <div
          className="mb-5 px-4 py-3 text-sm border"
          style={{ background: 'rgba(239,68,68,0.07)', borderColor: 'rgba(239,68,68,0.15)', color: '#F87171', borderRadius: '12px' }}
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 animate-pulse" style={{ background: 'rgb(var(--fl-surface))', borderRadius: '16px' }} />
          ))}
        </div>
      ) : topics.length === 0 ? (
        <div className="text-center py-16 px-8 rounded-2xl border border-dashed flex flex-col items-center" style={{ borderColor: 'rgb(var(--fl-border) / 0.12)', background: 'rgb(var(--fl-surface))' }}>
          <div className="w-20 h-20 rounded-2xl flex items-center justify-center mb-5" style={{ background: 'linear-gradient(135deg, rgba(99,102,241,0.16) 0%, rgba(124,58,237,0.16) 100%)', border: '1px solid rgba(99,102,241,0.14)' }}>
            <Layers className="w-9 h-9" style={{ color: 'rgb(var(--fl-accent))' }} />
          </div>
          <p className="text-base font-semibold mb-1.5" style={{ color: 'rgb(var(--fl-t1))' }}>Chưa có topic nào</p>
          <p className="text-sm mb-6 max-w-sm leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
            Topic gom thẻ theo chủ đề — ví dụ Spring Boot, Kafka, SQL. Tạo topic đầu tiên để bắt đầu.
          </p>
          <Button onClick={() => setShowCreate(true)} className="bg-gradient-to-r from-[#6366F1] to-[#7C3AED] border-0 shadow-[0_4px_16px_rgba(99,102,241,0.35)]">
            Tạo Topic đầu tiên
          </Button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 rounded-xl border" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
          <Search className="w-8 h-8 mx-auto mb-3" style={{ color: 'rgb(var(--fl-t3))' }} />
          <p className="text-sm font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>No topics found</p>
          <p className="text-xs mt-1" style={{ color: 'rgb(var(--fl-t3))' }}>No topic matches “{search}”</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-3 gap-5">
          {filtered.map((topic) => {
            const count = cardCounts[topic.id] ?? 0
            const due = dueCounts[topic.id] ?? 0
            return (
              <div
                key={topic.id}
                className="group flex flex-col p-6 transition-all duration-100 border"
                style={{
                  background: 'rgb(var(--fl-surface))',
                  borderColor: 'rgb(var(--fl-border) / 0.08)',
                  borderRadius: '16px',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--fl-border) / 0.14)' }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.borderColor = 'rgb(var(--fl-border) / 0.08)' }}
              >
                <div className="flex items-start justify-between gap-3 mb-5">
                  <Link to={`/topics/${topic.id}`} className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.06)', color: 'rgb(var(--fl-t2))' }}
                      aria-hidden
                    >
                      <TopicIcon name={topic.name} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] font-semibold leading-tight truncate" style={{ color: 'rgb(var(--fl-t1))' }}>
                        {topic.name}
                      </p>
                      <p className="text-xs mt-1.5 flex items-center gap-2" style={{ color: 'rgb(var(--fl-t3))' }}>
                        <span>{count} {count === 1 ? 'card' : 'cards'}</span>
                        {due > 0 && <span className="px-1.5 py-0.5 rounded-full text-[11px] font-medium" style={{ background: 'rgb(var(--fl-accent) / 0.12)', color: 'rgb(var(--fl-accent))' }}>{due} due</span>}
                      </p>
                    </div>
                  </Link>
                  <div className="relative shrink-0">
                    <button
                      onClick={(e) => { e.stopPropagation(); setMenuOpen(menuOpen === topic.id ? null : topic.id) }}
                      className="w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-100"
                      style={{ color: 'rgb(var(--fl-t3))' }}
                      aria-label="More actions"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                    {menuOpen === topic.id && (
                      <div
                        className="absolute right-0 top-9 w-36 rounded-xl border py-1 z-10"
                        style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.10)', boxShadow: '0 8px 24px rgba(0,0,0,0.16)' }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button onClick={() => { setMenuOpen(null); setEditing(topic); setFormName(topic.name) }} className="w-full flex items-center gap-2 px-3 py-2 text-xs text-left hover:opacity-80" style={{ color: 'rgb(var(--fl-t1))' }}>
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                        <button onClick={() => { setMenuOpen(null); setDeleting(topic) }} className="w-full flex items-center gap-2 px-3 py-2 text-xs text-left" style={{ color: '#F87171' }}>
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <Link
                    to={count > 0 ? `/study/${topic.id}` : '#'}
                    onClick={(e) => { if (count === 0) e.preventDefault() }}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-100 ${count === 0 ? 'opacity-30 pointer-events-none' : 'hover:brightness-110'}`}
                    style={{ background: count > 0 ? 'rgb(var(--fl-accent))' : 'rgb(var(--fl-elev))', border: '1px solid transparent', color: '#fff' }}
                    title="Study"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="white"><path d="M8 5.14v14l11-7z"/></svg>
                  </Link>
                  <button
                    onClick={(e) => { e.stopPropagation(); setEditing(topic); setFormName(topic.name) }}
                    className="w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-100 hover:opacity-80"
                    style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.08)', color: 'rgb(var(--fl-t2))' }}
                    title="Edit"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); setDeleting(topic) }}
                    className="w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-100 hover:opacity-80"
                    style={{ background: 'rgb(var(--fl-surface))', border: '1px solid rgb(var(--fl-border) / 0.08)', color: '#F87171' }}
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Dialog open={showCreate} onOpenChange={setShowCreate} title="New Topic">
        <form onSubmit={handleCreate} className="space-y-4">
          <input
            autoFocus
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            placeholder="e.g. Spring Boot"
            className={S.input}
            style={inputStyle}
            onFocus={(e) => { e.target.style.borderColor = 'rgb(var(--fl-accent) / 0.45)' }}
            onBlur={(e) => { e.target.style.borderColor = 'rgb(var(--fl-border) / 0.08)' }}
          />
          <p className="text-xs" style={{ color: 'rgb(var(--fl-t3))' }}>Icons auto — Java <Coffee className="inline w-3 h-3" /> · Kafka <Zap className="inline w-3 h-3" /> · SQL <Database className="inline w-3 h-3" /> · AI <Bot className="inline w-3 h-3" /></p>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button type="submit">Create</Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)} title="Edit Topic">
        <form onSubmit={handleUpdate} className="space-y-4">
          <input
            autoFocus
            value={formName}
            onChange={(e) => setFormName(e.target.value)}
            className={S.input}
            style={inputStyle}
            onFocus={(e) => { e.target.style.borderColor = 'rgb(var(--fl-accent) / 0.45)' }}
            onBlur={(e) => { e.target.style.borderColor = 'rgb(var(--fl-border) / 0.08)' }}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit">Save</Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={(v) => !v && setDeleting(null)} title="Delete Topic">
        <p className="text-sm mb-6 leading-relaxed" style={{ color: 'rgb(var(--fl-t2))' }}>
          Delete <span className="font-medium" style={{ color: 'rgb(var(--fl-t1))' }}>"{deleting?.name}"</span>?
          This will remove all flashcards inside it. This cannot be undone.
        </p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setDeleting(null)}>Cancel</Button>
          <Button variant="destructive" onClick={handleDelete}>Delete</Button>
        </div>
      </Dialog>
    </div>
  )
}
