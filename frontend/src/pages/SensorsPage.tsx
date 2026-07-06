import { useState, useEffect } from 'react'
import SiteNav from '../components/SiteNav'
import { api, SensorsDto } from '../lib/api'

type Lang = 'en'|'bm'

// ── Fallback snapshot (used until the first /sensors response, or offline) ────
const FALLBACK: SensorsDto = {
  timestamp: '', simulated: true, demo_clock: false,
  kpis: { irradiance_wm2: 823, pr_pct: 78.4, capacity_factor_pct: 17.2, generation_today_mwh: 1.24, generation_forecast_mwh: 1.38 },
  hours: ['6am','7am','8am','9am','10am','11am','12pm','1pm','2pm','3pm','4pm','5pm','6pm'],
  gen_planned: [0.02,0.06,0.14,0.22,0.28,0.32,0.34,0.30,0.26,0.20,0.12,0.06,0.01],
  gen_actual:  [0.02,0.05,0.12,0.20,0.26,0.30,0.32,0.28,null,null,null,null,null],
  arrays: {
    A1:{pr:80.2,temp:47.3,status:'ok'}, A2:{pr:79.1,temp:48.1,status:'ok'},
    B1:{pr:77.8,temp:46.9,status:'ok'}, B2:{pr:71.4,temp:52.8,status:'warn'},
  },
  weather: { temperature_c:31, humidity_pct:74, wind_ms:3.2, cloud_pct:15, uv_index:9, sunrise:'6:52', sunset:'19:08' },
}

const POLL_MS = 5000

// Chart constants
const PL=44, PT=20, PB=36, H=120, W=480

export default function SensorsPage() {
  const [lang, setLang] = useState<Lang>('en')
  const [live, setLive] = useState<SensorsDto>(FALLBACK)
  const [online, setOnline] = useState<boolean|null>(null)
  const bm = lang==='bm'

  // Poll the telemetry endpoint — numbers tick like a real SCADA feed
  useEffect(() => {
    let stop = false
    const tick = () =>
      api.sensors()
        .then(d => { if (!stop) { setLive(d); setOnline(true) } })
        .catch(() => { if (!stop) setOnline(false) })
    tick()
    const t = setInterval(tick, POLL_MS)
    return () => { stop = true; clearInterval(t) }
  }, [])

  const { kpis, hours, gen_planned, gen_actual, arrays, weather } = live

  // Forecast = planned × 0.93 for slots that have no actual yet
  const gen_forecast: (number|null)[] = gen_planned.map((p, i) =>
    gen_actual[i] == null ? Math.round(p * 0.93 * 1000) / 1000 : null)
  // Bridge the forecast line to the last actual point
  const lastActualIdx = gen_actual.reduce<number>((acc, v, i) => v != null ? i : acc, -1)
  if (lastActualIdx >= 0 && lastActualIdx < gen_planned.length - 1) {
    gen_forecast[lastActualIdx] = gen_actual[lastActualIdx]
  }

  const xs=(i:number)=>PL+(i/(hours.length-1))*W
  const ys=(v:number)=>PT+H-(v/0.36)*H
  const toPath=(arr:(number|null)[])=>arr.reduce<string>((acc,v,i)=>v!=null?acc+`${i===0||arr[i-1]==null?'M':'L'}${xs(i).toFixed(1)},${ys(v).toFixed(1)} `:acc,'')

  const KPI_CARDS = [
    { label:'Irradiance',        labelBm:'Pencahayaan',       v:kpis.irradiance_wm2,           unit:'W/m²', ref:'Peak: 1,050 W/m²',                                     warn:false },
    { label:'PR Ratio',          labelBm:'Nisbah PR',         v:kpis.pr_pct,                   unit:'%',    ref:'Target ≥75%',                                          warn:kpis.pr_pct<75 },
    { label:'Capacity Factor',   labelBm:'Faktor Kapasiti',   v:kpis.capacity_factor_pct,     unit:'%',    ref:'MY avg 18%',                                            warn:false },
    { label:"Today's Generation",labelBm:'Penjanaan Hari Ini',v:kpis.generation_today_mwh,    unit:'MWh',  ref:`Forecast: ${kpis.generation_forecast_mwh} MWh`,         warn:false },
  ]

  const WEATHER_ROWS = [
    { l:'Temperature', lBm:'Suhu',            v:`${weather.temperature_c}°C` },
    { l:'Humidity',    lBm:'Kelembapan',      v:`${weather.humidity_pct}%` },
    { l:'Wind Speed',  lBm:'Kelajuan Angin',  v:`${weather.wind_ms} m/s` },
    { l:'Cloud Cover', lBm:'Liputan Awan',    v:`${weather.cloud_pct}%` },
    { l:'UV Index',    lBm:'Indeks UV',       v:`${weather.uv_index}${weather.uv_index>=8?' (Very High)':''}` },
    { l:'Sunrise/Set', lBm:'Matahari',        v:`${weather.sunrise} / ${weather.sunset}` },
  ]

  const lastUpdate = live.timestamp ? new Date(live.timestamp).toLocaleTimeString('en-MY',{hour:'2-digit',minute:'2-digit',second:'2-digit'}) : '—'

  return (
    <div className="page-enter" style={{minHeight:'100vh',display:'flex',flexDirection:'column',fontFamily:"'Inter',-apple-system,sans-serif",color:'#1A1816',background:'#F0EFED'}}>

      <SiteNav active='operations' lang={lang} onLangChange={setLang} subnav={
        online===false ? (
          <span style={{fontSize:11,color:'#9B948C',background:'rgba(26,24,22,0.05)',border:'1px solid rgba(26,24,22,0.10)',padding:'3px 10px',borderRadius:12,fontWeight:600}}>
            ○ Offline — cached snapshot
          </span>
        ) : (
          <span style={{fontSize:11,color:'#059669',background:'#F0FDF4',border:'1px solid #BBF7D0',padding:'3px 10px',borderRadius:12,fontWeight:600,display:'flex',alignItems:'center',gap:6}}>
            <span className="sp-pulse" style={{width:7,height:7,borderRadius:'50%',background:'#059669',display:'inline-block'}}/>
            {bm?'Langsung':'Live'} · {lastUpdate}{live.demo_clock?' · demo clock':''}
          </span>
        )
      }/>

      <div style={{padding:'20px',maxWidth:1280,margin:'0 auto',width:'100%'}}>

        {/* KPI cards row */}
        <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:12,marginBottom:14}}>
          {KPI_CARDS.map(k=>(
            <div key={k.label} className="widget" style={{background:'#FFF',borderRadius:12,border:'1px solid rgba(26,24,22,0.08)',padding:'16px 18px'}}>
              <p style={{fontSize:11,color:'#9B948C',marginBottom:6,fontWeight:500}}>{bm?k.labelBm:k.label}</p>
              <div style={{display:'flex',alignItems:'baseline',gap:5,marginBottom:5}}>
                <span style={{fontSize:32,fontWeight:700,letterSpacing:'-0.04em',color:k.warn?'#DC2626':'#1A1816',transition:'color 0.3s'}}>{k.v}</span>
                <span style={{fontSize:13,color:'#9B948C',fontWeight:500}}>{k.unit}</span>
              </div>
              <p style={{fontSize:11,color:k.warn?'#D97706':'#059669',fontWeight:500}}>{k.ref}</p>
            </div>
          ))}
        </div>

        <div style={{display:'grid',gridTemplateColumns:'2fr 1fr',gap:12,marginBottom:14}}>

          {/* Generation chart */}
          <div className="widget" style={{background:'#FFF',borderRadius:12,border:'1px solid rgba(26,24,22,0.08)',padding:'16px 18px'}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:12}}>
              <div>
                <p style={{fontSize:13,fontWeight:600}}>{bm?'Penjanaan Harian':'Daily Generation'}</p>
                <p style={{fontSize:11,color:'#9B948C',marginTop:1}}>SEN-EPCC-2026-01 · {bm?'suapan langsung':'live feed'} · 43 MWp capacity</p>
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
              <defs>
                <linearGradient id="actGrad" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.15"/>
                  <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.01"/>
                </linearGradient>
              </defs>
              <path d={toPath(gen_planned)} fill="none" stroke="#9B948C" strokeWidth="1.5" strokeDasharray="5,3"/>
              <path d={toPath(gen_forecast)} fill="none" stroke="#D97706" strokeWidth="1.8" strokeDasharray="6,3"/>
              {lastActualIdx>=0&&(
                <path d={toPath(gen_actual)+`L${xs(lastActualIdx).toFixed(1)},${PT+H} L${xs(0).toFixed(1)},${PT+H}Z`} fill="url(#actGrad)" stroke="none"/>
              )}
              <path d={toPath(gen_actual)} fill="none" stroke="#1D4ED8" strokeWidth="2.5"/>
              {gen_actual.map((v,i)=>v!=null?<circle key={i} cx={xs(i)} cy={ys(v)} r={3.5} fill="#1D4ED8" stroke="#FFF" strokeWidth="1.5"/>:null)}
              <line x1={PL} y1={PT} x2={PL} y2={PT+H} stroke="rgba(26,24,22,0.12)" strokeWidth="1"/>
              <line x1={PL} y1={PT+H} x2={PL+W} y2={PT+H} stroke="rgba(26,24,22,0.12)" strokeWidth="1"/>
              {[0,2,4,6,8,10,12].map(i=>(
                <text key={i} x={xs(i)} y={PT+H+14} textAnchor="middle" fontSize="8.5" fill="#9B948C">{hours[i]}</text>
              ))}
              <text x={8} y={ys(0.18)} textAnchor="middle" fontSize="9" fill="#9B948C" transform={`rotate(-90,8,${ys(0.18)})`}>MWh</text>
            </svg>
          </div>

          {/* Weather */}
          <div style={{display:'flex',flexDirection:'column',gap:12}}>
            <div className="widget" style={{background:'#FFF',borderRadius:12,border:'1px solid rgba(26,24,22,0.08)',padding:'16px 18px',flex:1}}>
              <p style={{fontSize:13,fontWeight:600,marginBottom:10}}>{bm?'Cuaca Tapak':'Site Weather'} <span style={{fontSize:11,color:'#9B948C',fontWeight:400}}>· Senawang, N9</span></p>
              {WEATHER_ROWS.map(w=>(
                <div key={w.l} style={{display:'flex',justifyContent:'space-between',alignItems:'center',padding:'6px 0',borderBottom:'1px solid rgba(26,24,22,0.05)'}}>
                  <span style={{fontSize:12,color:'#6B6560'}}>{bm?w.lBm:w.l}</span>
                  <span style={{fontSize:12,fontWeight:600,fontFamily:'monospace'}}>{w.v}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Array performance */}
        <div className="widget" style={{background:'#FFF',borderRadius:12,border:'1px solid rgba(26,24,22,0.08)',padding:'16px 18px',marginBottom:14}}>
          <p style={{fontSize:13,fontWeight:600,marginBottom:12}}>{bm?'Prestasi Mengikut Susunan':'Performance by Array'}</p>
          <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:10}}>
            {Object.entries(arrays).map(([arr,d])=>(
              <div key={arr} style={{borderRadius:8,border:`1px solid ${d.status==='warn'?'#FECACA':'rgba(26,24,22,0.08)'}`,padding:'14px',background:d.status==='warn'?'#FEF2F2':'#FAFAF8'}}>
                <div style={{display:'flex',justifyContent:'space-between',marginBottom:10}}>
                  <span style={{fontSize:15,fontWeight:700}}>{arr}</span>
                  <span style={{fontSize:10.5,fontWeight:700,color:d.status==='warn'?'#DC2626':'#059669',textTransform:'uppercase'}}>{d.status==='warn'?'⚠ WARN':'✓ OK'}</span>
                </div>
                <div style={{marginBottom:8}}>
                  <div style={{display:'flex',justifyContent:'space-between',marginBottom:4}}>
                    <span style={{fontSize:11,color:'#9B948C'}}>PR Ratio</span>
                    <span style={{fontSize:12,fontWeight:600,color:d.pr<75?'#DC2626':d.pr<78?'#D97706':'#059669',transition:'color 0.3s'}}>{d.pr}%</span>
                  </div>
                  <div style={{height:4,borderRadius:2,background:'rgba(26,24,22,0.08)'}}>
                    <div style={{height:'100%',borderRadius:2,width:`${d.pr}%`,background:d.pr<75?'#DC2626':d.pr<78?'#D97706':'#059669',transition:'width 0.6s ease'}}/>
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
          ⚡ Telemetry is served live from the SitePilot API (simulated feed, refreshed every {POLL_MS/1000}s). In production the same endpoint is backed by inverter SCADA/IoT readings — the dashboard code does not change.
        </div>
      </div>

      <style>{`
        @keyframes spPulse { 0%,100%{opacity:1} 50%{opacity:0.35} }
        .sp-pulse { animation: spPulse 1.6s ease-in-out infinite; }
      `}</style>
    </div>
  )
}
