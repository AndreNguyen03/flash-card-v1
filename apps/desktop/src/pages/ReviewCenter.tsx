import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarDays, Clock3, Play, Zap, Cloud, Coffee, Database, Bot, Layers } from 'lucide-react'
import { useAppStore } from '../store'
import { t } from '@flashlearn/shared-utils'
import { flashcardsApi } from '../api/flashcards'
import { topicsApi } from '../api/topics'
import { useRealtimeSync } from '../hooks/useRealtimeSync'
import type { Flashcard } from '@flashlearn/shared-types'

function getTopicIcon(name: string) {
  const n = name.toLowerCase()
  if (n.includes('kafka')) return Zap
  if (n.includes('java') || n.includes('spring')) return Coffee
  if (n.includes('sql') || n.includes('database')) return Database
  if (n.includes('bot') || n.includes('ai')) return Bot
  if (n.includes('salesforce') || n.includes('cloud')) return Cloud
  return Layers
}

function groupByTopic(cards: Flashcard[], topicMap: Record<string,string>) {
  const m = new Map<string, { topicId: string; topicName: string; cards: Flashcard[] }>()
  for (const c of cards) {
    const name = topicMap[c.topicId] ?? '-'
    const g = m.get(c.topicId) ?? { topicId: c.topicId, topicName: name, cards: [] }
    g.cards.push(c)
    m.set(c.topicId, g)
  }
  return [...m.values()].sort((a,b)=> b.cards.length - a.cards.length)
}

export default function ReviewCenter() {
  const lang = useAppStore(s=>s.language) as 'vi'|'en'
  const user = useAppStore(s=>s.user)
  const navigate = useNavigate()
  const [buckets, setBuckets] = useState<{dueNow:Flashcard[]; d1:Flashcard[]; d3:Flashcard[]; d7:Flashcard[]; later:Flashcard[]; all:Flashcard[]}|null>(null)
  const [topicMap, setTopicMap] = useState<Record<string,string>>({})
  const [examMap, setExamMap] = useState<Record<string,string|null>>({})
  const [planTopic, setPlanTopic] = useState<null | {id:string; name:string; examDate:string}> (null)
  const [planPreview, setPlanPreview] = useState<null | {daysLeft:number; total:number; perDay:number}>(null)
  const [applying, setApplying] = useState(false)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async()=>{
    if(!user) return
    setLoading(true)
    try{
      const [b, topics] = await Promise.all([flashcardsApi.getReviewBuckets(user.id), topicsApi.getAll(user.id)])
      setBuckets(b)
      const m: Record<string,string> = {}
      const em: Record<string,string|null> = {}
      for(const tt of topics) { m[tt.id]=tt.name; em[tt.id]=(tt as any).examDate ?? (tt as any).exam_date ?? null }
      setTopicMap(m); setExamMap(em)
    }catch(e){ console.error(e)}
    finally{ setLoading(false)}
  },[user])

  useEffect(()=>{ load() },[load])
  useRealtimeSync(user?.id, ['flashcards','review_logs'], load)

  const generatePlan = (topicId:string)=>{
    const exam = examMap[topicId]; if(!exam) return null; const daysLeft=Math.max(1, Math.ceil((new Date(exam).getTime()-Date.now())/86400000)); const allCards=[...(buckets?.dueNow??[]), ...(buckets?.d1??[]), ...(buckets?.d3??[]), ...(buckets?.d7??[]), ...(buckets?.later??[])].filter(c=>c.topicId===topicId); const total=allCards.length; const dailyGoalVal=(useAppStore.getState() as any).dailyGoal ?? 20; const perDay=Math.ceil(total/Math.max(1,daysLeft)); return {daysLeft, total, perDay, needIncrease: perDay>dailyGoalVal, dailyGoalVal}
  }
  const applyPlan = async()=>{
    if(!planTopic || !buckets) return; setApplying(true); try{
      const exam=examMap[planTopic.id]; const daysLeft=Math.max(1, Math.ceil((new Date(exam as string).getTime()-Date.now())/86400000))
      const all=[...(buckets.dueNow), ...(buckets.d1), ...(buckets.d3), ...(buckets.d7), ...(buckets.later)].filter(c=>c.topicId===planTopic.id)
      all.sort((a,b)=> (b.wrongCount/(b.correctCount+b.wrongCount||1)) - (a.wrongCount/(a.correctCount+a.wrongCount||1)))
      const { supabase } = await import('../lib/supabase')
      for(let i=0;i<all.length;i++){
        const dayOffset=Math.floor(i / Math.max(1, Math.ceil(all.length/daysLeft)))
        const due=new Date(Date.now()+ Math.min(dayOffset, daysLeft-1)*86400000 + (Math.random()* 6+9)*3600000)
        await supabase.from('flashcards').update({ next_review_at: due.toISOString(), updated_at: new Date().toISOString() }).eq('id', all[i].id)
      }
      setPlanTopic(null); setPlanPreview(null); await load()
    }finally{ setApplying(false)}
  }

  const forecast = useMemo(()=>{
    if(!buckets) return []
    const all = buckets.all
    const today = new Date(); today.setHours(0,0,0,0)
    const byDate = new Map<string, number>()
    for(const c of all){
      const d = new Date(c.nextReviewAt); d.setHours(0,0,0,0)
      const key = d.toISOString().slice(0,10)
      byDate.set(key, (byDate.get(key)??0)+1)
    }
    const dueToday = buckets.dueNow.length
    const overdue = all.filter(c=> new Date(c.nextReviewAt) < today).length
    const arr: {date:string; label:string; due_count:number; is_today:boolean; overdue:number; todayOnly:number}[] = []
    for(let i=0;i<7;i++){
      const d = new Date(today); d.setDate(today.getDate()+i)
      const key = d.toISOString().slice(0,10)
      const label = i===0 ? (lang==='vi'?'Hôm nay':'Today') : d.toLocaleDateString(lang==='vi'?'vi-VN':'en-US', { day:'2-digit', month:'2-digit' })
      if(i===0){
        const todayOnly = byDate.get(key) ?? 0
        arr.push({ date: key, label, due_count: dueToday, is_today: true, overdue, todayOnly })
      } else {
        arr.push({ date: key, label, due_count: byDate.get(key) ?? 0, is_today: false, overdue: 0, todayOnly: 0 })
      }
    }
    return arr
  },[buckets, lang])

  const todayTopics = useMemo(()=>{
    if(!buckets) return []
    return groupByTopic(buckets.dueNow, topicMap)
  },[buckets, topicMap])

  if(!user) return null
  if(loading) return <div className="p-8 text-sm" style={{color:'rgb(var(--fl-t3))'}}>{t(lang,'common.loading')}</div>

  const dueToday = buckets?.dueNow.length ?? 0
  const estMinutes = Math.max(2, Math.ceil(dueToday * 0.45))
  const maxForecast = Math.max(1, ...forecast.map(f=>f.due_count))

  return (
    <div className="flex flex-col gap-6 p-6 max-w-5xl mx-auto">
      {/* Header + Global Action */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2" style={{color:'rgb(var(--fl-t1))'}}><CalendarDays className="w-6 h-6" style={{color:'rgb(var(--fl-accent))'}}/> {lang==='vi'?'Lịch ôn tập':'Review Schedule'}</h1>
          <p className="text-xs mt-1" style={{color:'rgb(var(--fl-t3))'}}>{lang==='vi'?`Dự báo khối lượng ôn tập`:`Forecast`}</p>
        </div>
        <button
          onClick={()=>navigate('/study/due')}
          disabled={dueToday===0}
          className="shrink-0 px-5 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-40 flex items-center gap-2"
          style={{ background: 'rgb(var(--fl-accent))', boxShadow: '0 4px 16px rgba(99,102,241,0.30)' }}
        >
          <Play className="w-4 h-4"/> {lang==='vi'?`Học tất cả hôm nay (${dueToday} thẻ)`:`Study all today (${dueToday})`}
        </button>
      </div>

      {/* Part 1: Forecast Histogram & Analytics */}
      <div className="rounded-xl border p-4" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
        <div className="flex items-baseline justify-between mb-3">
          <div>
            <p className="text-sm font-semibold" style={{color:'rgb(var(--fl-t1))'}}>{lang==='vi'?'Dự báo khối lượng ôn tập':'Forecast'}</p>
            <p className="text-xs mt-1" style={{color:'rgb(var(--fl-t3))'}}>{dueToday} {lang==='vi'?'thẻ cần hoàn thành hôm nay':'cards due today'} · {lang==='vi'?`Ước tính ~${estMinutes} phút`:`Est. ~${estMinutes} min`}</p>
          </div>
          <span className="text-xs px-2 py-1 rounded-full" style={{background:'rgb(var(--fl-elev))', color:'rgb(var(--fl-t3))', border:'1px solid rgb(var(--fl-border) / 0.08)'}}>7 {lang==='vi'?'ngày':'days'}</span>
        </div>
        {/* Bar Chart — nền trong suốt, chỉ viền mảnh + grid mờ */}
        <div className="relative grid grid-cols-7 gap-3 items-end h-48 p-4 rounded-xl mb-6" style={{ background: 'transparent', border: '1px solid rgb(var(--fl-border) / 0.08)' }}>
          {/* Grid lines mờ ngang */}
          <div className="absolute inset-x-4 top-4 bottom-10 flex flex-col justify-between pointer-events-none">
            <div className="h-px w-full" style={{ background: 'rgb(var(--fl-border) / 0.06)' }} />
            <div className="h-px w-full" style={{ background: 'rgb(var(--fl-border) / 0.06)' }} />
            <div className="h-px w-full" style={{ background: 'rgb(var(--fl-border) / 0.06)' }} />
          </div>
          {forecast.map((f)=>{
            const isToday = f.is_today
            const isZero = f.due_count===0
            const h = isZero ? 2 : Math.max(18, (f.due_count / maxForecast) * 132)
            const overdueH = f.overdue>0 ? Math.max(6, (f.overdue / Math.max(1,f.due_count))*h) : 0
            const todayOnlyH = isToday && f.overdue>0 ? h - overdueH : h
            return (
              <div key={f.date} className="flex flex-col items-center gap-2 flex-1 relative z-10">
                <span className="text-xs font-semibold" style={{color: isToday ? 'rgb(var(--fl-accent))' : 'rgb(var(--fl-t2))'}}>{f.due_count}</span>
                <div className="w-full flex flex-col justify-end items-center" style={{ height: 132 }}>
                  {isZero ? (
                    <div className="w-full h-0.5 rounded-full" style={{ background: 'rgb(var(--fl-border) / 0.20)' }} />
                  ) : isToday && f.overdue>0 ? (
                    <div className="w-full flex flex-col gap-px" style={{ height: h }}>
                      <div className="w-full rounded-t-lg" style={{ height: todayOnlyH, background: 'linear-gradient(180deg, #C4B5FD 0%, #A78BFA 50%, #8B5CF6 100%)', border: '1px solid rgba(139,92,246,0.25)', borderBottom: 'none', boxShadow: '0 0 12px rgba(139,92,246,0.25)' }} />
                      <div className="w-full rounded-b-lg" style={{ height: overdueH, background: 'rgba(248,113,113,0.90)', border: '1px solid rgba(248,113,113,0.30)', borderTop: '1px solid rgba(255,255,255,0.15)' }} />
                    </div>
                  ) : (
                    <div
                      className="w-full rounded-lg transition-all"
                      style={{
                        height: h,
                        background: isToday ? 'linear-gradient(180deg, #C4B5FD 0%, #A78BFA 50%, #8B5CF6 100%)' : 'rgb(var(--fl-elev))',
                        border: isToday ? '1px solid rgba(139,92,246,0.25)' : '1px solid rgb(var(--fl-border) / 0.08)',
                        boxShadow: isToday ? '0 0 12px rgba(139,92,246,0.25)' : 'none',
                        opacity: isToday ? 1 : 0.75,
                      }}
                    />
                  )}
                </div>
                <span className="text-[11px] font-medium" style={{color: isToday ? 'rgb(var(--fl-accent))' : 'rgb(var(--fl-t3))'}}>{f.label}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Part 2: Today's Action List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold" style={{color:'rgb(var(--fl-t1))'}}>{lang==='vi'?'Thẻ cần học ngay':'Today\'s topics'} <span className="ml-2 text-xs font-normal" style={{color:'rgb(var(--fl-t3))'}}>{dueToday} {lang==='vi'?'thẻ':'cards'}</span></h2>
          <span className="text-xs" style={{color:'rgb(var(--fl-t3))'}}>{lang==='vi'?'Chỉ hiển thị thẻ đến hạn hôm nay':'Only due today'}</span>
        </div>
        {todayTopics.length===0 ? (
          <div className="rounded-xl border p-8 text-center" style={{background:'rgb(var(--fl-surface))', borderColor:'rgb(var(--fl-border) / 0.08)'}}>
            <p className="text-sm" style={{color:'rgb(var(--fl-t2))'}}>{t(lang,'study.allCaughtUp')}</p>
            <p className="text-xs mt-1" style={{color:'rgb(var(--fl-t3))'}}>{lang==='vi'?'Không có thẻ đến hạn hôm nay':'No cards due today'}</p>
          </div>
        ) : (
          <div className="space-y-2">
            {todayTopics.map(g=>{
              const Icon = getTopicIcon(g.topicName)
              const est = Math.max(1, Math.ceil(g.cards.length * 0.45))
              const isOverdue = g.cards.some(c=> new Date(c.nextReviewAt) < new Date(new Date().setHours(0,0,0,0)))
              return (
                <div key={g.topicId} className="flex items-center justify-between p-4 rounded-xl border" style={{ background: 'rgb(var(--fl-surface))', borderColor: 'rgb(var(--fl-border) / 0.08)' }}>
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: 'rgb(var(--fl-elev))', border: '1px solid rgb(var(--fl-border) / 0.08)' }}>
                      <Icon className="w-4 h-4" style={{color:'rgb(var(--fl-accent))'}}/>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate" style={{color:'rgb(var(--fl-t1))'}}>{g.topicName}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: isOverdue ? 'rgba(248,113,113,0.12)' : 'rgba(99,102,241,0.12)', color: isOverdue ? '#F87171' : 'rgb(var(--fl-accent))', border: `1px solid ${isOverdue ? 'rgba(248,113,113,0.18)' : 'rgba(99,102,241,0.18)'}` }}>{g.cards.length} {lang==='vi'?'thẻ đến hạn':'due'}</span>
                        <span className="text-xs flex items-center gap-1" style={{color:'rgb(var(--fl-t3))'}}><Clock3 className="w-3 h-3"/> ~{est} {lang==='vi'?'phút':'min'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {examMap[g.topicId] && (
                      <button onClick={()=>{ const g2=generatePlan(g.topicId); if(g2){ setPlanTopic({id:g.topicId, name:g.topicName, examDate:examMap[g.topicId] as string}); setPlanPreview(g2 as any) } }} className="px-3 py-2 rounded-lg text-xs border hidden sm:block" style={{background:'rgb(var(--fl-elev))', borderColor:'rgb(var(--fl-border) / 0.08)', color:'rgb(var(--fl-t2))'}}>Xem kế hoạch</button>
                    )}
                    <button onClick={()=>navigate(`/study/${g.topicId}`)} className="px-4 py-2 rounded-lg text-sm font-semibold text-white flex items-center gap-1.5" style={{ background: 'rgb(var(--fl-accent))' }}>
                      <Play className="w-3.5 h-3.5"/> {lang==='vi'?'Bắt đầu học':'Study'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {planTopic && planPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{background:'rgba(0,0,0,0.5)'}} onClick={(e)=>{ if(e.target===e.currentTarget) setPlanTopic(null)}}>
          <div className="w-full max-w-md rounded-2xl border p-6" style={{background:'rgb(var(--fl-surface))', borderColor:'rgb(var(--fl-border) / 0.1)'}}>
            <h3 className="text-sm font-semibold" style={{color:'rgb(var(--fl-t1))'}}>Kế hoạch: {planTopic.name}</h3>
            <p className="text-xs mt-1" style={{color:'rgb(var(--fl-t2))'}}>Thi {new Date(planTopic.examDate).toLocaleDateString('vi-VN')} — còn {planPreview.daysLeft} ngày — {planPreview.total} thẻ — {planPreview.perDay} thẻ/ngày</p>
            {(planPreview as any).needIncrease && <p className="text-xs mt-2" style={{color:'#F59E0B'}}>Cần {planPreview.perDay} thẻ/ngày, vượt dailyGoal {(planPreview as any).dailyGoalVal}. Tăng dailyGoal hoặc học thêm.</p>}
            <p className="text-xs mt-3" style={{color:'rgb(var(--fl-t3))'}}>Hệ thống sẽ nén lịch để mọi thẻ kịp due trước thi. Bạn chỉ cần bấm Đồng ý để áp dụng.</p>
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={()=>setPlanTopic(null)} className="px-4 py-2 text-xs rounded-lg" style={{color:'rgb(var(--fl-t2))'}}>Hủy</button>
              <button onClick={applyPlan} disabled={applying} className="px-4 py-2 text-xs rounded-lg font-semibold text-white disabled:opacity-50" style={{background:'rgb(var(--fl-accent))'}}>{applying?'Đang áp dụng...':'Đồng ý áp dụng'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
