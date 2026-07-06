import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import SiteNav from '../components/SiteNav'
import { api } from '../lib/api'

type ScanId  = 'week1'|'week2'|'week3'|'week4'|'week5'|'week6'
type Severity= 'high'|'medium'|'low'
type Lang    = 'en'|'bm'
type UploadStep = 'idle'|'modal'|'selected'|'uploading'|'processing'|'done'

const SEV_C: Record<Severity,string> = {high:'#DC2626',medium:'#D97706',low:'#059669'}
const BASE_SCANS: ScanId[] = ['week1','week2','week3','week4','week5']

// ESRI static export — same site bbox, large canvas for the viewer
const BBOX = {W:101.9648,S:2.7258,E:101.9692,N:2.7302}
const ORT_W=700, ORT_H=360
const ORT_URL = `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${BBOX.W},${BBOX.S},${BBOX.E},${BBOX.N}&bboxSR=4326&size=${ORT_W},${ORT_H}&format=png32&f=image`

// Convert lat/lon to SVG pixel coords on ORT_W×ORT_H canvas
const llToXY = (lat:number, lon:number): [number,number] => [
  (lon - BBOX.W) / (BBOX.E - BBOX.W) * ORT_W,
  (BBOX.N - lat) / (BBOX.N - BBOX.S) * ORT_H,
]

interface DetBox {
  id:string; lat:number; lon:number; bw:number; bh:number   // bw/bh in metres, converted to approx px
  sev:Severity; type:string; label:string; action:string; invId:string
}

// Detection bounding boxes per scan (lat/lon centre + width/height in degrees)
const DL = 0.00025   // ~28m half-side
const DS = 0.00015   // ~17m half-side for smaller boxes

const DETECTIONS: Record<ScanId, DetBox[]> = {
  week1:[
    {id:'D01',lat:2.7295,lon:101.9658,bw:DL,bh:DL,sev:'medium',type:'Pile Offset',label:'A1-P3 lateral +1.8m',invId:'A1-INV3',action:'Survey & re-drive pile A1-P3. Recheck alignment before structural steel erection.'},
  ],
  week2:[
    {id:'D01',lat:2.7295,lon:101.9658,bw:DL,bh:DL,sev:'high',type:'Pile Offset',label:'A1-P3 +2.1m — exceeds 2.0m threshold',invId:'A1-INV3',action:'STOP structural work on A1-STR3. Re-survey immediately. Deviation exceeds MS-1 acceptance threshold.'},
    {id:'D02',lat:2.7268,lon:101.9681,bw:DL*1.8,bh:DL*1.4,sev:'high',type:'Panel Shortfall',label:'B2: 20/24 panels installed',invId:'B2-INV1',action:'Expedite 4 remaining panels. Shortfall risks MS-2 payment gate. Logistics ETA required within 48h.'},
    {id:'D03',lat:2.7291,lon:101.9669,bw:DS,bh:DS,sev:'medium',type:'Missing Cable',label:'DC cable C-04 absent at B1-INV4',invId:'B1-INV4',action:'Verify cable schedule for C-04. Install DC string cable before energisation. Mark incomplete in commissioning checklist.'},
  ],
  week3:[
    {id:'D01',lat:2.7295,lon:101.9658,bw:DS,bh:DS,sev:'low',type:'Pile Offset',label:'A1-P3 residual +0.22m (monitoring)',invId:'A1-INV3',action:'Within tolerance. Monitor S4. Flag for final as-built record.'},
  ],
  week4:[],
  week5:[],
  // week6 is populated after upload — mock result from vision model
  week6:[
    {id:'D01',lat:2.7285,lon:101.9663,bw:DS,bh:DS,sev:'low',type:'Cable Routing',label:'C-08 minor routing deviation (8cm)',invId:'B1-INV2',action:'Within tolerance for HV/LV phase. Monitor at S7. No immediate action required.'},
  ],
}

const SCAN_META: Record<ScanId,{date:string;dateBm:string;label:string;labelBm:string;panels:number;area:string;gsd:string;drone:string;desc:string;descBm:string}> = {
  week1:{date:'20 May 2026',dateBm:'20 Mei 2026',label:'S1 — Foundation Piling',labelBm:'S1 — Pemancangan Asas',panels:96,area:'4.3 ha',gsd:'2.1 cm/px',drone:'DJI Matrice 350 RTK',desc:'Piling in progress. 53/60 piles complete. A1-P3 lateral offset detected.',descBm:'Pemancangan dalam kemajuan. 53/60 cerucuk siap. Offset A1-P3 dikesan.'},
  week2:{date:'27 May 2026',dateBm:'27 Mei 2026',label:'S2 — Structural Install',labelBm:'S2 — Pemasangan Struktur',panels:92,area:'4.3 ha',gsd:'2.1 cm/px',drone:'DJI Matrice 350 RTK',desc:'3 deviations detected. A1-P3 worsened. B2 panel shortfall and missing cable C-04.',descBm:'3 sisihan dikesan. A1-P3 bertambah teruk. Kekurangan panel B2 dan kabel C-04 hilang.'},
  week3:{date:'3 Jun 2026',dateBm:'3 Jun 2026',label:'S3 — Pre-Electrical',labelBm:'S3 — Pra-Elektrik',panels:94,area:'4.3 ha',gsd:'2.1 cm/px',drone:'DJI Matrice 350 RTK',desc:'Most deviations resolved. A1-P3 residual 0.22m — within tolerance.',descBm:'Kebanyakan sisihan diselesaikan. Sisa A1-P3 0.22m — dalam toleransi.'},
  week4:{date:'10 Jun 2026',dateBm:'10 Jun 2026',label:'S4 — Structural Complete',labelBm:'S4 — Struktur Siap',panels:96,area:'4.3 ha',gsd:'2.1 cm/px',drone:'DJI Matrice 350 RTK',desc:'All structural work complete. 96/96 panels. No deviations.',descBm:'Semua kerja struktur siap. 96/96 panel. Tiada sisihan.'},
  week5:{date:'17 Jun 2026',dateBm:'17 Jun 2026',label:'S5 — Electrical Start',labelBm:'S5 — Mula Elektrik',panels:96,area:'4.3 ha',gsd:'2.1 cm/px',drone:'DJI Matrice 350 RTK',desc:'Structural sign-off complete. Electrical works at 22%. No structural deviations.',descBm:'Pengesahan struktur siap. Kerja elektrik 22%. Tiada sisihan struktur.'},
  week6:{date:'24 Jun 2026',dateBm:'24 Jun 2026',label:'S6 — Electrical Progress',labelBm:'S6 — Kemajuan Elektrik',panels:96,area:'4.3 ha',gsd:'2.1 cm/px',drone:'DJI Matrice 350 RTK',desc:'Uploaded by user. 1 minor cable routing deviation detected by AI model. Electrical at 38%.',descBm:'Dimuat naik oleh pengguna. 1 sisihan penghalaan kabel kecil dikesan oleh model AI. Elektrik 38%.'},
}

function SeverityBadge({ sev }: { sev:Severity }) {
  return (
    <span style={{fontSize:9.5,fontWeight:700,color:SEV_C[sev],textTransform:'uppercase',background:`${SEV_C[sev]}18`,padding:'2px 7px',borderRadius:4,whiteSpace:'nowrap'}}>
      {sev}
    </span>
  )
}

export default function ScansPage() {
  const nav = useNavigate()
  const {logout} = useAuth()
  const [scan,    setScan]    = useState<ScanId>('week2')
  const [lang, setLang]       = useState<Lang>('en')
  const [selIdx,  setSelIdx]  = useState<number|null>(null)
  const [upStep,  setUpStep]  = useState<UploadStep>('idle')
  const [upFile,  setUpFile]  = useState<File|null>(null)
  const [upPct,   setUpPct]   = useState(0)
  const [upProc,  setUpProc]  = useState('')
  const [hasW6,   setHasW6]   = useState(false)   // true after successful upload
  const [dragging,setDragging]= useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const bm = lang==='bm'

  const ALL: ScanId[] = hasW6 ? [...BASE_SCANS,'week6'] : BASE_SCANS
  const [serverDets, setServerDets] = useState<Partial<Record<ScanId, DetBox[]>>>({})

  // Detection boxes come from the API when reachable; constants are the fallback
  useEffect(() => {
    api.scan(scan)
      .then(d => setServerDets(prev => ({
        ...prev,
        [scan]: d.deviations.map(v => ({
          id: v.id, lat: v.lat, lon: v.lon,
          // Box size by type/severity (server stores geo point; display box is a UI concern)
          bw: v.type === 'Panel Shortfall' ? DL*1.8 : v.severity === 'high' ? DL : DS,
          bh: v.type === 'Panel Shortfall' ? DL*1.4 : v.severity === 'high' ? DL : DS,
          sev: v.severity, type: v.type, label: v.label,
          invId: v.inv_id, action: v.action,
        })),
      })))
      .catch(() => {})
  }, [scan])

  const meta = SCAN_META[scan]
  const dets = serverDets[scan] ?? DETECTIONS[scan]
  const sel  = selIdx!=null ? dets[selIdx] : null

  // ── Upload: real API call + animated progress ────────────────────────────
  const [upResult, setUpResult] = useState<Record<string,unknown>|null>(null)

  function startUpload(file: File) {
    setUpFile(file); setUpStep('uploading'); setUpPct(0); setUpResult(null)

    // Progress bar animation (visual only — real progress via XHR would need XMLHttpRequest)
    let pct = 0
    const tick = setInterval(()=>{
      pct += Math.random() * 14 + 4
      if (pct >= 95) { clearInterval(tick); setUpPct(95) }
      else setUpPct(Math.round(pct))
    }, 130)

    // Fire real API call in parallel
    const form = new FormData()
    form.append('file', file)

    fetch('http://localhost:8000/upload-scan', { method:'POST', body:form })
      .then(r => r.json())
      .then(data => {
        clearInterval(tick); setUpPct(100)
        setTimeout(() => {
          setUpResult(data)
          runProcessing(data)
        }, 300)
      })
      .catch(() => {
        // API offline — fall back to mock so demo still works
        clearInterval(tick); setUpPct(100)
        setTimeout(() => runProcessing(null), 300)
      })
  }

  function runProcessing(apiResult: Record<string,unknown>|null) {
    setUpStep('processing')
    const devCount = apiResult
      ? (apiResult.total_deviations as number) ?? 0
      : 1  // mock fallback

    const steps = [
      'Georeferencing image…',
      'Calling Roboflow aerial-solar-panels/6…',
      'Running panel count comparison…',
      'Scoring deviation severity…',
      'Drafting corrective notice…',
      `${devCount} deviation${devCount!==1?'s':''} found`,
    ]
    let i = 0; setUpProc(steps[0])
    const t = setInterval(()=>{
      i++
      if (i >= steps.length) { clearInterval(t); setUpStep('done'); setHasW6(true) }
      else setUpProc(steps[i])
    }, 520)
  }

  function handleFileDrop(e: React.DragEvent) {
    e.preventDefault(); setDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) { setUpFile(file); setUpStep('selected') }
  }

  function closeModal() {
    if (upStep === 'uploading' || upStep === 'processing') return
    setUpStep('idle'); setUpFile(null); setUpPct(0); setUpProc('')
  }

  return (
    <div className="page-enter" style={{height:'100vh',display:'flex',flexDirection:'column',fontFamily:"'Inter',-apple-system,sans-serif",color:'#1A1816',background:'#F0EFED'}}>

      <SiteNav active='scans' lang={lang} onLangChange={setLang} subnav={
        <button onClick={()=>nav('/map')}
          style={{padding:'5px 12px',borderRadius:6,fontSize:12,border:'1px solid rgba(26,24,22,0.14)',background:'#FFF',cursor:'pointer',fontFamily:'inherit',color:'#1A1816'}}>
          {lang==='bm'?'Buka Peta ↗':'Open Map ↗'}
        </button>
      }/>

      {/* Scan timeline strip */}
      <div style={{background:'#FFFFFF',borderBottom:'1px solid rgba(26,24,22,0.08)',padding:'10px 20px',display:'flex',gap:8,alignItems:'center',flexShrink:0}}>
        <span style={{fontSize:11.5,fontWeight:600,color:'#9B948C',marginRight:4}}>SCANS</span>
        {ALL.map((s,i)=>{
          const m=SCAN_META[s]; const d=DETECTIONS[s]; const active=s===scan
          return (
            <button key={s} onClick={()=>{setScan(s);setSelIdx(null)}}
              style={{display:'flex',flexDirection:'column',alignItems:'flex-start',padding:'8px 14px',borderRadius:8,border:`1.5px solid ${active?'#1A1816':'rgba(26,24,22,0.10)'}`,background:active?'#1A1816':'#FFF',cursor:'pointer',fontFamily:'inherit',minWidth:130,textAlign:'left',transition:'all 0.1s'}}>
              <span style={{fontSize:11,fontWeight:700,color:active?'#FAFAF8':'#1A1816',marginBottom:2}}>S{i+1} · {m.date}</span>
              <span style={{fontSize:10,color:active?'rgba(255,255,255,0.65)':'#9B948C'}}>{bm?m.labelBm:m.label}</span>
              {d.length>0&&<span style={{fontSize:9.5,color:active?'#FCA5A5':'#DC2626',marginTop:3,fontWeight:600}}>{d.length} deviation{d.length>1?'s':''}</span>}
              {d.length===0&&<span style={{fontSize:9.5,color:active?'#6EE7B7':'#059669',marginTop:3,fontWeight:600}}>✓ clear</span>}
            </button>
          )
        })}

        {/* Upload button */}
        <button onClick={()=>setUpStep('modal')}
          style={{display:'flex',flexDirection:'column',alignItems:'flex-start',padding:'8px 14px',borderRadius:8,
            border:'1.5px dashed rgba(26,24,22,0.25)',background:'transparent',cursor:'pointer',fontFamily:'inherit',
            minWidth:130,textAlign:'left',transition:'all 0.1s',color:'#6B6560'}}>
          <span style={{fontSize:11,fontWeight:700,marginBottom:2,color:'#1A1816'}}>+ {bm?'Muat Naik':'Upload Scan'}</span>
          <span style={{fontSize:10,color:'#9B948C'}}>{bm?'GeoTIFF / JPG':'GeoTIFF / JPG'}</span>
          {hasW6&&<span style={{fontSize:9.5,color:'#059669',marginTop:3,fontWeight:600}}>S6 ready ✓</span>}
        </button>
      </div>

      {/* Main content */}
      <div style={{flex:1,display:'flex',overflow:'hidden'}}>

        {/* Orthophoto + detections */}
        <div style={{flex:1,display:'flex',flexDirection:'column',overflow:'hidden'}}>

          {/* Metadata bar */}
          <div style={{background:'rgba(26,24,22,0.88)',padding:'8px 16px',display:'flex',gap:24,alignItems:'center',flexShrink:0}}>
            {[
              {l:'SCAN',v:`S${ALL.indexOf(scan)+1}`},
              {l:'DATE',v:bm?meta.dateBm:meta.date},
              {l:'GSD',v:meta.gsd},
              {l:'AREA',v:meta.area},
              {l:'DRONE',v:meta.drone},
              {l:'PANELS',v:`${meta.panels}/96`},
            ].map(({l,v})=>(
              <div key={l}>
                <p style={{fontSize:8.5,color:'rgba(255,255,255,0.45)',fontFamily:'monospace',letterSpacing:'0.08em',marginBottom:1}}>{l}</p>
                <p style={{fontSize:11.5,color:'#FAFAF8',fontWeight:600,fontFamily:'monospace'}}>{v}</p>
              </div>
            ))}
            <div style={{flex:1}}/>
            <div style={{display:'flex',gap:12,alignItems:'center'}}>
              {([['#DC2626','High'],['#D97706','Medium'],['#059669','Low']] as const).map(([c,l])=>(
                <div key={l} style={{display:'flex',alignItems:'center',gap:5}}>
                  <div style={{width:10,height:10,borderRadius:1,border:`2px solid ${c}`}}/>
                  <span style={{fontSize:10.5,color:'rgba(255,255,255,0.65)'}}>{l}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Orthophoto */}
          <div style={{flex:1,position:'relative',overflow:'hidden'}}>
            <img src={ORT_URL} alt="Orthophoto"
              style={{width:'100%',height:'100%',objectFit:'contain',background:'#111',display:'block'}}/>

            {/* Detection overlays */}
            <svg viewBox={`0 0 ${ORT_W} ${ORT_H}`}
              style={{position:'absolute',inset:0,width:'100%',height:'100%',pointerEvents:'none'}}>
              {dets.map((det,i)=>{
                const [cx,cy] = llToXY(det.lat, det.lon)
                const hw = det.bw / (BBOX.E-BBOX.W) * ORT_W
                const hh = det.bh / (BBOX.N-BBOX.S) * ORT_H
                const x=cx-hw/2, y=cy-hh/2, w=hw, h=hh
                const col = SEV_C[det.sev]
                const active = selIdx===i
                return (
                  <g key={det.id} style={{cursor:'pointer',pointerEvents:'all'}}
                    onClick={()=>setSelIdx(selIdx===i?null:i)}>
                    {/* Detection rectangle */}
                    <rect x={x} y={y} width={w} height={h}
                      fill={col} fillOpacity={active?0.3:0.12}
                      stroke={col} strokeWidth={active?2.5:1.8}
                      strokeDasharray={active?'none':'4,2'}/>
                    {/* Corner brackets */}
                    <path d={`M${x},${y+8} L${x},${y} L${x+8},${y}`} fill="none" stroke={col} strokeWidth={2}/>
                    <path d={`M${x+w-8},${y} L${x+w},${y} L${x+w},${y+8}`} fill="none" stroke={col} strokeWidth={2}/>
                    <path d={`M${x},${y+h-8} L${x},${y+h} L${x+8},${y+h}`} fill="none" stroke={col} strokeWidth={2}/>
                    <path d={`M${x+w-8},${y+h} L${x+w},${y+h} L${x+w},${y+h-8}`} fill="none" stroke={col} strokeWidth={2}/>
                    {/* ID tag */}
                    <rect x={x} y={y-18} width={32} height={16} fill={col} rx={3}/>
                    <text x={x+3} y={y-6} fontSize={9.5} fill="#fff" fontWeight="800">{det.id}</text>
                  </g>
                )
              })}
            </svg>

            {/* Empty state */}
            {dets.length===0&&(
              <div style={{position:'absolute',inset:0,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',pointerEvents:'none'}}>
                <div style={{background:'rgba(5,150,105,0.85)',borderRadius:12,padding:'16px 28px',textAlign:'center'}}>
                  <p style={{fontSize:28,marginBottom:4}}>✓</p>
                  <p style={{fontSize:15,fontWeight:700,color:'#fff',marginBottom:2}}>{bm?'Tiada Sisihan':'No Deviations'}</p>
                  <p style={{fontSize:12,color:'rgba(255,255,255,0.8)'}}>{bm?meta.descBm:meta.desc}</p>
                </div>
              </div>
            )}

            {/* ESRI attribution */}
            <span style={{position:'absolute',bottom:6,right:8,fontSize:9,color:'rgba(255,255,255,0.5)',background:'rgba(0,0,0,0.3)',padding:'1px 4px',borderRadius:2,pointerEvents:'none'}}>
              © Esri, i-cubed, USDA, USGS
            </span>
          </div>

          {/* Scan description bar */}
          <div style={{background:'rgba(26,24,22,0.06)',borderTop:'1px solid rgba(26,24,22,0.08)',padding:'8px 16px',flexShrink:0}}>
            <p style={{fontSize:12,color:'#4B4540'}}>{bm?meta.descBm:meta.desc}</p>
          </div>
        </div>

        {/* Right panel: detection detail */}
        <div style={{width:300,background:'#FFFFFF',borderLeft:'1px solid rgba(26,24,22,0.08)',display:'flex',flexDirection:'column',flexShrink:0}}>

          {/* Header */}
          <div style={{padding:'14px 16px',borderBottom:'1px solid rgba(26,24,22,0.08)'}}>
            <p style={{fontSize:13,fontWeight:700,marginBottom:1}}>{bm?meta.labelBm:meta.label}</p>
            <p style={{fontSize:11,color:'#9B948C'}}>{dets.length} detection{dets.length!==1?'s':''} · {bm?meta.dateBm:meta.date}</p>
          </div>

          <div style={{flex:1,overflowY:'auto'}}>
            {sel ? (
              /* Detail view */
              <div style={{padding:'14px 16px'}}>
                <button onClick={()=>setSelIdx(null)}
                  style={{fontSize:11,color:'#6B6560',background:'none',border:'none',cursor:'pointer',padding:0,marginBottom:12,display:'flex',alignItems:'center',gap:4,fontFamily:'inherit'}}>
                  ← All Detections
                </button>

                <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:10}}>
                  <div>
                    <p style={{fontSize:18,fontWeight:800,fontFamily:'monospace',color:SEV_C[sel.sev],marginBottom:3}}>{sel.id}</p>
                    <p style={{fontSize:13,fontWeight:600}}>{sel.type}</p>
                  </div>
                  <SeverityBadge sev={sel.sev}/>
                </div>

                <div style={{background:'#FAFAF8',border:'1px solid rgba(26,24,22,0.07)',borderRadius:8,padding:'10px 12px',marginBottom:12}}>
                  <p style={{fontSize:11,color:'#9B948C',marginBottom:3}}>LOCATION</p>
                  <p style={{fontSize:12.5,fontWeight:500}}>{sel.label}</p>
                  <p style={{fontSize:11,color:'#9B948C',marginTop:3}}>String: {sel.invId}</p>
                </div>

                <div style={{background:'#F0FDF4',border:'1px solid #BBF7D0',borderRadius:8,padding:'10px 12px',marginBottom:12}}>
                  <p style={{fontSize:10,fontWeight:600,color:'#059669',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:5}}>AI Recommended Action</p>
                  <p style={{fontSize:12,lineHeight:1.65,color:'#1A1816'}}>{sel.action}</p>
                </div>

                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginBottom:12}}>
                  {[{l:'LAT',v:sel.lat.toFixed(4)+'°'},{l:'LON',v:sel.lon.toFixed(4)+'°'},{l:'SCAN',v:`S${ALL.indexOf(scan)+1}`},{l:'DATE',v:meta.date}].map(({l,v})=>(
                    <div key={l} style={{background:'#FAFAF8',borderRadius:6,padding:'8px 10px'}}>
                      <p style={{fontSize:9.5,color:'#9B948C',marginBottom:2}}>{l}</p>
                      <p style={{fontSize:11.5,fontWeight:600,fontFamily:'monospace'}}>{v}</p>
                    </div>
                  ))}
                </div>

                <button onClick={()=>nav('/dashboard')}
                  style={{width:'100%',padding:'9px',borderRadius:8,border:'none',background:'#DC2626',color:'#FFF',fontSize:12.5,fontWeight:700,cursor:'pointer',fontFamily:'inherit',marginBottom:6}}>
                  Create Work Order
                </button>
                <button onClick={()=>nav('/map')}
                  style={{width:'100%',padding:'9px',borderRadius:8,border:'1px solid rgba(26,24,22,0.14)',background:'#FFF',color:'#1A1816',fontSize:12,fontWeight:500,cursor:'pointer',fontFamily:'inherit'}}>
                  View on Map ↗
                </button>
              </div>
            ) : (
              /* Detection list */
              <div style={{padding:'10px 12px'}}>
                {dets.length===0 ? (
                  <div style={{textAlign:'center',padding:'40px 20px',color:'#9B948C'}}>
                    <p style={{fontSize:28,marginBottom:8}}>✓</p>
                    <p style={{fontSize:13,fontWeight:600,color:'#059669',marginBottom:4}}>{bm?'Tiada Sisihan':'No Deviations'}</p>
                    <p style={{fontSize:11.5}}>{bm?'Imbasan bersih':'Clean scan — no anomalies detected'}</p>
                  </div>
                ) : dets.map((det,i)=>(
                  <div key={det.id} onClick={()=>setSelIdx(i)}
                    style={{padding:'12px',borderRadius:8,marginBottom:8,cursor:'pointer',border:'1px solid rgba(26,24,22,0.08)',background:'#FAFAF8',transition:'border-color 0.1s'}}>
                    <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:5}}>
                      <span style={{fontFamily:'monospace',fontSize:12,fontWeight:800,color:SEV_C[det.sev]}}>{det.id}</span>
                      <SeverityBadge sev={det.sev}/>
                    </div>
                    <p style={{fontSize:12.5,fontWeight:600,marginBottom:3}}>{det.type}</p>
                    <p style={{fontSize:11,color:'#9B948C',marginBottom:5}}>{det.label}</p>
                    <p style={{fontSize:11,color:'#1D4ED8',fontWeight:500}}>View detail →</p>
                  </div>
                ))}

                {/* Summary */}
                {dets.length>0&&(
                  <div style={{padding:'10px 12px',borderRadius:8,background:'#FEF2F2',border:'1px solid #FECACA',marginTop:4}}>
                    <p style={{fontSize:11,fontWeight:600,color:'#DC2626',marginBottom:3}}>Action Required</p>
                    <p style={{fontSize:11,color:'#6B6560'}}>
                      {dets.filter(d=>d.sev==='high').length} high · {dets.filter(d=>d.sev==='medium').length} medium · {dets.filter(d=>d.sev==='low').length} low
                    </p>
                    <button onClick={()=>nav('/dashboard')}
                      style={{width:'100%',marginTop:8,padding:'7px',borderRadius:6,border:'none',background:'#DC2626',color:'#FFF',fontSize:11.5,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
                      Run Pipeline Analysis ↗
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Upload Modal ─────────────────────────────────────────────── */}
      {upStep !== 'idle' && (
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.4)',zIndex:300,display:'flex',alignItems:'center',justifyContent:'center'}}
          onClick={closeModal}>
          <div style={{background:'#FFF',borderRadius:14,padding:'28px',width:480,boxShadow:'0 24px 64px rgba(0,0,0,0.22)',position:'relative'}}
            onClick={e=>e.stopPropagation()}>

            {/* Close */}
            {upStep!=='uploading'&&upStep!=='processing'&&(
              <button onClick={closeModal} style={{position:'absolute',top:14,right:14,background:'none',border:'none',cursor:'pointer',fontSize:18,color:'#9B948C',padding:0}}>✕</button>
            )}

            {/* ── idle/modal: file picker ── */}
            {(upStep==='modal'||upStep==='selected') && (
              <>
                <p style={{fontSize:16,fontWeight:700,marginBottom:4}}>{bm?'Muat Naik Imbasan Baharu':'Upload New Scan'}</p>
                <p style={{fontSize:12,color:'#9B948C',marginBottom:18}}>{bm?'Terima GeoTIFF, JPEG, PNG · Auto-proses dengan model AI':'Accepts GeoTIFF, JPEG, PNG · Auto-processed by AI model'}</p>

                {/* Drop zone */}
                <div
                  onDragEnter={()=>setDragging(true)}
                  onDragOver={e=>{e.preventDefault();setDragging(true)}}
                  onDragLeave={()=>setDragging(false)}
                  onDrop={handleFileDrop}
                  onClick={()=>fileRef.current?.click()}
                  style={{border:`2px dashed ${dragging?'#1A1816':'rgba(26,24,22,0.2)'}`,borderRadius:10,padding:'32px',textAlign:'center',cursor:'pointer',background:dragging?'rgba(26,24,22,0.03)':'#FAFAF8',transition:'all 0.15s',marginBottom:16}}>
                  <p style={{fontSize:28,marginBottom:8}}>🛸</p>
                  <p style={{fontSize:13,fontWeight:600,marginBottom:4}}>
                    {upFile ? upFile.name : (bm?'Seret & lepas atau klik untuk pilih':'Drag & drop or click to select')}
                  </p>
                  <p style={{fontSize:11.5,color:'#9B948C'}}>
                    {upFile ? `${(upFile.size/1024/1024).toFixed(1)} MB` : 'GeoTIFF · JPEG · PNG · max 2 GB'}
                  </p>
                  <input ref={fileRef} type='file' accept='.tif,.tiff,.jpg,.jpeg,.png' style={{display:'none'}}
                    onChange={e=>{const f=e.target.files?.[0];if(f){setUpFile(f);setUpStep('selected')}}}/>
                </div>

                {/* Metadata preview */}
                {upFile && (
                  <div style={{background:'#F0FDF4',border:'1px solid #BBF7D0',borderRadius:8,padding:'10px 14px',marginBottom:16}}>
                    <p style={{fontSize:11,fontWeight:600,color:'#059669',marginBottom:4}}>File ready</p>
                    <p style={{fontSize:12,color:'#1A1816'}}>{upFile.name} · {(upFile.size/1024/1024).toFixed(1)} MB</p>
                    <p style={{fontSize:11,color:'#9B948C',marginTop:2}}>Will be processed as Scan S6 · {new Date().toLocaleDateString('en-MY')}</p>
                  </div>
                )}

                <div style={{display:'flex',gap:8}}>
                  <button onClick={closeModal} style={{flex:1,padding:'9px',borderRadius:7,border:'1px solid rgba(26,24,22,0.14)',background:'#FFF',fontSize:12.5,cursor:'pointer',fontFamily:'inherit',color:'#6B6560'}}>
                    {bm?'Batal':'Cancel'}
                  </button>
                  <button onClick={()=>{if(upFile)startUpload(upFile)}}
                    disabled={!upFile}
                    style={{flex:2,padding:'9px',borderRadius:7,border:'none',background:upFile?'#1A1816':'rgba(26,24,22,0.2)',color:'#FFF',fontSize:12.5,fontWeight:700,cursor:upFile?'pointer':'not-allowed',fontFamily:'inherit'}}>
                    {bm?'Muat Naik & Proses':'Upload & Process'} →
                  </button>
                </div>
              </>
            )}

            {/* ── uploading ── */}
            {upStep==='uploading' && (
              <div style={{textAlign:'center',padding:'8px 0'}}>
                <p style={{fontSize:16,fontWeight:700,marginBottom:4}}>{bm?'Memuat naik…':'Uploading…'}</p>
                <p style={{fontSize:12,color:'#9B948C',marginBottom:24}}>{upFile?.name}</p>
                <div style={{height:6,borderRadius:3,background:'rgba(26,24,22,0.08)',overflow:'hidden',marginBottom:10}}>
                  <div style={{height:'100%',borderRadius:3,background:'#1D4ED8',width:`${upPct}%`,transition:'width 0.1s linear'}}/>
                </div>
                <p style={{fontSize:13,fontWeight:600,color:'#1D4ED8'}}>{upPct}%</p>
                <p style={{fontSize:11.5,color:'#9B948C',marginTop:4}}>{bm?'Jangan tutup tab ini':'Do not close this tab'}</p>
              </div>
            )}

            {/* ── processing ── */}
            {upStep==='processing' && (
              <div style={{textAlign:'center',padding:'8px 0'}}>
                <div style={{fontSize:36,marginBottom:12,animation:'spin 1.2s linear infinite',display:'inline-block'}}>⚙</div>
                <p style={{fontSize:16,fontWeight:700,marginBottom:4}}>{bm?'Memproses dengan AI…':'Processing with AI…'}</p>
                <p style={{fontSize:12,color:'#9B948C',marginBottom:20}}>{bm?'Model pengesanan sisihan sedang berjalan':'Deviation detection model running'}</p>
                <div style={{background:'#FAFAF8',borderRadius:8,padding:'12px 16px',textAlign:'left'}}>
                  <p style={{fontSize:12,fontFamily:'monospace',color:'#1D4ED8',fontWeight:600}}>▸ {upProc}</p>
                </div>
              </div>
            )}

            {/* ── done ── */}
            {upStep==='done' && (()=>{
              const devCount = upResult ? (upResult.total_deviations as number)??0 : 1
              const devList  = upResult ? (upResult.deviations as {type:string;severity:string;location:string}[])??[] : []
              const source   = upResult ? (upResult.source as string) : 'demo mode'
              return (
              <>
                <div style={{textAlign:'center',marginBottom:20}}>
                  <div style={{width:52,height:52,borderRadius:'50%',background:'#F0FDF4',border:'2px solid #059669',display:'flex',alignItems:'center',justifyContent:'center',margin:'0 auto 12px',fontSize:22}}>✓</div>
                  <p style={{fontSize:16,fontWeight:700,marginBottom:4}}>{bm?'Imbasan berjaya diproses!':'Scan processed successfully!'}</p>
                  <p style={{fontSize:12,color:'#9B948C'}}>S6 · {SCAN_META.week6.date} · {devCount} {bm?'sisihan dikesan':'deviation(s) detected'}</p>
                </div>

                <div style={{background:'#FAFAF8',border:'1px solid rgba(26,24,22,0.08)',borderRadius:8,padding:'12px 14px',marginBottom:12}}>
                  <div style={{display:'flex',justifyContent:'space-between',marginBottom:8}}>
                    <p style={{fontSize:11,fontWeight:600,color:'#9B948C',textTransform:'uppercase',letterSpacing:'0.05em'}}>Detection Results</p>
                    <p style={{fontSize:10,color:'#9B948C',fontFamily:'monospace'}}>{source}</p>
                  </div>
                  {devList.length>0 ? devList.map((d,i)=>(
                    <div key={i} style={{display:'flex',justifyContent:'space-between',fontSize:12,padding:'5px 0',borderTop:i>0?'1px solid rgba(26,24,22,0.05)':'none'}}>
                      <span style={{color:'#1A1816',fontWeight:500}}>{d.type?.replace(/_/g,' ')}</span>
                      <span style={{fontWeight:700,color:d.severity==='high'?'#DC2626':d.severity==='medium'?'#D97706':'#059669',textTransform:'uppercase',fontSize:10}}>{d.severity}</span>
                    </div>
                  )) : (
                    <p style={{fontSize:12,color:'#059669',fontWeight:600}}>✓ No deviations — all panels accounted for</p>
                  )}
                </div>
                <div style={{display:'flex',gap:8}}>
                  <button onClick={closeModal} style={{flex:1,padding:'9px',borderRadius:7,border:'1px solid rgba(26,24,22,0.14)',background:'#FFF',fontSize:12,cursor:'pointer',fontFamily:'inherit',color:'#6B6560'}}>
                    {bm?'Tutup':'Close'}
                  </button>
                  <button onClick={()=>{closeModal();setScan('week6')}}
                    style={{flex:2,padding:'9px',borderRadius:7,border:'none',background:'#1A1816',color:'#FFF',fontSize:12.5,fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>
                    {bm?'Lihat Imbasan S6':'View Scan S6'} →
                  </button>
                </div>
              </>
              )
            })()}
          </div>
        </div>
      )}

      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  )
}
