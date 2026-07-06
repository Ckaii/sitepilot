import { useState, useEffect, ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import SiteNav from '../components/SiteNav'
import { api as apiClient } from '../lib/api'

const API = 'http://localhost:8000'
type ScanId   = 'week1' | 'week2' | 'week3' | 'week4' | 'week5'
type Severity = 'high' | 'medium' | 'low'
type Lang     = 'en' | 'bm'
type WOStatus = 'open' | 'in_progress' | 'resolved'

interface Deviation { id:string;type:string;location:string;severity:Severity;delay_days:number;exposure_myr:number;milestone_at_risk:string;milestone_name:string;detail:Record<string,unknown> }
interface Notice    { draft_id:string;dev_id:string;type:string;severity:string;status:string;notice:string;guardrail:{ok:boolean;reason:string|null} }
interface PipelineSummary { total_deviations:number;total_exposure_myr:number;approved_notices:number;blocked_notices:number }
interface WorkOrder { id:string;devId:string;scan:ScanId;type:string;location:string;severity:Severity;priority:'urgent'|'high'|'medium'|'low';status:WOStatus;exposure_myr:number;milestone:string;createdAt:string;updatedAt:string }

// ── Static data ───────────────────────────────────────────────────────────────

const S_CURVE = {
  planned:  [0,5,12,20,28,37,47,55,63,72,80,88,94,98,100] as number[],
  actual:   [0,4,10,16,24,33,43,null,null,null,null,null,null,null,null] as (number|null)[],
  forecast: [null,null,null,null,null,null,43,52,62,71,80,88,94,97,100] as (number|null)[],
  ms: [{w:3,label:'MS-1',pct:20,pay:'20%'},{w:6,label:'MS-2',pct:47,pay:'30%'},{w:9,label:'MS-3',pct:72,pay:'30%'},{w:14,label:'MS-4',pct:100,pay:'20%'}],
  dates: ['May 6','May 13','May 20','May 27','Jun 3','Jun 10','Jun 17','Jun 24','Jul 1','Jul 8','Jul 15','Jul 22','Jul 29','Aug 5','Aug 12'],
  todayW: 6.8,
}
const SCAN_PW: Record<ScanId,number> = { week1:2,week2:3,week3:4,week4:5,week5:6 }

const PROGRESS_TABLE: Record<ScanId,{act:string;actBm:string;actual:number;planned:number;last7d:number}[]> = {
  week1:[{act:'Pile Ramming',actBm:'Pemancangan',actual:88,planned:100,last7d:15},{act:'Structure Assembly',actBm:'Pemasangan Struktur',actual:40,planned:75,last7d:20},{act:'Module Installation',actBm:'Pemasangan Modul',actual:0,planned:0,last7d:0},{act:'Cable Installation',actBm:'Pendawaian',actual:0,planned:0,last7d:0}],
  week2:[{act:'Pile Ramming',actBm:'Pemancangan',actual:92,planned:100,last7d:4},{act:'Structure Assembly',actBm:'Pemasangan Struktur',actual:76,planned:100,last7d:36},{act:'Module Installation',actBm:'Pemasangan Modul',actual:92,planned:100,last7d:92},{act:'Cable Installation',actBm:'Pendawaian',actual:75,planned:100,last7d:75}],
  week3:[{act:'Pile Ramming',actBm:'Pemancangan',actual:100,planned:100,last7d:8},{act:'Structure Assembly',actBm:'Pemasangan Struktur',actual:90,planned:100,last7d:14},{act:'Module Installation',actBm:'Pemasangan Modul',actual:94,planned:100,last7d:2},{act:'Cable Installation',actBm:'Pendawaian',actual:100,planned:100,last7d:25}],
  week4:[{act:'Pile Ramming',actBm:'Pemancangan',actual:100,planned:100,last7d:0},{act:'Structure Assembly',actBm:'Pemasangan Struktur',actual:97,planned:100,last7d:7},{act:'Module Installation',actBm:'Pemasangan Modul',actual:100,planned:100,last7d:6},{act:'Cable Installation',actBm:'Pendawaian',actual:100,planned:100,last7d:0}],
  week5:[{act:'Pile Ramming',actBm:'Pemancangan',actual:100,planned:100,last7d:0},{act:'Structure Assembly',actBm:'Pemasangan Struktur',actual:100,planned:100,last7d:3},{act:'Module Installation',actBm:'Pemasangan Modul',actual:100,planned:100,last7d:0},{act:'Cable Installation',actBm:'Pendawaian',actual:100,planned:100,last7d:0},{act:'Electrical Work',actBm:'Kerja Elektrik',actual:22,planned:40,last7d:22}],
}

const DEVIATION_HISTORY = [
  {scan:'week1' as ScanId,label:'S1 · May 20',high:0,medium:1,low:0},
  {scan:'week2' as ScanId,label:'S2 · May 27',high:2,medium:1,low:0},
  {scan:'week3' as ScanId,label:'S3 · Jun 3', high:0,medium:0,low:1},
  {scan:'week4' as ScanId,label:'S4 · Jun 10',high:0,medium:0,low:0},
  {scan:'week5' as ScanId,label:'S5 · Jun 17',high:0,medium:0,low:0},
]

const ARRAY_STATUS: Record<ScanId,Record<string,{panels:number;pilesOk:number}>> = {
  week1:{A1:{panels:24,pilesOk:2},A2:{panels:24,pilesOk:3},B1:{panels:24,pilesOk:3},B2:{panels:24,pilesOk:3}},
  week2:{A1:{panels:24,pilesOk:2},A2:{panels:24,pilesOk:3},B1:{panels:24,pilesOk:3},B2:{panels:20,pilesOk:3}},
  week3:{A1:{panels:24,pilesOk:3},A2:{panels:24,pilesOk:3},B1:{panels:24,pilesOk:3},B2:{panels:22,pilesOk:3}},
  week4:{A1:{panels:24,pilesOk:3},A2:{panels:24,pilesOk:3},B1:{panels:24,pilesOk:3},B2:{panels:24,pilesOk:3}},
  week5:{A1:{panels:24,pilesOk:3},A2:{panels:24,pilesOk:3},B1:{panels:24,pilesOk:3},B2:{panels:24,pilesOk:3}},
}

const SCAN_META: Record<ScanId,{label:string;labelBm:string;date:string;dateBm:string;desc:string;descBm:string;panels:number;cables:number;pilesOk:number;anomalies:{x:number;y:number;sev:Severity}[]}> = {
  week1:{label:'S1 — Foundation Piling',labelBm:'S1 — Pemancangan Asas',date:'May 20, 2026',dateBm:'20 Mei 2026',desc:'Piling 53/60 · A1-P3 offset 1.8m',descBm:'Pemancangan 53/60 · A1-P3 offset 1.8m',panels:96,cables:4,pilesOk:11,anomalies:[{x:168,y:72,sev:'medium'}]},
  week2:{label:'S2 — Structural Install',labelBm:'S2 — Pemasangan Struktur',date:'May 27, 2026',dateBm:'27 Mei 2026',desc:'92/96 panels · 3 deviations · C-04 absent',descBm:'92/96 panel · 3 sisihan · C-04 tiada',panels:92,cables:3,pilesOk:11,anomalies:[{x:168,y:72,sev:'high'},{x:375,y:195,sev:'medium'},{x:250,y:127,sev:'high'}]},
  week3:{label:'S3 — Pre-electrical',labelBm:'S3 — Pra-elektrik',date:'Jun 3, 2026',dateBm:'3 Jun 2026',desc:'All piles clear · A1-P3 residual 0.22m',descBm:'Semua cerucuk OK · sisa A1-P3 0.22m',panels:94,cables:4,pilesOk:12,anomalies:[{x:168,y:72,sev:'low'}]},
  week4:{label:'S4 — Structural Complete',labelBm:'S4 — Struktur Siap',date:'Jun 10, 2026',dateBm:'10 Jun 2026',desc:'96/96 panels · all piles · all cables',descBm:'96/96 panel · semua cerucuk · semua kabel',panels:96,cables:4,pilesOk:12,anomalies:[]},
  week5:{label:'S5 — Electrical Start',labelBm:'S5 — Mula Elektrik',date:'Jun 17, 2026',dateBm:'17 Jun 2026',desc:'Structural sign-off · electrical 22%',descBm:'Pengesahan struktur · elektrik 22%',panels:96,cables:4,pilesOk:12,anomalies:[]},
}

const MILESTONE_PROGRESS: Record<ScanId,Record<string,number>> = {
  week1:{'MS-1':55,'MS-2':20,'MS-3':10,'MS-4':0},
  week2:{'MS-1':62,'MS-2':35,'MS-3':20,'MS-4':0},
  week3:{'MS-1':75,'MS-2':50,'MS-3':30,'MS-4':0},
  week4:{'MS-1':95,'MS-2':70,'MS-3':45,'MS-4':0},
  week5:{'MS-1':100,'MS-2':88,'MS-3':62,'MS-4':0},
}
const MILESTONES = [
  {id:'MS-1',name:'Foundation Complete',nameBm:'Asas Siap',pct:20},
  {id:'MS-2',name:'Structural Complete',nameBm:'Struktur Siap',pct:30},
  {id:'MS-3',name:'Electrical Complete',nameBm:'Elektrik Siap',pct:30},
  {id:'MS-4',name:'Commissioning',nameBm:'Pentauliahan',pct:20},
]

const SEV_COLOR:Record<Severity,string>={high:'#DC2626',medium:'#D97706',low:'#059669'}
const SEV_BG   :Record<Severity,string>={high:'#FEF2F2',medium:'#FFFBEB',low:'#F0FDF4'}
const TYPE_EN  :Record<string,string>={pile_offset:'Pile offset',panel_count_shortfall:'Panel shortfall',missing_cable:'Missing cable'}
const TYPE_BM  :Record<string,string>={pile_offset:'Offset cerucuk',panel_count_shortfall:'Kekurangan panel',missing_cable:'Kabel hilang'}
const PRIO     :Record<Severity,WorkOrder['priority']>={high:'urgent',medium:'high',low:'medium'}
const ALL_SCANS:ScanId[]=['week1','week2','week3','week4','week5']
const WO_ST    :Record<WOStatus,{bg:string;color:string;border:string}>={open:{bg:'#FEF2F2',color:'#DC2626',border:'#FECACA'},in_progress:{bg:'#FFF7ED',color:'#EA580C',border:'#FED7AA'},resolved:{bg:'#F0FDF4',color:'#16A34A',border:'#BBF7D0'}}

// ── Widget wrapper (dashboard card) ───────────────────────────────────────────

function Widget({ title, subtitle, toolbar, children, style }: { title:string; subtitle?:string; toolbar?:ReactNode; children:ReactNode; style?:React.CSSProperties }) {
  return (
    <div className="widget" style={{ background:'#FFFFFF',borderRadius:12,border:'1px solid rgba(26,24,22,0.08)',overflow:'hidden',display:'flex',flexDirection:'column',...style }}>
      <div style={{ display:'flex',alignItems:'center',justifyContent:'space-between',padding:'13px 16px 8px',flexShrink:0 }}>
        <div>
          <p style={{ fontSize:13,fontWeight:600,color:'#1A1816' }}>{title}</p>
          {subtitle&&<p style={{ fontSize:11,color:'#9B948C',marginTop:1 }}>{subtitle}</p>}
        </div>
        <div style={{ display:'flex',alignItems:'center',gap:10 }}>
          {toolbar}
          <div style={{ display:'flex',gap:6,color:'#C4BEB8' }}>
            <span style={{ cursor:'pointer',fontSize:13,userSelect:'none' }}>⟳</span>
            <span style={{ cursor:'pointer',fontSize:12,userSelect:'none',letterSpacing:'-1px' }}>⠿</span>
            <span style={{ cursor:'pointer',fontSize:14,userSelect:'none' }}>⋮</span>
          </div>
        </div>
      </div>
      <div style={{ padding:'0 12px 12px',flex:1 }}>{children}</div>
    </div>
  )
}

// ── S-Curve SVG ───────────────────────────────────────────────────────────────

function SCurve({ lang, activeScan }: { lang:Lang; activeScan:ScanId }) {
  const t   = lang==='bm'
  const PL=52,PT=24,PB=42,H=185
  const PW=640
  const TVW=PW+PL+18, TVH=H+PT+PB
  const N=14
  const xs=(w:number)=>PL+(w/N)*PW
  const ys=(p:number)=>PT+H-(p/100)*H
  const toPath=(arr:(number|null)[])=>arr.reduce<string>((acc,v,i)=>v!=null?acc+`${i===0||arr[i-1]==null?'M':'L'}${xs(i).toFixed(1)},${ys(v).toFixed(1)} `:acc,'')
  const barW=PW/N*0.45
  const inc=S_CURVE.planned.map((p,i)=>i===0?0:p-S_CURVE.planned[i-1])
  const aPW=SCAN_PW[activeScan]
  const actualV=S_CURVE.actual[aPW]
  const plannedV=S_CURVE.planned[aPW]
  const delta=actualV!=null?actualV-plannedV:null
  return (
    <svg viewBox={`0 0 ${TVW} ${TVH}`} style={{width:'100%',display:'block'}}>
      {[0,25,50,75,100].map(p=>(
        <g key={p}>
          <line x1={PL} y1={ys(p)} x2={PL+PW} y2={ys(p)} stroke="rgba(26,24,22,0.06)" strokeWidth="1"/>
          <text x={PL-5} y={ys(p)+4} textAnchor="end" fontSize="9" fill="#9B948C">{p}%</text>
        </g>
      ))}
      {[0,2,4,6,8,10,12,14].map(w=>(
        <line key={w} x1={xs(w)} y1={PT} x2={xs(w)} y2={PT+H} stroke="rgba(26,24,22,0.04)" strokeWidth="1"/>
      ))}
      {/* Weekly increment bars */}
      {inc.map((v,i)=>i===0?null:(
        <rect key={i} x={xs(i)-barW/2} y={ys(v)} width={barW} height={(v/100)*H} fill="rgba(30,64,175,0.08)" rx="1"/>
      ))}
      {/* TODAY */}
      <line x1={xs(S_CURVE.todayW)} y1={PT} x2={xs(S_CURVE.todayW)} y2={PT+H} stroke="#9B948C" strokeWidth="1.2" strokeDasharray="5,3"/>
      <text x={xs(S_CURVE.todayW)+3} y={PT+10} fontSize="8.5" fill="#9B948C" fontWeight="600">{t?'HARI INI':'TODAY'}</text>
      {/* Active scan line */}
      <line x1={xs(aPW)} y1={PT} x2={xs(aPW)} y2={PT+H} stroke="#1D4ED8" strokeWidth="1" strokeDasharray="3,2" opacity="0.4"/>
      {/* Forecast */}
      <path d={toPath(S_CURVE.forecast)} fill="none" stroke="#D97706" strokeWidth="1.8" strokeDasharray="6,3"/>
      {/* Planned */}
      <path d={toPath(S_CURVE.planned.map(v=>v))} fill="none" stroke="#6B7280" strokeWidth="2"/>
      {/* Actual */}
      <path d={toPath(S_CURVE.actual)} fill="none" stroke="#1D4ED8" strokeWidth="2.5"/>
      {S_CURVE.actual.map((v,i)=>v!=null?<circle key={i} cx={xs(i)} cy={ys(v)} r="4" fill="#1D4ED8" stroke="#FFF" strokeWidth="1.5"/>:null)}
      {/* Milestone markers */}
      {S_CURVE.ms.map(ms=>{const cx=xs(ms.w),cy=ys(ms.pct);return(
        <g key={ms.label}>
          <polygon points={`${cx},${cy-7} ${cx+7},${cy} ${cx},${cy+7} ${cx-7},${cy}`} fill="#6B7280"/>
          <text x={cx} y={cy-11} textAnchor="middle" fontSize="8.5" fill="#4B5563" fontWeight="700">{ms.label}</text>
          <text x={cx} y={cy+18} textAnchor="middle" fontSize="7.5" fill="#9B948C">{ms.pay}</text>
        </g>
      )})}
      {/* Axes */}
      <line x1={PL} y1={PT} x2={PL} y2={PT+H} stroke="rgba(26,24,22,0.15)" strokeWidth="1"/>
      <line x1={PL} y1={PT+H} x2={PL+PW} y2={PT+H} stroke="rgba(26,24,22,0.15)" strokeWidth="1"/>
      {/* X labels */}
      {[0,2,4,6,8,10,12,14].map(w=>(
        <text key={w} x={xs(w)} y={PT+H+13} textAnchor="middle" fontSize="8.5" fill="#9B948C">{S_CURVE.dates[w]}</text>
      ))}
      {/* Legend */}
      <g transform={`translate(${PL+8},${PT+7})`}>
        <line x1="0" y1="5" x2="16" y2="5" stroke="#6B7280" strokeWidth="2"/>
        <text x="20" y="9" fontSize="9" fill="#6B6560">{t?'Jadual':'Schedule'}</text>
        <line x1="65" y1="5" x2="81" y2="5" stroke="#1D4ED8" strokeWidth="2.5"/>
        <circle cx="73" cy="5" r="3" fill="#1D4ED8"/>
        <text x="85" y="9" fontSize="9" fill="#6B6560">{t?'Sebenar':'Actual'}</text>
        <line x1="133" y1="5" x2="149" y2="5" stroke="#D97706" strokeWidth="1.8" strokeDasharray="5,3"/>
        <text x="153" y="9" fontSize="9" fill="#6B6560">{t?'Ramalan':'Forecast'}</text>
        <rect x="193" y="0" width="9" height="9" fill="rgba(30,64,175,0.15)" rx="1"/>
        <text x="205" y="9" fontSize="9" fill="#6B6560">{t?'Minggu':'Weekly'}</text>
      </g>
      {/* Delta badge */}
      {delta!=null&&(
        <g transform={`translate(${PL+PW-3},${PT+8})`}>
          <text textAnchor="end" fontSize="10" fontWeight="700" fill={delta<-2?'#DC2626':'#059669'}>
            {delta<-2?`▼ ${Math.abs(delta).toFixed(0)}pp ${t?'lewat':'behind plan'}`:`▲ ${t?'ikut jadual':'on track'}`}
          </text>
        </g>
      )}
    </svg>
  )
}

// ── Progress Table ────────────────────────────────────────────────────────────

function ProgressTable({ scan, lang }: { scan:ScanId; lang:Lang }) {
  const bm=lang==='bm'
  const rows=PROGRESS_TABLE[scan]
  return (
    <table style={{width:'100%',borderCollapse:'collapse',fontSize:12}}>
      <thead>
        <tr style={{borderBottom:'1px solid rgba(26,24,22,0.08)'}}>
          {[bm?'Aktiviti Jadual':'Schedule Activity', bm?'Kemajuan':'Progress', bm?'7 Hari Lalu':'Last 7 days', bm?'Dirancang':'Planned', bm?'Varians':'Variance'].map(h=>(
            <th key={h} style={{padding:'7px 8px',textAlign:'left',fontSize:10.5,fontWeight:600,color:'#9B948C',textTransform:'uppercase',letterSpacing:'0.04em',whiteSpace:'nowrap'}}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r,i)=>{
          const variance=r.actual-r.planned
          const ok=variance>=0||r.planned===0
          return (
            <tr key={i} style={{borderBottom:i<rows.length-1?'1px solid rgba(26,24,22,0.05)':'none'}}>
              <td style={{padding:'9px 8px',color:'#1A1816',fontWeight:500}}>{bm?r.actBm:r.act}</td>
              <td style={{padding:'9px 8px'}}>
                <div style={{display:'flex',alignItems:'center',gap:8}}>
                  <div style={{width:80,height:4,background:'rgba(26,24,22,0.08)',borderRadius:2,overflow:'hidden',flexShrink:0}}>
                    <div style={{height:'100%',width:`${r.actual}%`,background:r.actual===100?'#059669':r.actual>80?'#1D4ED8':'#D97706',borderRadius:2}}/>
                  </div>
                  <span style={{fontSize:12,fontWeight:600,color:'#1A1816',minWidth:32}}>{r.actual}%</span>
                </div>
              </td>
              <td style={{padding:'9px 8px',color:'#6B6560'}}>{r.last7d>0?`+${r.last7d}%`:'0%'}</td>
              <td style={{padding:'9px 8px',color:'#6B6560'}}>{r.planned}%</td>
              <td style={{padding:'9px 8px',fontWeight:600,color:ok?'#6B6560':'#DC2626'}}>
                {r.planned===0?'—':ok?'0%':`${variance.toFixed(2)}%`}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

// ── Satellite mini-map ────────────────────────────────────────────────────────

// ESRI World Imagery static export — no API key, public service
const SAT_BBOX = { W:101.9648, S:2.7258, E:101.9692, N:2.7302 }
const SAT_W=500, SAT_H=230
const SAT_IMG=`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${SAT_BBOX.W},${SAT_BBOX.S},${SAT_BBOX.E},${SAT_BBOX.N}&bboxSR=4326&size=${SAT_W},${SAT_H}&format=png32&f=image`

const ARRAY_ZONES_MINI: Record<string,[number,number][]> = {
  A1:[[2.7300,101.9650],[2.7300,101.9669],[2.7282,101.9669],[2.7282,101.9650]],
  A2:[[2.7300,101.9671],[2.7300,101.9690],[2.7282,101.9690],[2.7282,101.9671]],
  B1:[[2.7280,101.9650],[2.7280,101.9669],[2.7260,101.9669],[2.7260,101.9650]],
  B2:[[2.7280,101.9671],[2.7280,101.9690],[2.7260,101.9690],[2.7260,101.9671]],
}
const DEV_POS: Record<ScanId,{lat:number;lon:number;sev:Severity}[]> = {
  week1:[{lat:2.7295,lon:101.9658,sev:'medium'}],
  week2:[{lat:2.7295,lon:101.9658,sev:'high'},{lat:2.7268,lon:101.9681,sev:'high'},{lat:2.7291,lon:101.9669,sev:'medium'}],
  week3:[{lat:2.7295,lon:101.9658,sev:'low'}],
  week4:[],week5:[],
}

const llToXY=(lat:number,lon:number):[number,number]=>[
  (lon-SAT_BBOX.W)/(SAT_BBOX.E-SAT_BBOX.W)*SAT_W,
  (SAT_BBOX.N-lat)/(SAT_BBOX.N-SAT_BBOX.S)*SAT_H,
]

function miniArrayColor(scan:ScanId,arr:string):string {
  const d=ARRAY_STATUS[scan][arr]
  if(d.panels<20||d.pilesOk<2) return '#DC2626'
  if(d.panels<24||d.pilesOk<3) return '#D97706'
  return '#059669'
}

function ScanPreview({ scan, lang }: { scan:ScanId; lang:Lang }) {
  const meta=SCAN_META[scan]
  const bm=lang==='bm'
  const nav=useNavigate()
  return (
    <div style={{position:'relative',borderRadius:6,overflow:'hidden',height:230,cursor:'pointer'}}
      onClick={()=>nav('/map')} title={bm?'Buka peta interaktif':'Open interactive map'}>
      <img src={SAT_IMG} alt="Satellite" style={{width:'100%',height:'100%',objectFit:'cover',display:'block'}}/>
      <svg viewBox={`0 0 ${SAT_W} ${SAT_H}`} style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'}}>
        {Object.entries(ARRAY_ZONES_MINI).map(([arr,coords])=>{
          const col=miniArrayColor(scan,arr)
          const pts=coords.map(([la,lo])=>llToXY(la,lo).join(',')).join(' ')
          const [cx,cy]=llToXY((coords[0][0]+coords[2][0])/2,(coords[0][1]+coords[2][1])/2)
          return (
            <g key={arr}>
              <polygon points={pts} fill={col} fillOpacity={0.22} stroke={col} strokeWidth={1.5}/>
              <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle" fontSize={11} fill="#fff" fontWeight="700">{arr}</text>
            </g>
          )
        })}
        {DEV_POS[scan].map((d,i)=>(
          <circle key={i} cx={llToXY(d.lat,d.lon)[0]} cy={llToXY(d.lat,d.lon)[1]} r={7}
            fill={SEV_COLOR[d.sev]} fillOpacity={0.9} stroke="#fff" strokeWidth={1.5}/>
        ))}
      </svg>
      <div style={{position:'absolute',top:8,right:8,background:'rgba(0,0,0,0.55)',color:'#fff',fontSize:10,padding:'3px 8px',borderRadius:4,fontWeight:500,pointerEvents:'none'}}>
        {bm?'Buka Peta ↗':'Open Map ↗'}
      </div>
      <div style={{position:'absolute',bottom:0,left:0,right:0,background:'rgba(0,0,0,0.52)',backdropFilter:'blur(4px)',padding:'5px 10px',display:'flex',justifyContent:'space-between',alignItems:'center',pointerEvents:'none'}}>
        <span style={{fontSize:10,color:'rgba(255,255,255,0.7)',fontFamily:'monospace'}}>
          {`UTM 48N · ALT 30m · GSD 2.1cm/px · ${bm?meta.dateBm:meta.date}`}
        </span>
        <span style={{fontSize:10,color:'#10B981',fontFamily:'monospace',fontWeight:600}}>
          {meta.anomalies.length===0?(bm?'TIADA SISIHAN':'NO DEVIATIONS'):`${meta.anomalies.length} DEV`}
        </span>
      </div>
    </div>
  )
}

// ── Deviation trend ───────────────────────────────────────────────────────────

function DeviationTrend({ lang, activeScan, onScanClick }: { lang:Lang; activeScan:ScanId; onScanClick:(s:ScanId)=>void }) {
  const bm=lang==='bm'
  const PL=24,PT=20,PB=30,H=120
  const groupW=36*3+8, GAP=18, N=DEVIATION_HISTORY.length
  const totalW=PL+N*(groupW+GAP)
  const xs=(i:number,j:number)=>PL+i*(groupW+GAP)+j*38
  const ys=(v:number)=>PT+H-(v/4)*H
  return (
    <svg viewBox={`0 0 ${totalW+16} ${H+PT+PB}`} style={{width:'100%',display:'block'}}>
      {[0,1,2,3,4].map(v=>(
        <g key={v}>
          <line x1={PL} y1={ys(v)} x2={totalW} y2={ys(v)} stroke="rgba(26,24,22,0.05)" strokeWidth="1"/>
          <text x={PL-4} y={ys(v)+4} textAnchor="end" fontSize="8.5" fill="#9B948C">{v}</text>
        </g>
      ))}
      {DEVIATION_HISTORY.map((d,i)=>{
        const active=d.scan===activeScan
        const bh=d.high===0?1:(d.high/4)*H, bm2=d.medium===0?1:(d.medium/4)*H, bl=d.low===0?1:(d.low/4)*H
        return (
          <g key={i} onClick={()=>onScanClick(d.scan)} style={{cursor:'pointer'}}>
            {active&&<rect x={xs(i,0)-4} y={PT} width={groupW+8} height={H} fill="rgba(26,24,22,0.04)" rx="3"/>}
            <rect x={xs(i,0)} y={ys(d.high)}   width={34} height={bh}  fill={d.high  ?'#DC2626':'rgba(26,24,22,0.07)'} rx="2"/>
            <rect x={xs(i,1)} y={ys(d.medium)} width={34} height={bm2} fill={d.medium?'#D97706':'rgba(26,24,22,0.07)'} rx="2"/>
            <rect x={xs(i,2)} y={ys(d.low)}    width={34} height={bl}  fill={d.low   ?'#059669':'rgba(26,24,22,0.07)'} rx="2"/>
            {d.high  >0&&<text x={xs(i,0)+17} y={ys(d.high)  -4} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#DC2626">{d.high}</text>}
            {d.medium>0&&<text x={xs(i,1)+17} y={ys(d.medium)-4} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#D97706">{d.medium}</text>}
            {d.low   >0&&<text x={xs(i,2)+17} y={ys(d.low)   -4} textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#059669">{d.low}</text>}
            <text x={xs(i,0)+groupW/2} y={PT+H+16} textAnchor="middle" fontSize="9" fontWeight={active?'700':'400'} fill={active?'#1A1816':'#9B948C'}>{d.label}</text>
          </g>
        )
      })}
      <line x1={PL} y1={PT+H} x2={totalW} y2={PT+H} stroke="rgba(26,24,22,0.15)" strokeWidth="1"/>
      <g transform={`translate(${PL},${PT-8})`}>
        <rect x="0"  y="0" width="8" height="8" fill="#DC2626" rx="1"/><text x="11" y="8" fontSize="8.5" fill="#6B6560">{bm?'Tinggi':'High'}</text>
        <rect x="42" y="0" width="8" height="8" fill="#D97706" rx="1"/><text x="53" y="8" fontSize="8.5" fill="#6B6560">{bm?'Sederhana':'Medium'}</text>
        <rect x="105" y="0" width="8" height="8" fill="#059669" rx="1"/><text x="116" y="8" fontSize="8.5" fill="#6B6560">{bm?'Rendah':'Low'}</text>
      </g>
    </svg>
  )
}

// ── Milestone Gantt ───────────────────────────────────────────────────────────

const GANTT_ACTS = [
  {label:'Pile Ramming',    labelBm:'Pemancangan',         start:1,end:3, color:'#1D4ED8'},
  {label:'Structure Assembly',labelBm:'Pemasangan Struktur',start:2,end:5, color:'#7C3AED'},
  {label:'Module Install',  labelBm:'Pemasangan Modul',    start:4,end:7, color:'#059669'},
  {label:'DC Cabling',      labelBm:'Pendawaian DC',       start:5,end:9, color:'#D97706'},
  {label:'HV/LV Wiring',    labelBm:'Pendawaian HV/LV',   start:8,end:12,color:'#EA580C'},
  {label:'Testing & Comm.', labelBm:'Ujian & Pentauliahan',start:11,end:14,color:'#DC2626'},
]
const GANTT_ACTUAL: Record<ScanId,number[]> = {
  week1:[88,40,0,0,0,0],
  week2:[92,76,92,75,0,0],
  week3:[100,90,94,100,0,0],
  week4:[100,97,100,100,0,0],
  week5:[100,100,100,100,22,0],
}

function MilestoneGantt({ lang, activeScan }: { lang:Lang; activeScan:ScanId }) {
  const bm=lang==='bm'
  const PL=126,PT=22,PB=26,ROW=24,GAP=5,N=14
  const W=600
  const TVW=PL+W+20
  const TVH=PT+GANTT_ACTS.length*(ROW+GAP)+PB
  const xs=(w:number)=>PL+(w/N)*W
  const yw=(i:number)=>PT+i*(ROW+GAP)
  const actual=GANTT_ACTUAL[activeScan]
  const msMarkers=[{w:3,l:'MS-1 · 20%'},{w:6,l:'MS-2 · 30%'},{w:9,l:'MS-3 · 30%'},{w:14,l:'MS-4 · 20%'}]
  return (
    <svg viewBox={`0 0 ${TVW} ${TVH}`} style={{width:'100%',display:'block'}}>
      {/* Grid */}
      {Array.from({length:14},(_,i)=>i+1).map(w=>(
        <line key={w} x1={xs(w)} y1={PT-14} x2={xs(w)} y2={TVH-PB}
          stroke="rgba(26,24,22,0.04)" strokeWidth={1}/>
      ))}
      {/* Milestone markers */}
      {msMarkers.map(({w,l})=>(
        <g key={l}>
          <line x1={xs(w)} y1={PT-14} x2={xs(w)} y2={TVH-PB}
            stroke="#9B948C" strokeWidth={1} strokeDasharray="4,3"/>
          <text x={xs(w)} y={PT-4} textAnchor="middle" fontSize="8" fill="#9B948C" fontWeight="600">{l}</text>
        </g>
      ))}
      {/* Today */}
      <line x1={xs(S_CURVE.todayW)} y1={PT-14} x2={xs(S_CURVE.todayW)} y2={TVH-PB}
        stroke="#1A1816" strokeWidth={1.5} strokeDasharray="5,3"/>
      <text x={xs(S_CURVE.todayW)+3} y={PT-4} fontSize="8" fill="#1A1816" fontWeight="700">{bm?'HARI INI':'TODAY'}</text>
      {/* Activity bars */}
      {GANTT_ACTS.map((act,i)=>{
        const x0=xs(act.start-1), bW=xs(act.end)-xs(act.start-1)
        const pct=actual[i], fillW=bW*(pct/100)
        const y=yw(i)
        const started=pct>0
        return (
          <g key={i}>
            <text x={PL-6} y={y+ROW/2+4} textAnchor="end" fontSize={10.5} fill="#6B6560">{bm?act.labelBm:act.label}</text>
            <rect x={x0} y={y+3} width={bW} height={ROW-6} fill="rgba(26,24,22,0.07)" rx={3}/>
            {started&&<rect x={x0} y={y+3} width={fillW} height={ROW-6} fill={act.color} rx={3} fillOpacity={0.88}/>}
            {pct>=15&&<text x={x0+fillW-4} y={y+ROW/2+4} textAnchor="end" fontSize={9} fill="#fff" fontWeight="700">{pct}%</text>}
            {!started&&<text x={x0+5} y={y+ROW/2+4} fontSize={9} fill="#9B948C">{bm?'Belum mulai':'Not started'}</text>}
          </g>
        )
      })}
      {/* X axis */}
      {[1,3,5,7,9,11,13,14].map(w=>(
        <text key={w} x={xs(w)} y={TVH-8} textAnchor="middle" fontSize={8.5} fill="#9B948C">Wk{w}</text>
      ))}
    </svg>
  )
}

// ── Shared small components ───────────────────────────────────────────────────

function SeverityBadge({ sev }: { sev:Severity }) {
  return <span style={{display:'inline-block',padding:'2px 8px',borderRadius:20,fontSize:10.5,fontWeight:700,letterSpacing:'0.04em',background:SEV_BG[sev],color:SEV_COLOR[sev]}}>{sev.toUpperCase()}</span>
}
function NoticeCard({ notice, lang }: { notice:Notice; lang:Lang }) {
  const [open,setOpen]=useState(false)
  const sev=notice.severity as Severity
  return (
    <div style={{border:'1px solid rgba(26,24,22,0.08)',borderRadius:8,marginBottom:8,overflow:'hidden',background:'#FFF'}}>
      <button onClick={()=>setOpen(o=>!o)} style={{width:'100%',display:'flex',alignItems:'center',gap:10,padding:'11px 14px',background:'none',border:'none',cursor:'pointer',textAlign:'left',fontFamily:'inherit'}}>
        <SeverityBadge sev={sev}/>
        <span style={{fontSize:12.5,fontWeight:500,color:'#1A1816',flex:1}}>{lang==='bm'?(TYPE_BM[notice.type]??notice.type):(TYPE_EN[notice.type]??notice.type)} — {notice.dev_id.split('-').slice(-2).join('-')}</span>
        {notice.status==='approved'?<span style={{fontSize:10.5,color:'#059669',fontWeight:600}}>{lang==='bm'?'DILULUSKAN':'APPROVED'}</span>:<span style={{fontSize:10.5,color:'#DC2626',fontWeight:600}}>{lang==='bm'?'DISEKAT':'BLOCKED'}</span>}
        <span style={{fontSize:11,color:'#9B948C'}}>{open?'▲':'▼'}</span>
      </button>
      {open&&<pre style={{margin:0,padding:'10px 14px 14px',fontSize:11.5,lineHeight:1.8,color:'#4B5563',fontFamily:"'SF Mono','Fira Code',monospace",whiteSpace:'pre-wrap',background:'#FAFAF8',borderTop:'1px solid rgba(26,24,22,0.06)'}}>{notice.notice}</pre>}
    </div>
  )
}

// ── Main Dashboard ─────────────────────────────────────────────────────────────

export default function Dashboard() {
  const { logout }=useAuth(); const nav=useNavigate()
  const [scan,setScan]=useState<ScanId>('week2')
  const [lang,setLang]=useState<Lang>('en')
  const [loading,setLoading]=useState(false)
  const [error,setError]=useState<string|null>(null)
  const [apiOk,setApiOk]=useState<boolean|null>(null)
  const [summary,setSummary]=useState<PipelineSummary|null>(null)
  const [deviations,setDeviations]=useState<Deviation[]>([])
  const [notices,setNotices]=useState<Notice[]>([])
  const [workOrders,setWorkOrders]=useState<WorkOrder[]>(()=>{try{return JSON.parse(localStorage.getItem('sp_wo')?? '[]')}catch{return[]}})

  useEffect(()=>{fetch(`${API}/`).then(r=>setApiOk(r.ok)).catch(()=>setApiOk(false))},[])
  useEffect(()=>{localStorage.setItem('sp_wo',JSON.stringify(workOrders))},[workOrders])
  // Server is the source of truth for work orders when reachable
  useEffect(()=>{apiClient.workOrders.list().then(items=>{if(items.length>0)setWorkOrders(items as WorkOrder[])}).catch(()=>{})},[])

  const patchWorkOrder=(id:string,status:WOStatus)=>{
    setWorkOrders(prev=>prev.map(w=>w.id===id?{...w,status,updatedAt:new Date().toISOString()}:w))
    apiClient.workOrders.patch(id,{status}).catch(()=>{}) // offline → local mirror only
  }

  const bm=lang==='bm'

  const runPipeline=async()=>{
    setLoading(true);setError(null)
    try{
      const res=await fetch(`${API}/run-pipeline`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({scan_id:scan})})
      if(!res.ok) throw new Error(`API ${res.status}: ${await res.text()}`)
      setSummary((await res.json()).summary)
      const[dr,nr]=await Promise.all([fetch(`${API}/deviations`),fetch(`${API}/notices`)])
      const devs:Deviation[]=dr.ok?await dr.json():[]
      if(dr.ok)setDeviations(devs)
      if(nr.ok)setNotices(await nr.json())
      // Sync pipeline-generated work orders to the server (upsert by devId);
      // fall back to local generation when the API can't persist them.
      const woItems=devs.map(d=>({devId:d.id,scan,type:d.type,location:d.location,severity:d.severity,priority:PRIO[d.severity],status:'open' as WOStatus,exposure_myr:d.exposure_myr,milestone:d.milestone_at_risk}))
      try{
        const serverList=await apiClient.workOrders.bulk(woItems)
        setWorkOrders(serverList as WorkOrder[])
      }catch{
        setWorkOrders(prev=>{
          const ex=new Set(prev.map(w=>w.devId))
          const news=devs.filter(d=>!ex.has(d.id)).map((d,i)=>({id:`WO-${String(prev.length+i+1).padStart(3,'0')}`,devId:d.id,scan,type:d.type,location:d.location,severity:d.severity,priority:PRIO[d.severity],status:'open' as WOStatus,exposure_myr:d.exposure_myr,milestone:d.milestone_at_risk,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}))
          return [...prev,...news]
        })
      }
    }catch(e){setError(e instanceof Error?e.message:String(e))
    }finally{setLoading(false)}
  }

  const exportCSV=()=>{if(!deviations.length)return;const rows=[['ID','Type','Location','Severity','Delay','Exposure_MYR','Milestone'],...deviations.map(d=>[d.id,d.type,d.location,d.severity,d.delay_days,d.exposure_myr,d.milestone_at_risk])];const a=Object.assign(document.createElement('a'),{href:URL.createObjectURL(new Blob([rows.map(r=>r.join(',')).join('\n')],{type:'text/csv'})),download:`sitepilot_${scan}.csv`});a.click()}
  const exportJSON=()=>{if(!summary)return;const a=Object.assign(document.createElement('a'),{href:URL.createObjectURL(new Blob([JSON.stringify({scan_id:scan,generated_at:new Date().toISOString(),summary,deviations,notices,workOrders},null,2)],{type:'application/json'})),download:`sitepilot_${scan}.json`});a.click()}

  const meta=SCAN_META[scan]
  const msProgress=MILESTONE_PROGRESS[scan]
  const riskMs=new Set(deviations.filter(d=>d.severity==='high').map(d=>d.milestone_at_risk))
  const scanWOs=workOrders.filter(w=>w.scan===scan)

  // Issues counts
  const openIssues=scanWOs.filter(w=>w.status==='open').length
  const resolvedIssues=scanWOs.filter(w=>w.status==='resolved').length

  return (
    <div className="page-enter" style={{minHeight:'100vh',background:'#F0EFed',fontFamily:"'Inter',-apple-system,sans-serif",color:'#1A1816'}}>

      <div className="no-print" style={{position:'sticky',top:0,zIndex:100}}>
        <SiteNav active='dashboard' lang={lang} onLangChange={setLang} apiOk={apiOk} subnav={
          <>
            <div style={{display:'flex',background:'rgba(26,24,22,0.05)',border:'1px solid rgba(26,24,22,0.10)',borderRadius:6,overflow:'hidden'}}>
              {ALL_SCANS.map((s,idx)=>(
                <button key={s} onClick={()=>setScan(s)} style={{padding:'5px 12px',border:'none',cursor:'pointer',fontSize:12,fontWeight:500,fontFamily:'inherit',background:scan===s?'#1A1816':'transparent',color:scan===s?'#FAFAF8':'#6B6560',borderRight:idx<ALL_SCANS.length-1?'1px solid rgba(26,24,22,0.10)':'none'}}>S{idx+1}</button>
              ))}
            </div>
            <button onClick={runPipeline} disabled={loading||apiOk===false} style={{padding:'6px 14px',borderRadius:6,border:'none',background:loading?'#9B948C':'#1A1816',color:'#FAFAF8',fontSize:12,fontWeight:600,cursor:loading?'wait':'pointer',fontFamily:'inherit',display:'flex',alignItems:'center',gap:6}}>
              {loading?<><span style={{width:10,height:10,border:'1.5px solid rgba(255,255,255,0.3)',borderTopColor:'#fff',borderRadius:'50%',animation:'spin 0.8s linear infinite',display:'inline-block'}}/>{bm?'Menganalisis…':'Analysing…'}</>:(bm?'▶ Analisis imbasan':'▶ Analyse scan')}
            </button>
            {summary&&<><button onClick={exportCSV} style={{padding:'6px 10px',borderRadius:6,fontSize:11.5,fontWeight:500,border:'1px solid rgba(26,24,22,0.14)',background:'#FFF',color:'#1A1816',cursor:'pointer',fontFamily:'inherit'}}>↓ CSV</button><button onClick={exportJSON} style={{padding:'6px 10px',borderRadius:6,fontSize:11.5,fontWeight:500,border:'1px solid rgba(26,24,22,0.14)',background:'#FFF',color:'#1A1816',cursor:'pointer',fontFamily:'inherit'}}>↓ JSON</button></>}
            <button onClick={()=>window.print()} style={{padding:'6px 10px',borderRadius:6,fontSize:11.5,fontWeight:500,border:'1px solid rgba(26,24,22,0.14)',background:'#FFF',color:'#1A1816',cursor:'pointer',fontFamily:'inherit'}}>⎙ PDF</button>
          </>
        }/>
      </div>

      <div style={{padding:'16px 20px',maxWidth:1380,margin:'0 auto'}}>

        {/* Error */}
        {error&&<div style={{background:'#FEF2F2',border:'1px solid #FECACA',borderRadius:8,padding:'12px 16px',marginBottom:14,fontSize:12.5,color:'#DC2626'}}>{error}{apiOk===false&&<span style={{marginLeft:8,fontFamily:'monospace',fontSize:11}}> → uvicorn api.main:app --reload --port 8000</span>}</div>}

        {/* ── Row 1: S-Curve (2/3) + Scan Map (1/3) ─────────────── */}
        <div style={{display:'grid',gridTemplateColumns:'2fr 1fr',gap:12,marginBottom:12}}>
          <Widget title={bm?'Lengkung-S Kerja Mekanikal':'Mechanical Works S-Curve'} subtitle={`${bm?'Nilai kontrak':'Contract'} RM 2,500,000 · 14 ${bm?'minggu':'weeks'}`}
            toolbar={<span style={{fontSize:11,color:'#9B948C',fontFamily:'monospace'}}>{lang==='bm'?meta.labelBm:meta.label}</span>}>
            <SCurve lang={lang} activeScan={scan}/>
          </Widget>
          <Widget title={bm?'Peta Imbasan':'Scan Map'} subtitle={lang==='bm'?meta.dateBm:meta.date}>
            <ScanPreview scan={scan} lang={lang}/>
          </Widget>
        </div>

        {/* ── Row 1.5: Milestone Gantt (full width) ──────────────── */}
        <Widget title={bm?'Carta Gantt Pencapaian':'Milestone Gantt'} subtitle={bm?'Jadual 14 minggu · klik imbasan untuk kemas kini':'14-week schedule · select scan to update progress'}
          style={{marginBottom:12}}
          toolbar={<span style={{fontSize:11,color:'#9B948C',fontFamily:'monospace'}}>{lang==='bm'?SCAN_META[scan].labelBm:SCAN_META[scan].label}</span>}>
          <MilestoneGantt lang={lang} activeScan={scan}/>
        </Widget>

        {/* ── Row 2: Progress Table (1/2) + Anomaly Trend (1/2) ──── */}
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,marginBottom:12}}>
          <Widget title={bm?'Jadual Kemajuan':'Progress Table'} subtitle={bm?'Aktiviti pembinaan':'Construction schedule activities'}>
            <ProgressTable scan={scan} lang={lang}/>
          </Widget>
          <Widget title={bm?'Analisis Anomali Sejarah':'Historical Anomaly Analysis'} subtitle={bm?'Klik bar untuk pilih imbasan':'Click bar to select scan'}>
            <DeviationTrend lang={lang} activeScan={scan} onScanClick={setScan}/>
          </Widget>
        </div>

        {/* ── Row 3: Issues (1/4) + Resolved (1/4) + Array grid (2/4) ── */}
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 2fr',gap:12,marginBottom:12}}>
          {/* Issues KPI */}
          <Widget title={bm?'Tiket Terbuka':'Open Issues'}>
            <div style={{textAlign:'center',padding:'16px 0'}}>
              <p style={{fontSize:52,fontWeight:700,letterSpacing:'-0.04em',color:openIssues>0?'#DC2626':'#059669',lineHeight:1}}>{openIssues}</p>
              <p style={{fontSize:11.5,color:'#9B948C',marginTop:6}}>{bm?`daripada ${scanWOs.length} perintah kerja`:`of ${scanWOs.length} work orders`}</p>
              {!summary&&<p style={{fontSize:11,color:'#D97706',marginTop:8}}>{bm?'Jalankan analisis →':'Run analysis →'}</p>}
            </div>
          </Widget>
          <Widget title={bm?'Tiket Selesai':'Resolved'}>
            <div style={{textAlign:'center',padding:'16px 0'}}>
              <p style={{fontSize:52,fontWeight:700,letterSpacing:'-0.04em',color:'#059669',lineHeight:1}}>{resolvedIssues}</p>
              <p style={{fontSize:11.5,color:'#9B948C',marginTop:6}}>{bm?'tiket diselesaikan':'tickets resolved'}</p>
              {summary&&<p style={{fontSize:11,color:'#9B948C',marginTop:8}}>RM {(deviations.reduce((a,d)=>a+d.exposure_myr,0)).toLocaleString()} {bm?'pendedahan':'exposure'}</p>}
            </div>
          </Widget>
          {/* Array breakdown */}
          <Widget title={bm?'Kemajuan Mengikut Susunan':'Progress by Array'}>
            <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:8}}>
              {['A1','A2','B1','B2'].map(arr=>{
                const d=ARRAY_STATUS[scan][arr]
                const pp=Math.round(d.panels/24*100),pip=Math.round(d.pilesOk/3*100)
                const ok=pp>=100&&pip>=100,warn=pp<80||pip<80
                return (
                  <div key={arr} style={{background:'#FAFAF8',borderRadius:8,padding:'12px',border:`1px solid ${warn?'#FECACA':ok?'#BBF7D0':'rgba(26,24,22,0.07)'}`}}>
                    <div style={{display:'flex',justifyContent:'space-between',marginBottom:8}}>
                      <span style={{fontSize:14,fontWeight:700}}>{arr}</span>
                      <span style={{fontSize:10,color:warn?'#DC2626':ok?'#059669':'#D97706',fontWeight:700}}>{warn?'⚠':ok?'✓':'~'}</span>
                    </div>
                    {[{l:bm?'Panel':'Panels',v:d.panels,t:24,p:pp},{l:bm?'Cerucuk':'Piles',v:d.pilesOk,t:3,p:pip}].map(({l,v,t,p})=>(
                      <div key={l} style={{marginBottom:6}}>
                        <div style={{display:'flex',justifyContent:'space-between',marginBottom:2}}>
                          <span style={{fontSize:10,color:'#9B948C'}}>{l}</span>
                          <span style={{fontSize:10,fontWeight:600,color:p<80?'#DC2626':p>=100?'#059669':'#D97706'}}>{v}/{t}</span>
                        </div>
                        <div style={{height:3,borderRadius:2,background:'rgba(26,24,22,0.08)'}}>
                          <div style={{height:'100%',borderRadius:2,width:`${Math.min(p,100)}%`,background:p<80?'#DC2626':p>=100?'#059669':'#D97706'}}/>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              })}
            </div>
          </Widget>
        </div>

        {summary&&(
          <>
            {/* ── Row 4: Deviation tickets ──────────────────────── */}
            {deviations.length>0&&(
              <Widget title={bm?'Tiket Sisihan':'Deviation Tickets'} style={{marginBottom:12}}
                toolbar={<span style={{fontSize:11,background:'#FEF2F2',color:'#DC2626',padding:'2px 8px',borderRadius:10,fontWeight:600}}>{deviations.length} {bm?'sisihan':'deviations'}</span>}>
                <div style={{overflowX:'auto'}}>
                  <div style={{display:'grid',gridTemplateColumns:'100px 1fr 80px 110px 120px 120px',gap:12,padding:'8px 4px',borderBottom:'1px solid rgba(26,24,22,0.08)'}}>
                    {[bm?'Keterukan':'Severity',bm?'Sisihan':'Deviation',bm?'Kelewatan':'Delay',bm?'Pendedahan':'Exposure',bm?'Pencapaian':'Milestone',bm?'Tindakan':'Action'].map(h=><span key={h} style={{fontSize:10.5,fontWeight:600,color:'#9B948C',textTransform:'uppercase',letterSpacing:'0.04em'}}>{h}</span>)}
                  </div>
                  {deviations.map((dev,i)=>(
                    <div key={dev.id} style={{display:'grid',gridTemplateColumns:'100px 1fr 80px 110px 120px 120px',alignItems:'center',gap:12,padding:'11px 4px',borderBottom:i<deviations.length-1?'1px solid rgba(26,24,22,0.05)':'none'}}>
                      <SeverityBadge sev={dev.severity}/>
                      <div><p style={{fontSize:13,fontWeight:500}}>{bm?(TYPE_BM[dev.type]??dev.type):(TYPE_EN[dev.type]??dev.type)}</p><p style={{fontSize:11,color:'#9B948C',marginTop:1}}>{dev.location}</p></div>
                      <p style={{fontSize:12,color:'#6B6560'}}>{dev.delay_days}d</p>
                      <p style={{fontSize:12,fontWeight:600}}>RM {dev.exposure_myr.toLocaleString()}</p>
                      <p style={{fontSize:11,color:'#9B948C'}}>{dev.milestone_name}</p>
                      <span style={{display:'inline-block',padding:'3px 8px',borderRadius:5,fontSize:10.5,fontWeight:600,background:'#F0FDF4',color:'#166534',border:'1px solid #BBF7D0'}}>{bm?'Notis digubal':'Notice drafted'}</span>
                    </div>
                  ))}
                </div>
              </Widget>
            )}

            {/* ── Row 5: Milestone + Component ─────────────────── */}
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,marginBottom:12}}>
              <Widget title={bm?'Kemajuan Pencapaian':'Milestone Progress'}>
                {MILESTONES.map(ms=>(
                  <div key={ms.id} style={{marginBottom:16}}>
                    <div style={{display:'flex',justifyContent:'space-between',marginBottom:5}}>
                      <div><span style={{fontSize:12.5,fontWeight:500}}>{ms.id}</span><span style={{fontSize:11.5,color:'#9B948C',marginLeft:7}}>{bm?ms.nameBm:ms.name}</span></div>
                      <div style={{display:'flex',alignItems:'center',gap:7}}>
                        {riskMs.has(ms.id)&&<span style={{fontSize:10,color:'#DC2626',fontWeight:700}}>AT RISK</span>}
                        <span style={{fontSize:12.5,fontWeight:600}}>{msProgress[ms.id]??0}%</span>
                      </div>
                    </div>
                    <div style={{height:5,borderRadius:3,background:'rgba(26,24,22,0.08)',overflow:'hidden'}}>
                      <div style={{height:'100%',borderRadius:3,width:`${msProgress[ms.id]??0}%`,background:riskMs.has(ms.id)?'#DC2626':(msProgress[ms.id]??0)>70?'#059669':'#D97706',transition:'width 0.8s ease'}}/>
                    </div>
                    <p style={{fontSize:10,color:'#9B948C',marginTop:3}}>{ms.pct}% {bm?'pembayaran':'payment'}</p>
                  </div>
                ))}
                <div style={{padding:'10px 12px',borderRadius:7,background:'#FFFBEB',border:'1px solid #FDE68A',fontSize:11.5,color:'#92400E'}}>
                  {bm?'Nilai kontrak RM 2,500,000 · Kos kelewatan harian RM 8,500':'Contract RM 2,500,000 · Daily delay cost RM 8,500'}
                </div>
              </Widget>
              <Widget title={bm?'Status Komponen':'Component Status'}>
                {[{l:bm?'Panel PV':'PV Panels',inst:meta.panels,tot:96,u:'panels'},{l:bm?'Cerucuk':'Piles in spec',inst:meta.pilesOk,tot:12,u:''},{l:bm?'Kabel':'Cable segments',inst:meta.cables,tot:4,u:''}].map(({l,inst,tot})=>{
                  const pct=Math.round(inst/tot*100); const ok=pct>=100,warn=pct<80
                  return (
                    <div key={l} style={{marginBottom:16}}>
                      <div style={{display:'flex',justifyContent:'space-between',marginBottom:4}}><span style={{fontSize:12.5}}>{l}</span><span style={{fontSize:12.5,fontWeight:600,color:warn?'#DC2626':ok?'#059669':'#D97706'}}>{inst}/{tot}</span></div>
                      <div style={{height:5,borderRadius:3,background:'rgba(26,24,22,0.08)'}}><div style={{height:'100%',borderRadius:3,width:`${Math.min(pct,100)}%`,background:warn?'#DC2626':ok?'#059669':'#D97706'}}/></div>
                    </div>
                  )
                })}
              </Widget>
            </div>
          </>
        )}

        {/* ── Work Orders ──────────────────────────────────────── */}
        <Widget title={bm?'Perintah Kerja':'Work Orders'} style={{marginBottom:12}}
          toolbar={scanWOs.length>0?<span style={{fontSize:11,background:'#F4F3F1',color:'#6B6560',padding:'2px 8px',borderRadius:10,fontWeight:600}}>{openIssues} {bm?'buka':'open'} / {scanWOs.length}</span>:undefined}>
          {scanWOs.length===0
            ?<div style={{textAlign:'center',padding:'28px',color:'#9B948C',fontSize:12.5}}>{bm?'Tiada perintah kerja — jalankan analisis dahulu':'No work orders yet — run analysis first'}</div>
            :(
              <>
                <div style={{display:'grid',gridTemplateColumns:'80px 90px 1fr 95px 100px 100px 120px',gap:10,padding:'8px 4px',background:'#FAFAF8',borderBottom:'1px solid rgba(26,24,22,0.06)',borderRadius:6,marginBottom:2}}>
                  {(bm?['Tiket','Keterukan','Sisihan','Pendedahan','Pencapaian','Tarikh','Status']:['Ticket','Severity','Deviation','Exposure','Milestone','Date','Status']).map(h=><span key={h} style={{fontSize:10.5,fontWeight:600,color:'#9B948C',textTransform:'uppercase',letterSpacing:'0.04em'}}>{h}</span>)}
                </div>
                {scanWOs.map(wo=>{
                  const st=WO_ST[wo.status]
                  return (
                    <div key={wo.id} style={{display:'grid',gridTemplateColumns:'80px 90px 1fr 95px 100px 100px 120px',alignItems:'center',gap:10,padding:'10px 4px',borderBottom:'1px solid rgba(26,24,22,0.05)'}}>
                      <span style={{fontFamily:'monospace',fontSize:11.5,fontWeight:600}}>{wo.id}</span>
                      <SeverityBadge sev={wo.severity}/>
                      <div><p style={{fontSize:12.5,fontWeight:500}}>{bm?(TYPE_BM[wo.type]??wo.type):(TYPE_EN[wo.type]??wo.type)}</p><p style={{fontSize:10.5,color:'#9B948C'}}>{wo.location}</p></div>
                      <p style={{fontSize:12,fontWeight:600}}>RM {wo.exposure_myr.toLocaleString()}</p>
                      <p style={{fontSize:11,color:'#9B948C'}}>{wo.milestone}</p>
                      <p style={{fontSize:11,color:'#9B948C'}}>{new Date(wo.createdAt).toLocaleDateString(bm?'ms-MY':'en-MY')}</p>
                      <select value={wo.status} onChange={e=>patchWorkOrder(wo.id,e.target.value as WOStatus)} style={{padding:'4px 7px',borderRadius:5,border:`1px solid ${st.border}`,background:st.bg,color:st.color,fontSize:11.5,fontFamily:'inherit',cursor:'pointer',fontWeight:600}}>
                        {(['open','in_progress','resolved'] as WOStatus[]).map(s=><option key={s} value={s}>{bm?{open:'Buka',in_progress:'Dijalankan',resolved:'Selesai'}[s]:s.replace('_',' ')}</option>)}
                      </select>
                    </div>
                  )
                })}
              </>
            )
          }
        </Widget>

        {/* ── Corrective Notices ──────────────────────────────── */}
        {notices.length>0&&(
          <Widget title={bm?'Notis Pembetulan':'Corrective Notices'} subtitle={bm?'Mod ujian sahaja':'Dry-run mode — no external transmission'}>
            {notices.map(n=><NoticeCard key={n.draft_id} notice={n} lang={lang}/>)}
          </Widget>
        )}

        {/* Empty state */}
        {!summary&&!loading&&(
          <div style={{textAlign:'center',padding:'40px 32px',background:'#FFF',borderRadius:12,border:'1px solid rgba(26,24,22,0.08)'}}>
            <p style={{fontSize:36,marginBottom:12}}>🛸</p>
            <p style={{fontSize:17,fontWeight:600,marginBottom:6}}>{bm?'Pilih imbasan dan jalankan analisis':'Select a scan and run analysis'}</p>
            <p style={{fontSize:13,color:'#9B948C',maxWidth:420,margin:'0 auto'}}>{bm?'Pilih imbasan S1-S5 di atas, klik "Analisis imbasan"':'Choose scan S1–S5 above, then click "Analyse scan" to run the pipeline.'}</p>
          </div>
        )}
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @media print {
          .no-print { display:none!important; }
          body { background:white!important; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
          @page { margin:18mm 14mm; size:A4; }
          /* Print header */
          body::before {
            content:'SitePilot  ·  SEN-EPCC-2026-01  ·  Senawang 43 MWp  ·  Printed ${new Date().toLocaleDateString('en-MY')}';
            display:block; font-family:Inter,sans-serif; font-size:10px; color:#9B948C;
            padding-bottom:10px; border-bottom:1px solid #E5E3E1; margin-bottom:18px;
          }
          /* Force white backgrounds in print */
          div[style*="background:#F0EFed"], div[style*="background:#F0EFED"] { background:white!important; }
          /* Page breaks */
          .widget-print-break { page-break-before:always; }
          /* Hide map tiles (can't print external images reliably) */
          .leaflet-container { display:none!important; }
        }
      `}</style>
    </div>
  )
}
