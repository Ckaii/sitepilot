import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import SiteNav from '../components/SiteNav'

type Lang = 'en'|'bm'

// ── Mock sensor data ──────────────────────────────────────────────────────────

const KPI = {
  irradiance:  { v:823, unit:'W/m²',  label:'Irradiance',  labelBm:'Pencahayaan',    good:true,  ref:'Peak: 1,050 W/m²' },
  pr:          { v:78.4, unit:'%',    label:'PR Ratio',    labelBm:'Nisbah PR',       good:true,  ref:'Target ≥75%' },
  cf:          { v:17.2, unit:'%',    label:'Capacity Factor',labelBm:'Faktor Kapasiti',good:true, ref:'MY avg 18%' },
  gen:         { v:1.24, unit:'MWh',  label:'Today\'s Generation',labelBm:'Penjanaan Hari Ini',good:true,ref:'Forecast: 1.38 MWh' },
}

// Hourly generation vs forecast (6am–6pm, 13 points)
const HOURS = ['6am','7am','8am','9am','10am','11am','12pm','1pm','2pm','3pm','4pm','5pm','6pm']
const GEN_PLAN  = [0.02,0.06,0.14,0.22,0.28,0.32,0.34,0.30,0.26,0.20,0.12,0.06,0.01]
const GEN_ACT   = [0.02,0.05,0.12,0.20,0.26,0.30,0.32,0.28,null,null,null,null,null]  // up to now
const GEN_FORE  = [null,null,null,null,null,null,null,null,0.23,0.17,0.10,0.05,0.01]   // forecast

// Array-level performance
const ARRAY_PR: Record<string,{pr:number;temp:number;status:string}> = {
  A1:{pr:80.2,temp:47.3,status:'ok'},
  A2:{pr:79.1,temp:48.1,status:'ok'},
  B1:{pr:77.8,temp:46.9,status:'ok'},
  B2:{pr:71.4,temp:52.8,status:'warn'},  // B2 has panel shortfall history
}

// Weather data
const WEATHER = [
  {l:'Temperature',lBm:'Suhu',v:'31°C'},
  {l:'Humidity',lBm:'Kelembapan',v:'74%'},
  {l:'Wind Speed',lBm:'Kelajuan Angin',v:'3.2 m/s'},
  {l:'Cloud Cover',lBm:'Liputan Awan',v:'15%'},
  {l:'UV Index',lBm:'Indeks UV',v:'9 (Very High)'},
  {l:'Sunrise/Set',lBm:'Matahari',v:'6:52 / 19:08'},
]

// Chart helpers
const PL=44, PT=20, PB=36, H=120, W=480
const xs=(i:number)=>PL+(i/(HOURS.length-1))*W
const ys=(v:number)=>PT+H-(v/0.36)*H
const toPath=(arr:(number|null)[])=>arr.reduce<string>((acc,v,i)=>v!=null?acc+`${i===0||arr[i-1]==null?'M':'L'}${xs(i).toFixed(1)},${ys(v).toFixed(1)} `:acc,'')

export default function SensorsPage() {
  const nav = useNavigate()
  const {logout} = useAuth()
  const [lang, setLang] = useState<Lang>('en')
  const bm = lang==='bm'

  return (
    <div className="page-enter" style={{minHeight:'100vh',display:'flex',flexDirection:'column',fontFamily:"'Inter',-apple-system,sans-serif",color:'#1A1816',background:'#F0EFED'}}>

      <SiteNav active='operations' lang={lang} onLangChange={setLang} subnav={
        <span style={{fontSize:11,color:'#059669',background:'#F0FDF4',border:'1px solid #BBF7D0',padding:'3px 10px',borderRadius:12,fontWeight:600}}>
          ● Live (simulated)
        </span>
      }/>

      <div style={{padding:'20px',maxWidth:1280,margin:'0 auto',width:'100%'}}>

        {/* KPI cards row */}
        <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:12,marginBottom:14}}>
          {Object.values(KPI).map(k=>(
            <div key={k.label} style={{background:'#FFF',borderRadius:12,border:'1px solid rgba(26,24,22,0.08)',padding:'16px 18px'}}>
              <p style={{fontSize:11,color:'#9B948C',marginBottom:6,fontWeight:500}}>{bm?k.labelBm:k.label}</p>
              <div style={{display:'flex',alignItems:'baseline',gap:5,marginBottom:5}}>
                <span style={{fontSize:32,fontWeight:700,letterSpacing:'-0.04em',color:k.good?'#1A1816':'#DC2626'}}>{k.v}</span>
                <span style={{fontSize:13,color:'#9B948C',fontWeight:500}}>{k.unit}</span>
              </div>
              <p style={{fontSize:11,color:k.good?'#059669':'#D97706',fontWeight:500}}>{k.ref}</p>
            </div>
          ))}
        </div>

        <div style={{display:'grid',gridTemplateColumns:'2fr 1fr',gap:12,marginBottom:14}}>

          {/* Generation chart */}
          <div style={{background:'#FFF',borderRadius:12,border:'1px solid rgba(26,24,22,0.08)',padding:'16px 18px'}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:12}}>
              <div>
                <p style={{fontSize:13,fontWeight:600}}>{bm?'Penjanaan Harian':'Daily Generation'}</p>
                <p style={{fontSize:11,color:'#9B948C',marginTop:1}}>SEN-EPCC-2026-01 · Jun 22, 2026 · 43 MWp capacity</p>
              </div>
              <div style={{display:'flex',gap:16,alignItems:'center'}}>
                {[['#1D4ED8','Actual'],['#9B948C','Planned'],['#D97706','Forecast']].map(([c,l])=>(
                  <div key={l} style={{display:'flex',alignItems:'center',gap:5}}>
                    <div style={{width:20,height:2.5,background:c,borderRadius:2}}/>
                    <span style={{fontSize:11,color:'#6B6560'}}>{l}</span>
                  </div>
                ))}
              </div>
            </div>
            <svg viewBox={`0 0 ${PL+W+20} ${H+PT+PB}`} style={{width:'100%',display:'block'}}>
              {[0,0.09,0.18,0.27,0.36].map(v=>(
                <g key={v}>
                  <line x1={PL} y1={ys(v)} x2={PL+W} y2={ys(v)} stroke="rgba(26,24,22,0.05)" strokeWidth="1"/>
                  <text x={PL-5} y={ys(v)+4} textAnchor="end" fontSize="8.5" fill="#9B948C">{v.toFixed(2)}</text>
                </g>
              ))}
              {/* Area fill for actual */}
              <defs>
                <linearGradient id="actGrad" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.15"/>
                  <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.01"/>
                </linearGradient>
              </defs>
              {/* Planned */}
              <path d={toPath(GEN_PLAN)} fill="none" stroke="#9B948C" strokeWidth="1.5" strokeDasharray="5,3"/>
              {/* Forecast */}
              <path d={toPath(GEN_FORE)} fill="none" stroke="#D97706" strokeWidth="1.8" strokeDasharray="6,3"/>
              {/* Actual line + area */}
              <path d={toPath(GEN_ACT)+`L${xs(6).toFixed(1)},${ys(0)+PT+H} L${xs(0).toFixed(1)},${ys(0)+PT+H}Z`} fill="url(#actGrad)" stroke="none"/>
              <path d={toPath(GEN_ACT)} fill="none" stroke="#1D4ED8" strokeWidth="2.5"/>
              {GEN_ACT.map((v,i)=>v!=null?<circle key={i} cx={xs(i)} cy={ys(v)} r={3.5} fill="#1D4ED8" stroke="#FFF" strokeWidth="1.5"/>:null)}
              {/* Axes */}
              <line x1={PL} y1={PT} x2={PL} y2={PT+H} stroke="rgba(26,24,22,0.12)" strokeWidth="1"/>
              <line x1={PL} y1={PT+H} x2={PL+W} y2={PT+H} stroke="rgba(26,24,22,0.12)" strokeWidth="1"/>
              {/* X labels */}
              {[0,2,4,6,8,10,12].map(i=>(
                <text key={i} x={xs(i)} y={PT+H+14} textAnchor="middle" fontSize="8.5" fill="#9B948C">{HOURS[i]}</text>
              ))}
              {/* Y label */}
              <text x={8} y={ys(0.18)} textAnchor="middle" fontSize="9" fill="#9B948C" transform={`rotate(-90,8,${ys(0.18)})`}>MWh</text>
            </svg>
          </div>

          {/* Weather + site info */}
          <div style={{display:'flex',flexDirection:'column',gap:12}}>
            {/* Weather */}
            <div style={{background:'#FFF',borderRadius:12,border:'1px solid rgba(26,24,22,0.08)',padding:'16px 18px',flex:1}}>
              <p style={{fontSize:13,fontWeight:600,marginBottom:10}}>{bm?'Cuaca Tapak':'Site Weather'} <span style={{fontSize:11,color:'#9B948C',fontWeight:400}}>· Senawang, N9</span></p>
              {WEATHER.map(w=>(
                <div key={w.l} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'6px 0',borderBottom:'1px solid rgba(26,24,22,0.05)'}}>
                  <span style={{fontSize:12,color:'#6B6560'}}>{bm?w.lBm:w.l}</span>
                  <span style={{fontSize:12,fontWeight:600,fontFamily:'monospace'}}>{w.v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Array performance */}
        <div style={{background:'#FFF',borderRadius:12,border:'1px solid rgba(26,24,22,0.08)',padding:'16px 18px',marginBottom:14}}>
          <p style={{fontSize:13,fontWeight:600,marginBottom:12}}>{bm?'Prestasi Mengikut Susunan':'Performance by Array'}</p>
          <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:10}}>
            {Object.entries(ARRAY_PR).map(([arr,d])=>(
              <div key={arr} style={{borderRadius:8,border:`1px solid ${d.status==='warn'?'#FECACA':'rgba(26,24,22,0.08)'}`,padding:'14px',background:d.status==='warn'?'#FEF2F2':'#FAFAF8'}}>
                <div style={{display:'flex',justifyContent:'space-between',marginBottom:10}}>
                  <span style={{fontSize:15,fontWeight:700}}>{arr}</span>
                  <span style={{fontSize:10.5,fontWeight:700,color:d.status==='warn'?'#DC2626':'#059669',textTransform:'uppercase'}}>{d.status==='warn'?'⚠ WARN':'✓ OK'}</span>
                </div>
                <div style={{marginBottom:8}}>
                  <div style={{display:'flex',justifyContent:'space-between',marginBottom:4}}>
                    <span style={{fontSize:11,color:'#9B948C'}}>PR Ratio</span>
                    <span style={{fontSize:12,fontWeight:600,color:d.pr<75?'#DC2626':d.pr<78?'#D97706':'#059669'}}>{d.pr}%</span>
                  </div>
                  <div style={{height:4,borderRadius:2,background:'rgba(26,24,22,0.08)'}}>
                    <div style={{height:'100%',borderRadius:2,width:`${d.pr}%`,background:d.pr<75?'#DC2626':d.pr<78?'#D97706':'#059669'}}/>
                  </div>
                </div>
                <div style={{display:'flex',justifyContent:'space-between'}}>
                  <span style={{fontSize:11,color:'#9B948C'}}>Module Temp</span>
                  <span style={{fontSize:12,fontWeight:600,color:d.temp>50?'#D97706':'#6B6560'}}>{d.temp}°C</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Disclaimer */}
        <div style={{padding:'10px 14px',borderRadius:8,background:'rgba(26,24,22,0.04)',border:'1px solid rgba(26,24,22,0.07)',fontSize:11,color:'#9B948C'}}>
          ⚡ Sensor data is simulated for demo purposes. In production, live readings will be pulled from inverter monitoring systems via SCADA/IoT integration. Construction-phase monitoring (Scans, Map) reflects real pipeline outputs.
        </div>
      </div>
    </div>
  )
}
