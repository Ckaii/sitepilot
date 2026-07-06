import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { MapContainer, TileLayer, Polygon, CircleMarker, Popup } from 'react-leaflet'
import SiteNav from '../components/SiteNav'
import { api } from '../lib/api'

type ScanId  = 'week1'|'week2'|'week3'|'week4'|'week5'
type Severity= 'high'|'medium'|'low'

// ── Site geometry (Senawang, Negeri Sembilan) ─────────────────────────────────
const CENTER: [number,number] = [2.7280, 101.9670]

const SITE_BOUNDARY: [number,number][] = [
  [2.7302,101.9648],[2.7302,101.9692],[2.7258,101.9692],[2.7258,101.9648],
]

const ARRAY_ZONES: Record<string,[number,number][]> = {
  A1:[[2.7300,101.9650],[2.7300,101.9669],[2.7282,101.9669],[2.7282,101.9650]],
  A2:[[2.7300,101.9671],[2.7300,101.9690],[2.7282,101.9690],[2.7282,101.9671]],
  B1:[[2.7280,101.9650],[2.7280,101.9669],[2.7260,101.9669],[2.7260,101.9650]],
  B2:[[2.7280,101.9671],[2.7280,101.9690],[2.7260,101.9690],[2.7260,101.9671]],
}

// ── Component-level: inverter string zones (6 strings per array) ──────────────
const ARR_BOUNDS: Record<string,{latS:number;latN:number;lonW:number;lonE:number}> = {
  A1:{latS:2.7282,latN:2.7300,lonW:101.9650,lonE:101.9669},
  A2:{latS:2.7282,latN:2.7300,lonW:101.9671,lonE:101.9690},
  B1:{latS:2.7260,latN:2.7280,lonW:101.9650,lonE:101.9669},
  B2:{latS:2.7260,latN:2.7280,lonW:101.9671,lonE:101.9690},
}

function buildInvZones(): {id:string;arr:string;coords:[number,number][]}[] {
  const out: {id:string;arr:string;coords:[number,number][]}[] = []
  for (const [arr, b] of Object.entries(ARR_BOUNDS)) {
    const strW = (b.lonE - b.lonW) / 6
    for (let s = 0; s < 6; s++) {
      const lW = b.lonW + s * strW, lE = b.lonW + (s+1) * strW
      out.push({ id:`${arr}-INV${s+1}`, arr, coords:[[b.latN,lW],[b.latN,lE],[b.latS,lE],[b.latS,lW]] })
    }
  }
  return out
}
const INV_ZONES = buildInvZones()

// INV string status per scan (id → 'ok'|'warn'|'err')
const INV_STATUS: Record<ScanId, Record<string,string>> = {
  week1: {'A1-INV3':'warn'},
  week2: {'A1-INV3':'err','B2-INV1':'warn','B2-INV2':'warn','B1-INV4':'warn'},
  week3: {'A1-INV3':'warn'},
  week4: {},
  week5: {},
}

function invColor(scan:ScanId, id:string): string {
  const st = INV_STATUS[scan][id]
  if (st==='err')  return '#DC2626'
  if (st==='warn') return '#D97706'
  return '#059669'
}

const ARRAY_STATUS: Record<ScanId,Record<string,{panels:number;pilesOk:number}>> = {
  week1:{A1:{panels:24,pilesOk:2},A2:{panels:24,pilesOk:3},B1:{panels:24,pilesOk:3},B2:{panels:24,pilesOk:3}},
  week2:{A1:{panels:24,pilesOk:2},A2:{panels:24,pilesOk:3},B1:{panels:24,pilesOk:3},B2:{panels:20,pilesOk:3}},
  week3:{A1:{panels:24,pilesOk:3},A2:{panels:24,pilesOk:3},B1:{panels:24,pilesOk:3},B2:{panels:22,pilesOk:3}},
  week4:{A1:{panels:24,pilesOk:3},A2:{panels:24,pilesOk:3},B1:{panels:24,pilesOk:3},B2:{panels:24,pilesOk:3}},
  week5:{A1:{panels:24,pilesOk:3},A2:{panels:24,pilesOk:3},B1:{panels:24,pilesOk:3},B2:{panels:24,pilesOk:3}},
}

const DEVIATIONS: Record<ScanId,{lat:number;lon:number;type:string;sev:Severity;label:string;action:string;invId:string}[]> = {
  week1:[{lat:2.7295,lon:101.9658,type:'Pile Offset',sev:'medium',label:'A1-P3: +1.8m lateral deviation',invId:'A1-INV3',action:'Survey & re-drive pile A1-P3. Recheck top-of-pile alignment within ±50mm tolerance before structural steel erection.'}],
  week2:[
    {lat:2.7295,lon:101.9658,type:'Pile Offset',sev:'high',label:'A1-P3: +2.1m — exceeds 2.0m threshold',invId:'A1-INV3',action:'STOP structural work on A1-STR3. Re-survey A1-P3 immediately. Deviation exceeds MS-1 acceptance threshold. Initiate corrective notice to civil subcontractor.'},
    {lat:2.7268,lon:101.9681,type:'Panel Shortfall',sev:'high',label:'B2: 20/24 panels installed',invId:'B2-INV1',action:'Expedite 4 remaining panels for B2. Current shortfall risks MS-2 payment milestone. Coordinate with logistics — ETA required within 48h.'},
    {lat:2.7291,lon:101.9669,type:'Missing Cable',sev:'medium',label:'DC cable C-04 absent at B1-INV4',invId:'B1-INV4',action:'Verify cable schedule for C-04. If omission, install DC string cable before energisation. Mark B1-INV4 as incomplete in commissioning checklist.'},
  ],
  week3:[{lat:2.7295,lon:101.9658,type:'Pile Offset',sev:'low',label:'A1-P3: residual +0.22m (monitoring)',invId:'A1-INV3',action:'Residual within tolerance. Continue monitoring in S4. No immediate action required. Flag for final as-built record.'}],
  week4:[],
  week5:[],
}

const SCAN_DATES: Record<ScanId,string> = {
  week1:'20 May 2026',week2:'27 May 2026',week3:'3 Jun 2026',week4:'10 Jun 2026',week5:'17 Jun 2026',
}

function arrayColor(scan:ScanId, arr:string): string {
  const d = ARRAY_STATUS[scan][arr]
  if (d.panels<20 || d.pilesOk<2) return '#DC2626'
  if (d.panels<24 || d.pilesOk<3) return '#D97706'
  return '#059669'
}

const SEV_C: Record<Severity,string> = {high:'#DC2626',medium:'#D97706',low:'#059669'}
const ALL: ScanId[] = ['week1','week2','week3','week4','week5']

// Zoomed satellite image around a deviation point
function devSatUrl(lat:number, lon:number): string {
  const d=0.0006
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${lon-d},${lat-d},${lon+d},${lat+d}&bboxSR=4326&size=220,130&format=png32&f=image`
}

// ── ArrayLabels (invisible markers for array popups) ─────────────────────────
function ArrayLabels({ scan }: { scan:ScanId }) {
  const centers: Record<string,[number,number]> = {
    A1:[2.7291,101.9659],A2:[2.7291,101.9680],B1:[2.7270,101.9659],B2:[2.7270,101.9680],
  }
  return (
    <>
      {Object.entries(ARRAY_ZONES).map(([arr])=>{
        const d=ARRAY_STATUS[scan][arr]
        const col=arrayColor(scan,arr)
        return (
          <CircleMarker key={arr} center={centers[arr]} radius={0} pathOptions={{opacity:0,fillOpacity:0}}>
            <Popup>
              <div style={{fontFamily:"'Inter',sans-serif",minWidth:140}}>
                <p style={{fontWeight:700,marginBottom:6}}>Array {arr}</p>
                <p style={{fontSize:12,color:col,fontWeight:600,marginBottom:3}}>
                  {d.panels}/24 panels · {d.pilesOk}/3 piles OK
                </p>
                {d.panels<24&&<p style={{fontSize:11,color:'#DC2626'}}>⚠ Panel shortfall</p>}
                {d.pilesOk<3&&<p style={{fontSize:11,color:'#D97706'}}>⚠ Pile offset deviation</p>}
              </div>
            </Popup>
          </CircleMarker>
        )
      })}
    </>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────
export default function MapPage() {
  const nav = useNavigate()
  const {logout} = useAuth()
  const [scan, setScan]           = useState<ScanId>('week2')
  const [selectedDev, setSelectedDev] = useState<number|null>(null)
  const [viewMode, setViewMode]   = useState<'array'|'string'>('array')
  const [lang, setLang]           = useState<'en'|'bm'>('en')
  const [serverDevs, setServerDevs] = useState<Partial<Record<ScanId, typeof DEVIATIONS['week1']>>>({})

  // Deviation geometry comes from the API when reachable; constants are the fallback
  useEffect(() => {
    api.scan(scan)
      .then(d => setServerDevs(prev => ({
        ...prev,
        [scan]: d.deviations.map(v => ({
          lat: v.lat, lon: v.lon, type: v.type,
          sev: v.severity, label: v.label, invId: v.inv_id, action: v.action,
        })),
      })))
      .catch(() => {})
  }, [scan])

  const devs = serverDevs[scan] ?? DEVIATIONS[scan]
  const statusCounts = {
    ok:  Object.keys(ARRAY_ZONES).filter(a=>arrayColor(scan,a)==='#059669').length,
    warn:Object.keys(ARRAY_ZONES).filter(a=>arrayColor(scan,a)==='#D97706').length,
    err: Object.keys(ARRAY_ZONES).filter(a=>arrayColor(scan,a)==='#DC2626').length,
  }
  const selDev = selectedDev!=null ? devs[selectedDev] : null

  return (
    <div className="page-enter" style={{height:'100vh',display:'flex',flexDirection:'column',fontFamily:"'Inter',-apple-system,sans-serif",color:'#1A1816'}}>

      <SiteNav active='map' lang={lang} onLangChange={setLang} subnav={
        <>
          {/* View mode toggle */}
          <div style={{display:'flex',background:'rgba(26,24,22,0.05)',border:'1px solid rgba(26,24,22,0.10)',borderRadius:6,overflow:'hidden'}}>
            {(['array','string'] as const).map(m=>(
              <button key={m} onClick={()=>setViewMode(m)}
                style={{padding:'5px 12px',border:'none',cursor:'pointer',fontSize:12,fontWeight:500,fontFamily:'inherit',background:viewMode===m?'#1A1816':'transparent',color:viewMode===m?'#FAFAF8':'#6B6560',borderRight:m==='array'?'1px solid rgba(26,24,22,0.10)':'none'}}>
                {m==='array'?'Array View':'String View'}
              </button>
            ))}
          </div>
          {/* Scan selector */}
          <div style={{display:'flex',background:'rgba(26,24,22,0.05)',border:'1px solid rgba(26,24,22,0.10)',borderRadius:6,overflow:'hidden'}}>
            {ALL.map((s,i)=>(
              <button key={s} onClick={()=>{setScan(s);setSelectedDev(null)}}
                style={{padding:'5px 12px',border:'none',cursor:'pointer',fontSize:12,fontWeight:500,fontFamily:'inherit',background:scan===s?'#1A1816':'transparent',color:scan===s?'#FAFAF8':'#6B6560',borderRight:i<4?'1px solid rgba(26,24,22,0.10)':'none'}}>
                S{i+1}
              </button>
            ))}
          </div>
          {/* Legend */}
          <div style={{display:'flex',gap:10,alignItems:'center',padding:'0 10px',height:30,background:'#FAFAF8',border:'1px solid rgba(26,24,22,0.10)',borderRadius:6}}>
            {[['#059669','OK'],['#D97706','Partial'],['#DC2626','Deviation']].map(([c,l])=>(
              <div key={l} style={{display:'flex',alignItems:'center',gap:4}}>
                <div style={{width:8,height:8,borderRadius:2,background:c,opacity:0.85}}/>
                <span style={{fontSize:11,color:'#6B6560'}}>{l}</span>
              </div>
            ))}
          </div>
        </>
      }/>

      {/* Main area */}
      <div style={{flex:1,display:'flex',overflow:'hidden'}}>

        {/* Left panel */}
        <div style={{width:272,background:'#FFFFFF',borderRight:'1px solid rgba(26,24,22,0.08)',display:'flex',flexDirection:'column',flexShrink:0,overflow:'auto'}}>

          {/* Site summary */}
          <div style={{padding:'14px 16px 0'}}>
            <p style={{fontSize:13,fontWeight:700,marginBottom:1}}>SEN-EPCC-2026-01</p>
            <p style={{fontSize:11,color:'#9B948C',marginBottom:10}}>Senawang, Negeri Sembilan · {SCAN_DATES[scan]}</p>

            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:5,marginBottom:14}}>
              {[{v:statusCounts.ok,l:'OK',c:'#059669',bg:'#F0FDF4'},{v:statusCounts.warn,l:'Partial',c:'#D97706',bg:'#FFFBEB'},{v:statusCounts.err,l:'Issue',c:'#DC2626',bg:'#FEF2F2'}].map(({v,l,c,bg})=>(
                <div key={l} style={{background:bg,border:`1px solid ${c}30`,borderRadius:7,padding:'8px 6px',textAlign:'center'}}>
                  <p style={{fontSize:20,fontWeight:700,color:c,lineHeight:1}}>{v}</p>
                  <p style={{fontSize:10,color:c,marginTop:3}}>{l}</p>
                </div>
              ))}
            </div>

            {/* Arrays list */}
            <p style={{fontSize:10,fontWeight:600,color:'#9B948C',textTransform:'uppercase',letterSpacing:'0.06em',marginBottom:7}}>Arrays</p>
            {Object.keys(ARRAY_ZONES).map(arr=>{
              const d=ARRAY_STATUS[scan][arr]; const col=arrayColor(scan,arr)
              // Count INV issues for this array
              const invIssues = INV_ZONES.filter(z=>z.arr===arr && INV_STATUS[scan][z.id]).length
              return (
                <div key={arr} style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'8px 0',borderBottom:'1px solid rgba(26,24,22,0.05)'}}>
                  <div style={{display:'flex',alignItems:'center',gap:7}}>
                    <div style={{width:8,height:8,borderRadius:2,background:col,flexShrink:0}}/>
                    <span style={{fontSize:12.5,fontWeight:600}}>{arr}</span>
                  </div>
                  <div style={{textAlign:'right'}}>
                    <p style={{fontSize:11,color:d.panels<24?'#DC2626':'#6B6560'}}>{d.panels}/24 panels</p>
                    {viewMode==='string'&&invIssues>0&&<p style={{fontSize:10,color:'#D97706'}}>{invIssues} string{invIssues>1?'s':''} affected</p>}
                  </div>
                </div>
              )
            })}
          </div>

          {/* Deviation list OR detail panel */}
          <div style={{padding:'14px 16px',flex:1}}>
            {selDev ? (
              /* ── Deviation detail card ── */
              <div>
                <button onClick={()=>setSelectedDev(null)}
                  style={{fontSize:11,color:'#6B6560',background:'none',border:'none',cursor:'pointer',fontFamily:'inherit',padding:0,marginBottom:10,display:'flex',alignItems:'center',gap:4}}>
                  ← {devs.length} Deviation{devs.length!==1?'s':''}
                </button>

                {/* Zoomed satellite image */}
                <div style={{borderRadius:7,overflow:'hidden',marginBottom:10,height:120,position:'relative'}}>
                  <img src={devSatUrl(selDev.lat,selDev.lon)} alt="Site view"
                    style={{width:'100%',height:'100%',objectFit:'cover'}}/>
                  <div style={{position:'absolute',top:6,left:6,background:SEV_C[selDev.sev],color:'#fff',fontSize:9,fontWeight:700,padding:'2px 7px',borderRadius:3,textTransform:'uppercase'}}>
                    {selDev.sev}
                  </div>
                </div>

                {/* Deviation info */}
                <p style={{fontSize:13,fontWeight:700,marginBottom:3}}>{selDev.type}</p>
                <p style={{fontSize:11.5,color:'#6B6560',marginBottom:10,lineHeight:1.5}}>{selDev.label}</p>

                <div style={{background:'#FAFAF8',border:'1px solid rgba(26,24,22,0.07)',borderRadius:7,padding:'10px',marginBottom:10}}>
                  <p style={{fontSize:10,fontWeight:600,color:'#9B948C',textTransform:'uppercase',letterSpacing:'0.06em',marginBottom:5}}>AI Recommended Action</p>
                  <p style={{fontSize:11.5,lineHeight:1.6,color:'#1A1816'}}>{selDev.action}</p>
                </div>

                <div style={{display:'flex',gap:6,marginBottom:8}}>
                  <div style={{flex:1,background:'#F0FDF4',border:'1px solid #BBF7D0',borderRadius:6,padding:'7px 8px'}}>
                    <p style={{fontSize:9.5,color:'#9B948C',marginBottom:2}}>STRING</p>
                    <p style={{fontSize:11.5,fontWeight:600,color:'#059669'}}>{selDev.invId}</p>
                  </div>
                  <div style={{flex:1,background:'#FFFBEB',border:'1px solid #FDE68A',borderRadius:6,padding:'7px 8px'}}>
                    <p style={{fontSize:9.5,color:'#9B948C',marginBottom:2}}>SCAN</p>
                    <p style={{fontSize:11.5,fontWeight:600,color:'#D97706'}}>S{ALL.indexOf(scan)+1} · {SCAN_DATES[scan]}</p>
                  </div>
                </div>

                <button onClick={()=>nav('/dashboard')}
                  style={{width:'100%',padding:'8px',borderRadius:7,border:'none',background:'#1A1816',color:'#FFF',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
                  Create Work Order ↗
                </button>
              </div>
            ) : (
              /* ── Deviation list ── */
              <>
                <p style={{fontSize:10,fontWeight:600,color:'#9B948C',textTransform:'uppercase',letterSpacing:'0.06em',marginBottom:8}}>
                  Deviations · {devs.length}
                </p>
                {devs.length===0
                  ?<p style={{fontSize:12,color:'#9B948C',fontStyle:'italic'}}>No deviations this scan</p>
                  :devs.map((d,i)=>(
                    <div key={i} onClick={()=>setSelectedDev(i)}
                      style={{padding:'10px 12px',borderRadius:7,marginBottom:6,cursor:'pointer',border:`1px solid rgba(26,24,22,0.08)`,background:'#FAFAF8',transition:'all 0.12s'}}>
                      <div style={{display:'flex',justifyContent:'space-between',marginBottom:3}}>
                        <span style={{fontSize:12,fontWeight:600}}>{d.type}</span>
                        <span style={{fontSize:10,fontWeight:700,color:SEV_C[d.sev],textTransform:'uppercase',background:`${SEV_C[d.sev]}18`,padding:'1px 6px',borderRadius:3}}>{d.sev}</span>
                      </div>
                      <p style={{fontSize:11,color:'#9B948C'}}>{d.label}</p>
                      <p style={{fontSize:10,color:'#9B948C',marginTop:3}}>Click for detail →</p>
                    </div>
                  ))
                }
              </>
            )}
          </div>
        </div>

        {/* Map */}
        <div style={{flex:1,position:'relative'}}>
          <MapContainer center={CENTER} zoom={17} style={{height:'100%',width:'100%'}} zoomControl>
            <TileLayer
              url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              attribution='Tiles &copy; Esri'
              maxZoom={20}
            />

            {/* Site boundary */}
            <Polygon positions={SITE_BOUNDARY} pathOptions={{color:'#F59E0B',weight:2,fillOpacity:0,dashArray:'10,5'}}/>

            {viewMode==='array' ? (
              /* ── Array view ── */
              <>
                {Object.entries(ARRAY_ZONES).map(([arr,coords])=>{
                  const col=arrayColor(scan,arr); const d=ARRAY_STATUS[scan][arr]
                  return (
                    <Polygon key={arr} positions={coords} pathOptions={{color:col,weight:2,fillColor:col,fillOpacity:0.22}}>
                      <Popup>
                        <div style={{fontFamily:"'Inter',sans-serif",minWidth:150}}>
                          <p style={{fontWeight:700,fontSize:13,marginBottom:5}}>Array {arr}</p>
                          <p style={{fontSize:12,marginBottom:2}}><b>Panels:</b> <span style={{color:d.panels<24?'#DC2626':'#059669'}}>{d.panels}/24</span></p>
                          <p style={{fontSize:12,marginBottom:2}}><b>Piles OK:</b> <span style={{color:d.pilesOk<3?'#D97706':'#059669'}}>{d.pilesOk}/3</span></p>
                          <p style={{fontSize:11,color:'#9B948C',marginTop:4}}>Switch to String View for inverter detail</p>
                        </div>
                      </Popup>
                    </Polygon>
                  )
                })}
                <ArrayLabels scan={scan}/>
              </>
            ) : (
              /* ── String/component view ── */
              <>
                {INV_ZONES.map(({id,arr,coords})=>{
                  const col=invColor(scan,id)
                  const st=INV_STATUS[scan][id]
                  const panels = st==='err'?3:st==='warn'?3:4
                  return (
                    <Polygon key={id} positions={coords}
                      pathOptions={{color:col,weight:1.5,fillColor:col,fillOpacity:st?0.45:0.20}}>
                      <Popup>
                        <div style={{fontFamily:"'Inter',sans-serif",minWidth:160}}>
                          <p style={{fontWeight:700,fontSize:13,marginBottom:4}}>{id}</p>
                          <p style={{fontSize:12,color:col,fontWeight:600,marginBottom:3}}>
                            {st==='err'?'⚠ Deviation — action required':st==='warn'?'⚠ Partial — monitoring':'✓ OK'}
                          </p>
                          <p style={{fontSize:11,color:'#6B6560'}}>{panels}/4 panels operational</p>
                          <p style={{fontSize:11,color:'#9B948C',marginTop:3}}>Array {arr} · Scan S{ALL.indexOf(scan)+1}</p>
                        </div>
                      </Popup>
                    </Polygon>
                  )
                })}
              </>
            )}

            {/* Deviation markers — always visible */}
            {devs.map((d,i)=>(
              <CircleMarker key={i} center={[d.lat,d.lon]} radius={selectedDev===i?16:12}
                pathOptions={{color:SEV_C[d.sev],fillColor:SEV_C[d.sev],fillOpacity:0.8,weight:selectedDev===i?3:2}}
                eventHandlers={{click:()=>setSelectedDev(selectedDev===i?null:i)}}>
                <Popup>
                  <div style={{fontFamily:"'Inter',sans-serif",minWidth:165}}>
                    <div style={{display:'flex',justifyContent:'space-between',marginBottom:5}}>
                      <span style={{fontWeight:700,fontSize:13}}>{d.type}</span>
                      <span style={{fontSize:10,fontWeight:700,color:SEV_C[d.sev],textTransform:'uppercase',background:`${SEV_C[d.sev]}18`,padding:'1px 6px',borderRadius:3}}>{d.sev}</span>
                    </div>
                    <p style={{fontSize:12,color:'#6B6560',marginBottom:3}}>{d.label}</p>
                    <p style={{fontSize:11,color:'#9B948C'}}>S{ALL.indexOf(scan)+1} · {SCAN_DATES[scan]}</p>
                    <p style={{fontSize:11,color:'#1D4ED8',marginTop:5,cursor:'pointer'}} onClick={()=>setSelectedDev(i)}>View detail in panel →</p>
                  </div>
                </Popup>
              </CircleMarker>
            ))}
          </MapContainer>

          {/* View mode badge */}
          <div style={{position:'absolute',top:12,right:12,zIndex:1000,background:'rgba(26,24,22,0.82)',backdropFilter:'blur(8px)',borderRadius:8,padding:'6px 12px',pointerEvents:'none'}}>
            <p style={{fontSize:11,color:'#FAFAF8',fontWeight:600}}>{viewMode==='string'?'String / Inverter View':'Array View'}</p>
            <p style={{fontSize:10,color:'rgba(255,255,255,0.6)'}}>{viewMode==='string'?`${INV_ZONES.length} strings · ${Object.values(INV_STATUS[scan]).length} affected`:`${Object.keys(ARRAY_ZONES).length} arrays`}</p>
          </div>

          {/* Floating scan badge */}
          <div style={{position:'absolute',bottom:28,left:'50%',transform:'translateX(-50%)',zIndex:1000,background:'rgba(26,24,22,0.82)',backdropFilter:'blur(8px)',borderRadius:20,padding:'6px 16px',pointerEvents:'none'}}>
            <p style={{fontSize:12,color:'#FAFAF8',fontWeight:500}}>
              Scan S{ALL.indexOf(scan)+1} · {SCAN_DATES[scan]} · {devs.length} deviation{devs.length!==1?'s':''}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
