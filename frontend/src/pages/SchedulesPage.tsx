import { useState } from 'react'
import SiteNav from '../components/SiteNav'

type Lang = 'en' | 'bm'

interface Activity {
  id: string; label: string; labelBm: string
  start: number; end: number   // week numbers (1–14)
  color: string
  actual: number[]   // [w1pct, w2pct, ..., w14pct] — actual progress at end of each week
  milestone?: string
}

interface Milestone {
  id: string; label: string; labelBm: string; week: number; payment: number
  status: 'complete' | 'partial' | 'upcoming'
}

const ACTIVITIES: Activity[] = [
  {id:'A1',label:'Pile Ramming',      labelBm:'Pemancangan',           start:1, end:3,  color:'#1D4ED8', actual:[88,92,100,100,100,100,100,100,100,100,100,100,100,100]},
  {id:'A2',label:'Structure Assembly',labelBm:'Pemasangan Struktur',   start:2, end:5,  color:'#7C3AED', actual:[0, 40,76, 90, 97,100,100,100,100,100,100,100,100,100]},
  {id:'A3',label:'Module Install',    labelBm:'Pemasangan Modul',      start:4, end:7,  color:'#059669', actual:[0, 0, 0,  92, 94,100,100,100,100,100,100,100,100,100]},
  {id:'A4',label:'DC Cabling',        labelBm:'Pendawaian DC',         start:5, end:9,  color:'#D97706', actual:[0, 0, 0,  0,  75,100,100,100,100,100,100,100,100,100]},
  {id:'A5',label:'HV/LV Wiring',      labelBm:'Pendawaian HV/LV',     start:8, end:12, color:'#EA580C', actual:[0, 0, 0,  0,  0, 0,  22, 0,  0,  0,  0,  0,  0,  0 ]},
  {id:'A6',label:'Testing & Comm.',   labelBm:'Ujian & Pentauliahan',  start:11,end:14, color:'#DC2626', actual:[0, 0, 0,  0,  0, 0,  0,  0,  0,  0,  0,  0,  0,  0 ]},
]

const MILESTONES: Milestone[] = [
  {id:'MS-1',label:'Foundation Complete',  labelBm:'Asas Siap',      week:3,  payment:20,status:'complete'},
  {id:'MS-2',label:'Structural Complete',  labelBm:'Struktur Siap',  week:6,  payment:30,status:'complete'},
  {id:'MS-3',label:'Electrical Complete',  labelBm:'Elektrik Siap',  week:9,  payment:30,status:'partial'},
  {id:'MS-4',label:'Commissioning',        labelBm:'Pentauliahan',   week:14, payment:20,status:'upcoming'},
]

const SCAN_WEEKS = [
  {scan:'S1',week:2,date:'May 20'},
  {scan:'S2',week:3,date:'May 27'},
  {scan:'S3',week:4,date:'Jun 3'},
  {scan:'S4',week:5,date:'Jun 10'},
  {scan:'S5',week:6,date:'Jun 17'},
]

const TODAY_WEEK = 6.8
const CONTRACT_RM = 2_500_000
const WEEKS = 14

// Chart constants
const PL=128, PT=32, PB=36, ROW=30, GAP=6, W=680

function xs(w:number) { return PL + (w/WEEKS)*W }
function yw(i:number) { return PT + i*(ROW+GAP) }

const MILESTONE_COLORS: Record<Milestone['status'],string> = {
  complete:'#059669', partial:'#D97706', upcoming:'#9B948C'
}

export default function SchedulesPage() {
  const [lang]    = useState<Lang>('en')
  const bm        = lang === 'bm'
  const [selAct,  setSelAct]  = useState<string|null>(null)
  const [viewWeek,setViewWeek]= useState<number>(6)  // active scan week

  const tvW = PL + W + 24
  const tvH = PT + ACTIVITIES.length*(ROW+GAP) + PB

  // Payment summary
  const totalPaid = MILESTONES.filter(m=>m.status==='complete').reduce((s,m)=>s+m.payment,0)
  const totalPaidRm = CONTRACT_RM * totalPaid / 100

  return (
    <div className="page-enter" style={{minHeight:'100vh',display:'flex',flexDirection:'column',fontFamily:"'Inter',-apple-system,sans-serif",color:'#1A1816',background:'#F0EFED'}}>
      <SiteNav active='schedules' lang={lang}/>

      <div style={{padding:'16px 24px',maxWidth:1380,margin:'0 auto',width:'100%'}}>

        {/* ── KPI bar ───────────────────────────────────────────────── */}
        <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:10,marginBottom:16}}>
          {[
            {l:bm?'Nilai Kontrak':'Contract Value',  v:'RM 2,500,000', sub:'SEN-EPCC-2026-01',        c:'#1A1816'},
            {l:bm?'Dibayar':'Paid to Date',          v:`RM ${totalPaidRm.toLocaleString()}`, sub:`${totalPaid}% of contract value`, c:'#059669'},
            {l:bm?'Pencapaian Seterusnya':'Next Milestone', v:'MS-3 · Wk 9', sub:'Electrical Complete · 30%', c:'#D97706'},
            {l:bm?'Tempoh Baki':'Remaining',         v:'7.2 weeks',     sub:`${WEEKS} week schedule`,  c:'#1A1816'},
          ].map(k=>(
            <div key={k.l} style={{background:'#FFF',borderRadius:10,border:'1px solid rgba(26,24,22,0.08)',padding:'14px 16px'}}>
              <p style={{fontSize:11,color:'#9B948C',marginBottom:6,fontWeight:500}}>{k.l}</p>
              <p style={{fontSize:22,fontWeight:700,color:k.c,letterSpacing:'-0.03em',lineHeight:1.1,marginBottom:3}}>{k.v}</p>
              <p style={{fontSize:11,color:'#9B948C'}}>{k.sub}</p>
            </div>
          ))}
        </div>

        {/* ── Gantt chart ───────────────────────────────────────────── */}
        <div style={{background:'#FFF',borderRadius:12,border:'1px solid rgba(26,24,22,0.08)',padding:'20px',marginBottom:14}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:16}}>
            <div>
              <p style={{fontSize:14,fontWeight:700,marginBottom:2}}>{bm?'Carta Gantt Pembinaan':'Construction Schedule Gantt'}</p>
              <p style={{fontSize:11.5,color:'#9B948C'}}>{bm?'Klik aktiviti untuk lihat butiran':'Click an activity to see details · Scan markers show drone flight dates'}</p>
            </div>
            <div style={{display:'flex',gap:14,alignItems:'center',fontSize:11}}>
              <div style={{display:'flex',alignItems:'center',gap:5}}><div style={{width:20,height:3,background:'rgba(26,24,22,0.2)',borderRadius:1}}/><span style={{color:'#9B948C'}}>{bm?'Dirancang':'Planned'}</span></div>
              <div style={{display:'flex',alignItems:'center',gap:5}}><div style={{width:20,height:8,background:'#1D4ED8',borderRadius:2,opacity:0.7}}/><span style={{color:'#9B948C'}}>{bm?'Sebenar':'Actual'}</span></div>
              <div style={{display:'flex',alignItems:'center',gap:5}}><div style={{width:1,height:14,background:'#1A1816',borderStyle:'dashed'}}/><span style={{color:'#9B948C'}}>TODAY</span></div>
            </div>
          </div>

          {/* Week selector */}
          <div style={{display:'flex',gap:6,marginBottom:16,alignItems:'center'}}>
            <span style={{fontSize:11.5,color:'#9B948C',marginRight:4}}>{bm?'Imbasan:':'Scan view:'}</span>
            {SCAN_WEEKS.map(sw=>(
              <button key={sw.scan} onClick={()=>setViewWeek(sw.week)}
                style={{padding:'4px 10px',borderRadius:5,border:`1px solid ${viewWeek===sw.week?'#1A1816':'rgba(26,24,22,0.12)'}`,background:viewWeek===sw.week?'#1A1816':'#FFF',color:viewWeek===sw.week?'#FFF':'#6B6560',fontSize:11.5,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
                {sw.scan} · {sw.date}
              </button>
            ))}
          </div>

          <svg viewBox={`0 0 ${tvW} ${tvH}`} style={{width:'100%',display:'block',overflow:'visible'}}>
            {/* Week grid */}
            {Array.from({length:WEEKS},(_,i)=>i+1).map(w=>(
              <g key={w}>
                <line x1={xs(w)} y1={PT-18} x2={xs(w)} y2={tvH-PB} stroke="rgba(26,24,22,0.05)" strokeWidth={1}/>
                {[1,3,5,7,9,11,13,14].includes(w)&&(
                  <text x={xs(w)} y={tvH-PB+14} textAnchor="middle" fontSize={8.5} fill="#9B948C">Wk{w}</text>
                )}
              </g>
            ))}

            {/* Milestone markers */}
            {MILESTONES.map(ms=>(
              <g key={ms.id}>
                <line x1={xs(ms.week)} y1={PT-18} x2={xs(ms.week)} y2={tvH-PB}
                  stroke={MILESTONE_COLORS[ms.status]} strokeWidth={1.5} strokeDasharray="5,3"/>
                <polygon
                  points={`${xs(ms.week)},${PT-18} ${xs(ms.week)+6},${PT-10} ${xs(ms.week)-6},${PT-10}`}
                  fill={MILESTONE_COLORS[ms.status]}/>
                <text x={xs(ms.week)} y={PT-22} textAnchor="middle" fontSize={8} fill={MILESTONE_COLORS[ms.status]} fontWeight="700">
                  {ms.id}
                </text>
              </g>
            ))}

            {/* Scan markers */}
            {SCAN_WEEKS.filter(sw=>sw.week<=viewWeek).map(sw=>(
              <g key={sw.scan}>
                <line x1={xs(sw.week)} y1={PT} x2={xs(sw.week)} y2={tvH-PB}
                  stroke="#1D4ED8" strokeWidth={1} strokeDasharray="3,2" opacity={0.4}/>
                <rect x={xs(sw.week)-9} y={PT-13} width={18} height={11} rx={2} fill="#1D4ED8" opacity={0.85}/>
                <text x={xs(sw.week)} y={PT-4} textAnchor="middle" fontSize={8} fill="#FFF" fontWeight="700">{sw.scan}</text>
              </g>
            ))}

            {/* TODAY */}
            <line x1={xs(TODAY_WEEK)} y1={PT-18} x2={xs(TODAY_WEEK)} y2={tvH-PB}
              stroke="#1A1816" strokeWidth={2} strokeDasharray="6,3"/>
            <text x={xs(TODAY_WEEK)+4} y={PT-8} fontSize={8} fill="#1A1816" fontWeight="700">TODAY</text>

            {/* Activity bars */}
            {ACTIVITIES.map((act,i)=>{
              const planX = xs(act.start-1)
              const planW = xs(act.end) - xs(act.start-1)
              const actualPct = act.actual[Math.min(viewWeek-1, 13)]
              const actualW   = planW * (actualPct/100)
              const y         = yw(i)
              const active    = selAct === act.id

              return (
                <g key={act.id} onClick={()=>setSelAct(active?null:act.id)} style={{cursor:'pointer'}}>
                  {active&&<rect x={PL} y={y-2} width={W} height={ROW+4} fill="rgba(26,24,22,0.035)" rx={3}/>}
                  {/* Label */}
                  <text x={PL-6} y={y+ROW/2+4} textAnchor="end" fontSize={11} fill={active?'#1A1816':'#6B6560'} fontWeight={active?700:400}>
                    {bm?act.labelBm:act.label}
                  </text>
                  {/* Planned bar (background) */}
                  <rect x={planX} y={y+5} width={planW} height={ROW-10} fill="rgba(26,24,22,0.08)" rx={3}/>
                  {/* Actual fill */}
                  {actualPct>0&&(
                    <rect x={planX} y={y+5} width={actualW} height={ROW-10} fill={act.color} rx={3} fillOpacity={0.85}/>
                  )}
                  {/* Percentage label */}
                  {actualPct>=12&&(
                    <text x={planX+actualW-5} y={y+ROW/2+4} textAnchor="end" fontSize={9} fill="#fff" fontWeight="700">{actualPct}%</text>
                  )}
                  {actualPct===0&&(
                    <text x={planX+6} y={y+ROW/2+4} fontSize={9} fill="#9B948C">{bm?'Belum mulai':'Not started'}</text>
                  )}
                </g>
              )
            })}
          </svg>
        </div>

        {/* ── Milestone cards ───────────────────────────────────────── */}
        <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:10,marginBottom:14}}>
          {MILESTONES.map(ms=>{
            const c = MILESTONE_COLORS[ms.status]
            const icon = ms.status==='complete'?'✓':ms.status==='partial'?'~':'○'
            return (
              <div key={ms.id} style={{background:'#FFF',borderRadius:10,border:`1px solid ${c}30`,padding:'14px 16px'}}>
                <div style={{display:'flex',justifyContent:'space-between',marginBottom:8}}>
                  <span style={{fontSize:12,fontWeight:700,color:c}}>{ms.id}</span>
                  <span style={{fontSize:12,fontWeight:700,color:c}}>{icon}</span>
                </div>
                <p style={{fontSize:12.5,fontWeight:600,marginBottom:3}}>{bm?ms.labelBm:ms.label}</p>
                <p style={{fontSize:11,color:'#9B948C',marginBottom:8}}>Week {ms.week} · {ms.payment}% payment</p>
                <div style={{height:4,borderRadius:2,background:'rgba(26,24,22,0.08)'}}>
                  <div style={{height:'100%',borderRadius:2,background:c,width:ms.status==='complete'?'100%':ms.status==='partial'?'50%':'0%'}}/>
                </div>
                <div style={{display:'flex',justifyContent:'space-between',marginTop:5}}>
                  <span style={{fontSize:10.5,color:'#9B948C',textTransform:'capitalize'}}>{ms.status.replace('_',' ')}</span>
                  <span style={{fontSize:10.5,fontWeight:600,color:c}}>RM {(CONTRACT_RM*ms.payment/100).toLocaleString()}</span>
                </div>
              </div>
            )
          })}
        </div>

        {/* ── Activity detail panel (when selected) ─────────────────── */}
        {selAct&&(()=>{
          const act = ACTIVITIES.find(a=>a.id===selAct)!
          const curr = act.actual[Math.min(viewWeek-1,13)]
          const plan = viewWeek>=act.start&&viewWeek<=act.end?Math.round((viewWeek-act.start+1)/(act.end-act.start+1)*100):viewWeek>act.end?100:0
          const delta = curr - plan
          return (
            <div style={{background:'#FFF',borderRadius:12,border:`1px solid ${act.color}30`,padding:'16px 20px'}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:12}}>
                <div>
                  <p style={{fontSize:14,fontWeight:700,marginBottom:2}}>{bm?act.labelBm:act.label}</p>
                  <p style={{fontSize:11.5,color:'#9B948C'}}>Week {act.start} – {act.end} · {act.end-act.start+1} weeks planned</p>
                </div>
                <button onClick={()=>setSelAct(null)} style={{background:'none',border:'none',cursor:'pointer',fontSize:16,color:'#9B948C',padding:0}}>✕</button>
              </div>
              <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:12}}>
                {[
                  {l:bm?'Kemajuan Sebenar':'Actual Progress',v:`${curr}%`,c:curr>=plan?'#059669':'#DC2626'},
                  {l:bm?'Dirancang':'Planned at S'+viewWeek,v:`${plan}%`,c:'#6B6560'},
                  {l:bm?'Varians':'Variance',v:`${delta>=0?'+':''}${delta}pp`,c:delta>=0?'#059669':'#DC2626'},
                ].map(({l,v,c})=>(
                  <div key={l} style={{background:'#FAFAF8',borderRadius:8,padding:'12px'}}>
                    <p style={{fontSize:11,color:'#9B948C',marginBottom:4}}>{l}</p>
                    <p style={{fontSize:22,fontWeight:700,color:c,letterSpacing:'-0.04em'}}>{v}</p>
                  </div>
                ))}
              </div>
            </div>
          )
        })()}

      </div>
    </div>
  )
}
