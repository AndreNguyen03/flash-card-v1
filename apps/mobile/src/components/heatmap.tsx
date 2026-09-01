import { useMemo } from 'react'
import { View, Text } from 'react-native'
import { useColors } from '../lib/colors'
import { t } from '@flashlearn/shared-utils'

function toKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function level(n: number) {
  if (n === 0) return 0
  if (n <= 2) return 1
  if (n <= 5) return 2
  if (n <= 9) return 3
  return 4
}

export function ContributionHeatmap({ data, weeks = 53, lang = 'vi' as 'vi'|'en' }: { data: Record<string, number>; weeks?: number; lang?: 'vi'|'en' }) {
  const c = useColors()
  const bgByLevel = [c.elevated, 'rgba(99,102,241,0.18)', 'rgba(99,102,241,0.35)', 'rgba(99,102,241,0.62)', c.accent]

  const { days, months, start, end } = useMemo(() => {
    const today = new Date(); today.setHours(0,0,0,0)
    const dow = (today.getDay()+6)%7
    const end = new Date(today); end.setDate(today.getDate()-dow+6)
    const start = new Date(end); start.setDate(end.getDate()-weeks*7+1)
    const days: { key:string; count:number; date:Date }[] = []
    for(let d=new Date(start); d<=end; d.setDate(d.getDate()+1)) {
      const k=toKey(d); days.push({key:k, count:data[k]??0, date:new Date(d)})
    }
    const months:{label:string; col:number}[]=[]; let last=-1
    days.forEach((d,i)=>{ const m=d.date.getMonth(); if(m!==last && d.date.getDate()<=7){ months.push({label:d.date.toLocaleString(lang==='vi'?'vi-VN':'en',{month:'short'}), col:Math.floor(i/7)}); last=m }})
    return {days, months, start, end}
  }, [data, weeks, lang])

  const total = Object.values(data).reduce((a,b)=>a+b,0)
  const yearLabel = start.getFullYear()===end.getFullYear() ? `${start.getFullYear()}` : `${start.getFullYear()}–${end.getFullYear()}`
  const fmt = (d:Date)=> d.toLocaleDateString(lang==='vi'?'vi-VN':'en-US',{day:'2-digit', month:'short', year:'numeric'})

  return (
    <View style={{ backgroundColor: c.surface, borderColor: c.border, borderWidth:1, borderRadius:16, padding:14 }}>
      <View style={{ flexDirection:'row', justifyContent:'space-between', marginBottom:6 }}>
        <View>
          <Text style={{ fontSize:10, fontWeight:'700', color:c.t3, textTransform:'uppercase', letterSpacing:1.2 }}>{t(lang, 'heatmap.activity', { year: yearLabel })}</Text>
          <Text style={{ fontSize:10, color:c.t3, marginTop:2 }}>{fmt(start)} → {fmt(end)}</Text>
        </View>
        <Text style={{ fontSize:11, color:c.t3 }}>{t(lang, 'heatmap.reviews', { count: total })}</Text>
      </View>
      {/* vừa khít màn hình, không cần kéo */}
      <View>
        <View style={{ flexDirection:'row', height:14, marginBottom:2 }}>
          {months.filter((_,i)=> i%2===0).map(m=> <Text key={`${m.label}-${m.col}`} style={{ position:'absolute', left: `${(m.col/weeks)*100}%` as any, fontSize:9, color:c.t3 }}>{m.label}</Text>)}
          <View style={{ width:'100%' }} />
        </View>
        <View style={{ flexDirection:'row', gap:1.5 }}>
          {Array.from({length:weeks}).map((_, col)=>(
            <View key={col} style={{ flex:1, gap:1.5 }}>
              {Array.from({length:7}).map((_, row)=>{
                const idx=col*7+row; const d=days[idx]; if(!d) return <View key={row} style={{ flex:1, aspectRatio:1 }} />
                return <View key={d.key} style={{ flex:1, aspectRatio:1, backgroundColor:bgByLevel[level(d.count)], borderRadius:2.5, borderWidth: level(d.count)===0?1:0, borderColor:c.border }} />
              })}
            </View>
          ))}
        </View>
      </View>
      <View style={{ flexDirection:'row', justifyContent:'flex-end', alignItems:'center', gap:4, marginTop:10 }}>
        <Text style={{ fontSize:10, color:c.t3 }}>{t(lang, 'heatmap.less')}</Text>
        {bgByLevel.map((bg,i)=><View key={i} style={{ width:10, height:10, backgroundColor:bg, borderRadius:3, borderWidth:i===0?1:0, borderColor:c.border }} />)}
        <Text style={{ fontSize:10, color:c.t3 }}>{t(lang, 'heatmap.more')}</Text>
      </View>
    </View>
  )
}
