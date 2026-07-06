import { useState, useEffect } from 'react'
import SiteNav from '../components/SiteNav'
import { api, ScheduleDto } from '../lib/api'

type Lang = 'en' | 'bm'
type ScanId = 'week1'|'week2'|'week3'|'week4'|'week5'

// ── Fallback (mirrors GET /schedule; used until first response / offline) ─────
const FALLBACK: ScheduleDto = {
  contract_myr: 2_500_000, weeks: 14, today_week: 6.8,
  activities: [
    {id:'A1',label:'Pile Ramming',      label_bm:'Pemancangan',          start:1, end:3,  color:'#1D4ED8', actual:{week1:88,week2:92, week3:100,week4:100,week5:100}},
    {id:'A2',label:'Structure Assembly',label_bm:'Pemasangan Struktur',  start:2, end:5,  color:'#7C3AED', actual:{week1:40,week2:76, week3:90, week4:97, week5:100}},
    {id:'A3',label:'Module Install',    label_bm:'Pemasangan Modul',     start:4, end:7,  color:'#059669', actual:{week1:0, week2:92, week3:94, week4:100,week5:100}},
    {id:'A4',label:'DC Cabling',        label_bm:'Pendawaian DC',        start:5, end:9,  color:'#D97706', actual:{week1:0, week2:75, week3:100,week4:100,week5:100}},
    {id:'A5',label:'HV/LV Wiring',      label_bm:'Pendawaian HV/LV',     start:8, end:12, color:'#EA580C', actual:{week1:0, week2:0,  week3:0,  week4:0,  week5:22}},
    {id:'A6',label:'Testing & Comm.',   label_bm:'Ujian & Pentauliahan', start:11,end:14, color:'#DC2626', actual:{week1:0, week2:0,  week3:0,  week4:0,  week5:0}},
  ],
  milestones: [
    {id:'MS-1',name:'Foundation Complete',name_bm:'Asas Siap',    week:3, payment_pct:20,status:'complete'},
    {id:'MS-2',name:'Structural Complete',name_bm:'Struktur Siap',week:6, payment_pct:30,status:'complete'},
    {id:'MS-3',name:'Electrical Complete',name_bm:'Elektrik Siap',week:9, payment_pct:30,status:'partial'},
    {id:'MS-4',name:'Commissioning',      name_bm:'Pentauliahan', week:14,payment_pct:20,status:'upcoming'},
  ],
  milestone_progress: {},
  s_curve: { planned:[],actual:[],forecast:[],dates:[],today_week:6.8 },
  deviation_history: [],
}

const SCAN_VIEWS: {scan:ScanId;label:string;date:string;week:number}[] = [
  {scan:'week1',label:'S1',date:'May 20',week:2},
  {scan:'week2',label:'S2',date:'May 27',week:3},
  {scan:'week3',label:'S3',date:'Jun 3', week:4},
  {scan:'week4',label:'S4',date:'Jun 10',week:5},
  {scan:'week5',label:'S5',date:'Jun 17',week:6},
]

// Gantt chart constants
const PL=128, PT=32, PB=36, ROW=30, GAP=6, W=680
const MILESTONE_COLORS: Record<'complete'|'partial'|'upcoming',string> = {
  complete:'#059669', partial:'#D97706', upcoming:'#9B948C',
}

export default function SchedulesPage() {
  const [lang, setLang]   = useState<Lang>('en')
  const bm = lang === 'bm'
  const [sched, setSched] = useState<ScheduleDto>(FALLBACK)
  const [online, setOnline] = useState<boolean|null>(null)
  const [selAct, setSelAct] = useState<string|null>(null)
  const [view, setView]     = useState<typeof SCAN_VIEWS[number]>(SCAN_VIEWS[4])

  useEffect(() => {
    api.schedule()
      .then(d => { setSched(d); setOnline(true) })
      .catch(() => setOnline(false))
  }, [])

  const WEEKS = sched.weeks
  const TODAY = sched.today_week
  const xs = (w:number) => PL + (w/WEEKS)*W
  const yw = (i:number) => PT + i*(ROW+GAP)
  const tvW = PL + W + 24
  const tvH = PT + sched.activities.length*(ROW+GAP) + PB

  const totalPaid   = sched.milestones.filter(m=>m.status==='complete').reduce((s,m)=>s+m.payment_pct,0)
  const totalPaidRm = sched.contract_myr * totalPaid / 100
  const nextMs      = sched.milestones.find(m=>m.status!=='complete')

  return (
    <div className="page-enter" style={{minHeight:'100vh',display:'flex',flexDirection:'column',fontFamily:"'Inter',-apple-system,sans-serif",color:'#1A1816',background:'#F0EFED'}}>
      <SiteNav active='schedules' lang={lang} onLangChange={setLang} subnav={
        online===false
          ? <span style={{fontSize:11,color:'#9B948C',background:'rgba(26,24,22,0.05)',border:'1px solid rgba(26,24,22,0.10)',padding:'3px 10px',borderRadius:12,fontWeight:600}}>○ Offline — cached</span>
          : <span style={{fontSize:11,color:'#059669',background:'#F0FDF4',border:'1px solid #BBF7D0',padding:'3px 10px',borderRadius:12,fontWeight:600}}>● API</span>
      }/>

      <div style={{padding:'16px 24px',maxWidth:1380,margin:'0 auto',width:'100%'}}>

        {/* ── KPI bar ─────────────────────────────────────────────── */}
        <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:10,marginBottom:16}}>
          {[
            {l:bm?'Nilai Kontrak':'Contract Value', v:`RM ${sched.contract_myr.toLocaleString()}`, sub:'SEN-EPCC-2026-01', c:'#1A1816'},
            {l:bm?'Dibayar':'Paid to Date', v:`RM ${totalPaidRm.toLocaleString()}`, sub:`${totalPaid}% of contract value`, c:'#059669'},
            {l:bm?'Pencapaian Seterusnya':'Next Milestone', v:nextMs?`${nextMs.id} · Wk ${nextMs.week}`:'—', sub:nextMs?`${bm?nextMs.name_bm:nextMs.name} · ${nextMs.payment_pct}%`:'All complete', c:'#D97706'},
            {l:bm?'Tempoh Baki':'Remaining', v:`${(WEEKS-TODAY).toFixed(1)} weeks`, sub:`${WEEKS} week schedule`, c:'#1A1816'},
          ].map(k=>(
            <div key={k.l} className="widget" style={{background:'#FFF',borderRadius:10,border:'1px solid rgba(26,24,22,0.08)',padding:'14px 16px'}}>
              <p style={{fontSize:11,color:'#9B948C',marginBottom:6,fontWeight:500}}>{k.l}</p>
              <p style={{fontSize:22,fontWeight:700,color:k.c,letterSpacing:'-0.03em',lineHeight:1.1,marginBottom:3}}>{k.v}</p>
              <p style={{fontSize:11,color:'#9B948C'}}>{k.sub}</p>
            </div>
          ))}
        </div>

        {/* ── Gantt chart ─────────────────────────────────────────── */}
        <div className="widget" style={{background:'#FFF',borderRadius:12,border:'1px solid rgba(26,24,22,0.08)',padding:'20px',marginBottom:14}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:16,flexWrap:'wrap',gap:10}}>
            <div>
              <p style={{fontSize:14,fontWeight:700,marginBottom:2}}>{bm?'Carta Gantt Pembinaan':'Construction Schedule Gantt'}</p>
              <p style={{fontSize:11.5,color:'#9B948C'}}>{bm?'Klik aktiviti untuk lihat butiran':'Click an activity to see details · Scan markers show drone flight dates'}</p>
            </div>
            <div style={{display:'flex',gap:14,alignItems:'center',fontSize:11}}>
              <div style={{display:'flex',alignItems:'center',gap:5}}><div style={{width:20,height:3,background:'rgba(26,24,22,0.2)',borderRadius:1}}/><span style={{color:'#9B948C'}}>{bm?'Dirancang':'Planned'}</span></div>
              <div style={{display:'flex',alignItems:'center',gap:5}}><div style={{width:20,height:8,background:'#1D4ED8',borderRadius:2,opacity:0.7}}/><span style={{color:'#9B948C'}}>{bm?'Sebenar':'Actual'}</span></div>
              <div style={{display:'flex',alignItems:'center',gap:5}}><div style={{width:1,height:14,background:'#1A1816'}}/><span style={{color:'#9B948C'}}>TODAY</span></div>
            </div>
          </div>

          {/* Scan selector */}
          <div style={{display:'flex',gap:6,marginBottom:16,alignItems:'center',flexWrap:'wrap'}}>
            <span style={{fontSize:11.5,color:'#9B948C',marginRight:4}}>{bm?'Imbasan:':'Scan view:'}</span>
            {SCAN_VIEWS.map(sv=>(
              <button key={sv.scan} onClick={()=>setView(sv)}
                style={{padding:'4px 10px',borderRadius:5,border:`1px solid ${view.scan===sv.scan?'#1A1816':'rgba(26,24,22,0.12)'}`,background:view.scan===sv.scan?'#1A1816':'#FFF',color:view.scan===sv.scan?'#FFF':'#6B6560',fontSize:11.5,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
                {sv.label} · {sv.date}
              </button>
            ))}
          </div>

          <svg viewBox={`0 0 ${tvW} ${tvH}`} style={{width:'100%',display:'block',overflow:'visible'}}>
            {Array.from({length:WEEKS},(_,i)=>i+1).map(w=>(
              <g key={w}>
                <line x1={xs(w)} y1={PT-18} x2={xs(w)} y2={tvH-PB} stroke="rgba(26,24,22,0.05)" strokeWidth={1}/>
                {[1,3,5,7,9,11,13,14].includes(w)&&(
                  <text x={xs(w)} y={tvH-PB+14} textAnchor="middle" fontSize={8.5} fill="#9B948C">Wk{w}</text>
                )}
              </g>
            ))}

            {sched.milestones.map(ms=>(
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

            {SCAN_VIEWS.filter(sv=>sv.week<=view.week).map(sv=>(
              <g key={sv.scan}>
                <line x1={xs(sv.week)} y1={PT} x2={xs(sv.week)} y2={tvH-PB}
                  stroke="#1D4ED8" strokeWidth={1} strokeDasharray="3,2" opacity={0.4}/>
                <rect x={xs(sv.week)-9} y={PT-13} width={18} height={11} rx={2} fill="#1D4ED8" opacity={0.85}/>
                <text x={xs(sv.week)} y={PT-4} textAnchor="middle" fontSize={8} fill="#FFF" fontWeight="700">{sv.label}</text>
              </g>
            ))}

            <line x1={xs(TODAY)} y1={PT-18} x2={xs(TODAY)} y2={tvH-PB} stroke="#1A1816" strokeWidth={2} strokeDasharray="6,3"/>
            <text x={xs(TODAY)+4} y={PT-8} fontSize={8} fill="#1A1816" fontWeight="700">TODAY</text>

            {sched.activities.map((act,i)=>{
              const planX = xs(act.start-1)
              const planW = xs(act.end) - xs(act.start-1)
              const actualPct = act.actual[view.scan] ?? 0
              const actualW   = planW * (actualPct/100)
              const y         = yw(i)
              const active    = selAct === act.id
              const started   = actualPct > 0

              return (
                <g key={act.id} onClick={()=>setSelAct(active?null:act.id)} style={{cursor:'pointer'}}>
                  {active&&<rect x={PL} y={y-2} width={W} height={ROW+4} fill="rgba(26,24,22,0.035)" rx={3}/>}
                  <text x={PL-6} y={y+ROW/2+4} textAnchor="end" fontSize={11} fill={active?'#1A1816':'#6B6560'} fontWeight={active?700:400}>
                    {bm?act.label_bm:act.label}
                  </text>
                  <rect x={planX} y={y+5} width={planW} height={ROW-10} fill="rgba(26,24,22,0.08)" rx={3}/>
                  {started&&(
                    <rect x={planX} y={y+5} width={actualW} height={ROW-10} fill={act.color} rx={3} fillOpacity={0.85}/>
                  )}
                  {actualPct>=12&&(
                    <text x={planX+actualW-5} y={y+ROW/2+4} textAnchor="end" fontSize={9} fill="#fff" fontWeight="700">{actualPct}%</text>
                  )}
                  {!started&&(
                    <text x={planX+6} y={y+ROW/2+4} fontSize={9} fill="#9B948C">{bm?'Belum mulai':'Not started'}</text>
                  )}
                </g>
              )
            })}
          </svg>
        </div>

        {/* ── Milestone cards ─────────────────────────────────────── */}
        <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:10,marginBottom:14}}>
          {sched.milestones.map(ms=>{
            const c = MILESTONE_COLORS[ms.status]
            const icon = ms.status==='complete'?'✓':ms.status==='partial'?'~':'○'
            return (
              <div key={ms.id} className="widget" style={{background:'#FFF',borderRadius:10,border:`1px solid ${c}30`,padding:'14px 16px'}}>
                <div style={{display:'flex',justifyContent:'space-between',marginBottom:8}}>
                  <span style={{fontSize:12,fontWeight:700,color:c}}>{ms.id}</span>
                  <span style={{fontSize:12,fontWeight:700,color:c}}>{icon}</span>
                </div>
                <p style={{fontSize:12.5,fontWeight:600,marginBottom:3}}>{bm?ms.name_bm:ms.name}</p>
                <p style={{fontSize:11,color:'#9B948C',marginBottom:8}}>Week {ms.week} · {ms.payment_pct}% payment</p>
                <div style={{height:4,borderRadius:2,background:'rgba(26,24,22,0.08)'}}>
                  <div style={{height:'100%',borderRadius:2,background:c,width:ms.status==='complete'?'100%':ms.status==='partial'?'50%':'0%'}}/>
                </div>
                <div style={{display:'flex',justifyContent:'space-between',marginTop:5}}>
                  <span style={{fontSize:10.5,color:'#9B948C',textTransform:'capitalize'}}>{ms.status}</span>
                  <span style={{fontSize:10.5,fontWeight:600,color:c}}>RM {(sched.contract_myr*ms.payment_pct/100).toLocaleString()}</span>
                </div>
              </div>
            )
          })}
        </div>

        {/* ── Activity detail panel ───────────────────────────────── */}
        {selAct&&(()=>{
          const act = sched.activities.find(a=>a.id===selAct)!
          const curr = act.actual[view.scan] ?? 0
          const plan = view.week>=act.start&&view.week<=act.end
            ? Math.round((view.week-act.start+1)/(act.end-act.start+1)*100)
            : view.week>act.end ? 100 : 0
          const delta = curr - plan
          return (
            <div className="widget" style={{background:'#FFF',borderRadius:12,border:`1px solid ${act.color}30`,padding:'16px 20px'}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:12}}>
                <div>
                  <p style={{fontSize:14,fontWeight:700,marginBottom:2}}>{bm?act.label_bm:act.label}</p>
                  <p style={{fontSize:11.5,color:'#9B948C'}}>Week {act.start} – {act.end} · {act.end-act.start+1} weeks planned</p>
                </div>
                <button onClick={()=>setSelAct(null)} style={{background:'none',border:'none',cursor:'pointer',fontSize:16,color:'#9B948C',padding:0}}>✕</button>
              </div>
              <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:12}}>
                {[
                  {l:bm?'Kemajuan Sebenar':'Actual Progress', v:`${curr}%`, c:curr>=plan?'#059669':'#DC2626'},
                  {l:bm?'Dirancang':`Planned at ${view.label}`, v:`${plan}%`, c:'#6B6560'},
                  {l:bm?'Varians':'Variance', v:`${delta>=0?'+':''}${delta}pp`, c:delta>=0?'#059669':'#DC2626'},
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
