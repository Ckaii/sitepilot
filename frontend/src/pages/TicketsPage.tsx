import { useState, useMemo, useEffect } from 'react'
import SiteNav from '../components/SiteNav'
import { api } from '../lib/api'

type ScanId   = 'week1'|'week2'|'week3'|'week4'|'week5'
type Severity = 'high'|'medium'|'low'
type Status   = 'open'|'in_progress'|'resolved'
type Lang     = 'en'|'bm'

interface Ticket {
  id: string; devId: string; scan: ScanId; type: string; location: string
  severity: Severity; status: Status; exposure_myr: number; milestone: string
  createdAt: string; updatedAt: string; note?: string
}

// ── Seed tickets from localStorage (same key as Dashboard work orders) ────────
function loadTickets(): Ticket[] {
  try {
    const raw = localStorage.getItem('sp_wo')
    if (raw) {
      const parsed: Ticket[] = JSON.parse(raw)
      if (parsed.length > 0) return parsed
    }
  } catch {}
  return DEMO_TICKETS
}
function saveTickets(ts: Ticket[]) {
  localStorage.setItem('sp_wo', JSON.stringify(ts))
}

const DEMO_TICKETS: Ticket[] = [
  {id:'WO-0001',devId:'DEV-W2-001',scan:'week2',type:'pile_offset',location:'A1-P3',severity:'high',status:'open',exposure_myr:12500,milestone:'MS-1',createdAt:'2026-05-27T08:15:00Z',updatedAt:'2026-05-27T08:15:00Z',note:'Exceeds 2.0m lateral tolerance. Re-survey required before structural steel.'},
  {id:'WO-0002',devId:'DEV-W2-002',scan:'week2',type:'panel_count_shortfall',location:'B2 Array',severity:'high',status:'in_progress',exposure_myr:18750,milestone:'MS-2',createdAt:'2026-05-27T08:16:00Z',updatedAt:'2026-05-29T10:00:00Z',note:'20/24 panels only. Logistics ETA: 2 Jun 2026.'},
  {id:'WO-0003',devId:'DEV-W2-003',scan:'week2',type:'missing_cable',location:'B1-INV4',severity:'medium',status:'resolved',exposure_myr:4200,milestone:'MS-2',createdAt:'2026-05-27T08:17:00Z',updatedAt:'2026-06-01T14:30:00Z',note:'C-04 cable installed on 1 Jun. Verified by site engineer.'},
  {id:'WO-0004',devId:'DEV-W1-001',scan:'week1',type:'pile_offset',location:'A1-P3',severity:'medium',status:'resolved',exposure_myr:6800,milestone:'MS-1',createdAt:'2026-05-20T09:00:00Z',updatedAt:'2026-05-24T11:00:00Z',note:'Initial offset 1.8m. Partially corrected — residual monitored in S3.'},
  {id:'WO-0005',devId:'DEV-W3-001',scan:'week3',type:'pile_offset',location:'A1-P3',severity:'low',status:'resolved',exposure_myr:1500,milestone:'MS-1',createdAt:'2026-06-03T07:45:00Z',updatedAt:'2026-06-05T09:00:00Z',note:'Residual 0.22m — within tolerance. Closed, flagged in as-built record.'},
]

// ── Style helpers ─────────────────────────────────────────────────────────────
const SEV_COLOR: Record<Severity,string> = {high:'#DC2626',medium:'#D97706',low:'#059669'}
const SEV_BG:    Record<Severity,string> = {high:'#FEF2F2',medium:'#FFFBEB',low:'#F0FDF4'}
const ST_COLOR:  Record<Status,string>   = {open:'#DC2626',in_progress:'#EA580C',resolved:'#059669'}
const ST_BG:     Record<Status,string>   = {open:'#FEF2F2',in_progress:'#FFF7ED',resolved:'#F0FDF4'}
const ST_BORDER: Record<Status,string>   = {open:'#FECACA',in_progress:'#FED7AA',resolved:'#BBF7D0'}
const ST_EN:     Record<Status,string>   = {open:'Open',in_progress:'In Progress',resolved:'Resolved'}
const ST_BM:     Record<Status,string>   = {open:'Buka',in_progress:'Dijalankan',resolved:'Selesai'}
const TYPE_EN:   Record<string,string>   = {pile_offset:'Pile Offset',panel_count_shortfall:'Panel Shortfall',missing_cable:'Missing Cable'}
const TYPE_BM:   Record<string,string>   = {pile_offset:'Offset Cerucuk',panel_count_shortfall:'Kekurangan Panel',missing_cable:'Kabel Hilang'}
const SCAN_LABEL: Record<ScanId,string>  = {week1:'S1 · May 20',week2:'S2 · May 27',week3:'S3 · Jun 3',week4:'S4 · Jun 10',week5:'S5 · Jun 17'}

// ── Page ─────────────────────────────────────────────────────────────────────
export default function TicketsPage() {
  const [lang]         = useState<Lang>('en')
  const bm             = lang === 'bm'
  const [tickets, setTickets] = useState<Ticket[]>(loadTickets)
  const [serverOk, setServerOk] = useState(false)

  // Server is the source of truth when reachable; seed it from local/demo data once.
  useEffect(() => {
    api.workOrders.list()
      .then(async items => {
        if (items.length > 0) {
          setTickets(items as Ticket[]); saveTickets(items as Ticket[])
        } else {
          const local = loadTickets()
          try {
            const synced = await api.workOrders.bulk(local.map(({ id, createdAt, updatedAt, ...rest }) => rest))
            if (synced.length > 0) { setTickets(synced as Ticket[]); saveTickets(synced as Ticket[]) }
          } catch { /* not authed / offline — keep local */ }
        }
        setServerOk(true)
      })
      .catch(() => setServerOk(false))
  }, [])
  const [filterSev,  setFilterSev]  = useState<Severity|'all'>('all')
  const [filterSt,   setFilterSt]   = useState<Status|'all'>('all')
  const [filterScan, setFilterScan] = useState<ScanId|'all'>('all')
  const [search,     setSearch]     = useState('')
  const [expandId,   setExpandId]   = useState<string|null>(null)
  const [showNew,    setShowNew]    = useState(false)
  const [newNote,    setNewNote]    = useState('')
  const [sortBy,     setSortBy]     = useState<'date'|'severity'|'exposure'>('date')

  const filtered = useMemo(()=>{
    let ts = [...tickets]
    if (filterSev  !== 'all') ts = ts.filter(t=>t.severity===filterSev)
    if (filterSt   !== 'all') ts = ts.filter(t=>t.status===filterSt)
    if (filterScan !== 'all') ts = ts.filter(t=>t.scan===filterScan)
    if (search.trim()) {
      const q = search.toLowerCase()
      ts = ts.filter(t=>t.id.toLowerCase().includes(q)||t.location.toLowerCase().includes(q)||TYPE_EN[t.type]?.toLowerCase().includes(q))
    }
    ts.sort((a,b)=>{
      if (sortBy==='severity') {
        const so={high:0,medium:1,low:2}
        return so[a.severity]-so[b.severity]
      }
      if (sortBy==='exposure') return b.exposure_myr-a.exposure_myr
      return new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime()
    })
    return ts
  },[tickets,filterSev,filterSt,filterScan,search,sortBy])

  const kpi = useMemo(()=>({
    total:    tickets.length,
    open:     tickets.filter(t=>t.status==='open').length,
    inProg:   tickets.filter(t=>t.status==='in_progress').length,
    resolved: tickets.filter(t=>t.status==='resolved').length,
    exposure: tickets.filter(t=>t.status!=='resolved').reduce((s,t)=>s+t.exposure_myr,0),
  }),[tickets])

  function updateStatus(id:string, st:Status) {
    const next = tickets.map(t=>t.id===id?{...t,status:st,updatedAt:new Date().toISOString()}:t)
    setTickets(next); saveTickets(next)
    api.workOrders.patch(id, { status: st }).catch(()=>{})   // offline → local mirror only
  }
  function updateNote(id:string, note:string) {
    const next = tickets.map(t=>t.id===id?{...t,note,updatedAt:new Date().toISOString()}:t)
    setTickets(next); saveTickets(next)
    api.workOrders.patch(id, { note }).catch(()=>{})
  }

  const selSev: (Severity|'all')[] = ['all','high','medium','low']
  const selSt:  (Status|'all')[]   = ['all','open','in_progress','resolved']
  const selScan:(ScanId|'all')[]   = ['all','week1','week2','week3','week4','week5']

  return (
    <div className="page-enter" style={{minHeight:'100vh',display:'flex',flexDirection:'column',fontFamily:"'Inter',-apple-system,sans-serif",color:'#1A1816',background:'#F0EFED'}}>
      <SiteNav active='tickets' lang={lang}/>

      <div style={{padding:'16px 24px',maxWidth:1380,margin:'0 auto',width:'100%'}}>

        {/* ── KPI cards ────────────────────────────────────────────── */}
        <div style={{display:'grid',gridTemplateColumns:'repeat(5,1fr)',gap:10,marginBottom:16}}>
          {[
            {l:bm?'Jumlah':'Total',        v:kpi.total,    c:'#1A1816', sub:'tickets'},
            {l:bm?'Terbuka':'Open',         v:kpi.open,     c:'#DC2626', sub:'requires action'},
            {l:bm?'Dijalankan':'In Progress',v:kpi.inProg,  c:'#EA580C', sub:'being addressed'},
            {l:bm?'Selesai':'Resolved',      v:kpi.resolved, c:'#059669', sub:'closed'},
            {l:bm?'Pendedahan':'Exposure',   v:`RM ${kpi.exposure.toLocaleString()}`, c:'#1A1816', sub:'open + in-progress'},
          ].map(k=>(
            <div key={k.l} style={{background:'#FFF',borderRadius:10,border:'1px solid rgba(26,24,22,0.08)',padding:'14px 16px'}}>
              <p style={{fontSize:11,color:'#9B948C',marginBottom:6,fontWeight:500}}>{k.l}</p>
              <p style={{fontSize:28,fontWeight:700,color:k.c,letterSpacing:'-0.04em',lineHeight:1,marginBottom:4}}>{k.v}</p>
              <p style={{fontSize:10.5,color:'#9B948C'}}>{k.sub}</p>
            </div>
          ))}
        </div>

        {/* ── Filters ──────────────────────────────────────────────── */}
        <div style={{background:'#FFF',borderRadius:10,border:'1px solid rgba(26,24,22,0.08)',padding:'12px 16px',marginBottom:12,display:'flex',gap:10,alignItems:'center',flexWrap:'wrap'}}>
          {/* Severity */}
          <div style={{display:'flex',gap:4}}>
            {selSev.map(s=>(
              <button key={s} onClick={()=>setFilterSev(s)}
                style={{padding:'4px 10px',borderRadius:5,border:`1px solid ${filterSev===s?(s==='all'?'#1A1816':SEV_COLOR[s as Severity]):'rgba(26,24,22,0.12)'}`,background:filterSev===s?(s==='all'?'#1A1816':SEV_BG[s as Severity]):'transparent',color:filterSev===s?(s==='all'?'#FFF':SEV_COLOR[s as Severity]):'#6B6560',fontSize:11.5,fontWeight:600,cursor:'pointer',fontFamily:'inherit',textTransform:'capitalize'}}>
                {s==='all'?(bm?'Semua':'All Sev'):s}
              </button>
            ))}
          </div>

          <div style={{width:1,height:20,background:'rgba(26,24,22,0.10)'}}/>

          {/* Status */}
          <div style={{display:'flex',gap:4}}>
            {selSt.map(s=>(
              <button key={s} onClick={()=>setFilterSt(s)}
                style={{padding:'4px 10px',borderRadius:5,border:`1px solid ${filterSt===s?ST_COLOR[s as Status]||'#1A1816':'rgba(26,24,22,0.12)'}`,background:filterSt===s?(s==='all'?'#1A1816':ST_BG[s as Status]):'transparent',color:filterSt===s?(s==='all'?'#FFF':ST_COLOR[s as Status]):'#6B6560',fontSize:11.5,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
                {s==='all'?(bm?'Semua':'All Status'):(bm?ST_BM[s as Status]:ST_EN[s as Status])}
              </button>
            ))}
          </div>

          <div style={{width:1,height:20,background:'rgba(26,24,22,0.10)'}}/>

          {/* Scan filter */}
          <select value={filterScan} onChange={e=>setFilterScan(e.target.value as ScanId|'all')}
            style={{padding:'5px 10px',borderRadius:5,border:'1px solid rgba(26,24,22,0.12)',background:'#FFF',fontSize:11.5,fontFamily:'inherit',color:'#1A1816',cursor:'pointer'}}>
            <option value='all'>{bm?'Semua Imbasan':'All Scans'}</option>
            {(['week1','week2','week3','week4','week5'] as ScanId[]).map(s=>(
              <option key={s} value={s}>{SCAN_LABEL[s]}</option>
            ))}
          </select>

          {/* Sort */}
          <select value={sortBy} onChange={e=>setSortBy(e.target.value as typeof sortBy)}
            style={{padding:'5px 10px',borderRadius:5,border:'1px solid rgba(26,24,22,0.12)',background:'#FFF',fontSize:11.5,fontFamily:'inherit',color:'#1A1816',cursor:'pointer'}}>
            <option value='date'>{bm?'Terbaru':'Newest first'}</option>
            <option value='severity'>{bm?'Keterukan':'By severity'}</option>
            <option value='exposure'>{bm?'Pendedahan':'By exposure'}</option>
          </select>

          {/* Search */}
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder={bm?'Cari ID, lokasi…':'Search ID, location…'}
            style={{padding:'5px 12px',borderRadius:5,border:'1px solid rgba(26,24,22,0.12)',background:'#FFF',fontSize:11.5,fontFamily:'inherit',outline:'none',minWidth:200}}/>

          <div style={{flex:1}}/>
          <span style={{fontSize:10.5,fontWeight:600,padding:'3px 9px',borderRadius:10,
            background:serverOk?'#F0FDF4':'rgba(26,24,22,0.05)',
            color:serverOk?'#059669':'#9B948C',
            border:`1px solid ${serverOk?'#BBF7D0':'rgba(26,24,22,0.10)'}`}}>
            {serverOk?'● Server synced':'○ Local mode'}
          </span>
          <span style={{fontSize:11.5,color:'#9B948C'}}>{filtered.length} {bm?'tiket':'tickets'}</span>

          <button onClick={()=>setShowNew(true)}
            style={{padding:'6px 14px',borderRadius:6,border:'none',background:'#1A1816',color:'#FFF',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
            + {bm?'Tiket Baru':'New Ticket'}
          </button>
        </div>

        {/* ── Table ────────────────────────────────────────────────── */}
        <div style={{background:'#FFF',borderRadius:10,border:'1px solid rgba(26,24,22,0.08)',overflow:'hidden'}}>
          {/* Header */}
          <div style={{display:'grid',gridTemplateColumns:'100px 90px 130px 140px 80px 100px 120px 130px',gap:12,padding:'10px 16px',background:'#FAFAF8',borderBottom:'1px solid rgba(26,24,22,0.07)'}}>
            {[bm?'Tiket':'Ticket',bm?'Keterukan':'Severity',bm?'Jenis':'Type',bm?'Lokasi':'Location',bm?'Imbasan':'Scan',bm?'Pendedahan':'Exposure',bm?'Pencapaian':'Milestone',bm?'Status':'Status'].map(h=>(
              <span key={h} style={{fontSize:10.5,fontWeight:600,color:'#9B948C',textTransform:'uppercase',letterSpacing:'0.05em'}}>{h}</span>
            ))}
          </div>

          {filtered.length===0&&(
            <div style={{textAlign:'center',padding:'48px',color:'#9B948C'}}>
              <p style={{fontSize:24,marginBottom:8}}>✓</p>
              <p style={{fontSize:13,fontWeight:500}}>{bm?'Tiada tiket dijumpai':'No tickets found'}</p>
              <p style={{fontSize:12,marginTop:4}}>{bm?'Cuba ubah penapis':'Try changing your filters'}</p>
            </div>
          )}

          {filtered.map((t,i)=>{
            const open = expandId===t.id
            return (
              <div key={t.id} style={{borderBottom:i<filtered.length-1?'1px solid rgba(26,24,22,0.05)':'none'}}>
                {/* Row */}
                <div onClick={()=>setExpandId(open?null:t.id)}
                  style={{display:'grid',gridTemplateColumns:'100px 90px 130px 140px 80px 100px 120px 130px',gap:12,padding:'13px 16px',alignItems:'center',cursor:'pointer',background:open?'#FAFAF8':'transparent',transition:'background 0.1s'}}>
                  <span style={{fontFamily:'monospace',fontSize:11.5,fontWeight:700,color:'#1A1816'}}>{t.id}</span>
                  <span style={{display:'inline-flex',alignItems:'center',gap:5}}>
                    <span style={{width:7,height:7,borderRadius:'50%',background:SEV_COLOR[t.severity],flexShrink:0}}/>
                    <span style={{fontSize:11.5,fontWeight:600,color:SEV_COLOR[t.severity],textTransform:'capitalize'}}>{t.severity}</span>
                  </span>
                  <span style={{fontSize:12.5,fontWeight:500}}>{bm?(TYPE_BM[t.type]??t.type):(TYPE_EN[t.type]??t.type)}</span>
                  <span style={{fontSize:12,color:'#6B6560'}}>{t.location}</span>
                  <span style={{fontSize:11.5,color:'#9B948C',fontFamily:'monospace'}}>{SCAN_LABEL[t.scan]?.split(' ')[0]}</span>
                  <span style={{fontSize:12,fontWeight:600}}>RM {t.exposure_myr.toLocaleString()}</span>
                  <span style={{fontSize:11.5,color:'#9B948C'}}>{t.milestone}</span>
                  <div onClick={e=>e.stopPropagation()}>
                    <select value={t.status}
                      onChange={e=>updateStatus(t.id,e.target.value as Status)}
                      style={{width:'100%',padding:'4px 8px',borderRadius:5,border:`1px solid ${ST_BORDER[t.status]}`,background:ST_BG[t.status],color:ST_COLOR[t.status],fontSize:11.5,fontFamily:'inherit',cursor:'pointer',fontWeight:600}}>
                      {(['open','in_progress','resolved'] as Status[]).map(s=>(
                        <option key={s} value={s}>{bm?ST_BM[s]:ST_EN[s]}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Expanded detail */}
                {open&&(
                  <div style={{padding:'14px 16px 16px',background:'#FAFAF8',borderTop:'1px solid rgba(26,24,22,0.05)',display:'grid',gridTemplateColumns:'1fr 1fr',gap:20}}>
                    <div>
                      <p style={{fontSize:10.5,fontWeight:600,color:'#9B948C',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:8}}>
                        {bm?'Maklumat':'Details'}
                      </p>
                      <div style={{display:'flex',flexDirection:'column',gap:5}}>
                        {[
                          {l:bm?'Dibuat':'Created',v:new Date(t.createdAt).toLocaleString('en-MY')},
                          {l:bm?'Dikemas kini':'Updated',v:new Date(t.updatedAt).toLocaleString('en-MY')},
                          {l:bm?'Keutamaan':'Priority',v:t.severity==='high'?'Urgent':t.severity==='medium'?'High':'Medium'},
                          {l:bm?'Imbasan':'Scan',v:SCAN_LABEL[t.scan]},
                        ].map(({l,v})=>(
                          <div key={l} style={{display:'flex',gap:12,fontSize:12}}>
                            <span style={{color:'#9B948C',minWidth:90}}>{l}</span>
                            <span style={{fontWeight:500,color:'#1A1816'}}>{v}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p style={{fontSize:10.5,fontWeight:600,color:'#9B948C',textTransform:'uppercase',letterSpacing:'0.05em',marginBottom:8}}>
                        {bm?'Nota':'Notes'}
                      </p>
                      <textarea
                        value={t.note??''}
                        onChange={e=>updateNote(t.id,e.target.value)}
                        placeholder={bm?'Tambah nota…':'Add notes…'}
                        style={{width:'100%',minHeight:72,padding:'8px 10px',borderRadius:6,border:'1px solid rgba(26,24,22,0.12)',fontSize:12,fontFamily:'inherit',resize:'vertical',outline:'none',background:'#FFF',boxSizing:'border-box'}}
                      />
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* ── New ticket modal ─────────────────────────────────────── */}
        {showNew&&(
          <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,0.35)',zIndex:200,display:'flex',alignItems:'center',justifyContent:'center'}}
            onClick={()=>setShowNew(false)}>
            <div style={{background:'#FFF',borderRadius:12,padding:'24px',width:480,boxShadow:'0 20px 60px rgba(0,0,0,0.2)'}}
              onClick={e=>e.stopPropagation()}>
              <p style={{fontSize:15,fontWeight:700,marginBottom:16}}>{bm?'Tiket Baru':'New Ticket'}</p>
              {[
                {l:bm?'Jenis':'Type',el:<select style={{width:'100%',padding:'7px 10px',borderRadius:6,border:'1px solid rgba(26,24,22,0.15)',fontSize:12,fontFamily:'inherit'}}><option value='pile_offset'>Pile Offset</option><option value='panel_count_shortfall'>Panel Shortfall</option><option value='missing_cable'>Missing Cable</option><option value='other'>Other</option></select>},
                {l:bm?'Lokasi':'Location',el:<input placeholder="e.g. A1-P3" style={{width:'100%',padding:'7px 10px',borderRadius:6,border:'1px solid rgba(26,24,22,0.15)',fontSize:12,fontFamily:'inherit',boxSizing:'border-box' as const}}/>},
                {l:bm?'Nota':'Note',el:<textarea placeholder={bm?"Penerangan…":"Description…"} value={newNote} onChange={e=>setNewNote(e.target.value)} style={{width:'100%',minHeight:80,padding:'7px 10px',borderRadius:6,border:'1px solid rgba(26,24,22,0.15)',fontSize:12,fontFamily:'inherit',resize:'vertical',boxSizing:'border-box' as const}}/>},
              ].map(({l,el})=>(
                <div key={l} style={{marginBottom:12}}>
                  <p style={{fontSize:11.5,fontWeight:600,color:'#6B6560',marginBottom:5}}>{l}</p>
                  {el}
                </div>
              ))}
              <div style={{display:'flex',gap:8,justifyContent:'flex-end',marginTop:16}}>
                <button onClick={()=>setShowNew(false)} style={{padding:'7px 16px',borderRadius:6,border:'1px solid rgba(26,24,22,0.14)',background:'#FFF',fontSize:12,cursor:'pointer',fontFamily:'inherit',color:'#6B6560'}}>
                  {bm?'Batal':'Cancel'}
                </button>
                <button onClick={async()=>{
                  const draft={
                    devId:`DEV-MANUAL-${Date.now()}`,scan:'week5' as ScanId,
                    type:'pile_offset',location:'Manual',severity:'medium' as Severity,
                    priority:'medium',
                    status:'open' as Status,exposure_myr:0,milestone:'MS-1',
                    note:newNote,
                  }
                  let created:Ticket
                  try{
                    created=await api.workOrders.create(draft as never) as Ticket
                  }catch{
                    created={...draft,id:`WO-${String(tickets.length+1).padStart(4,'0')}`,
                      createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()} as Ticket
                  }
                  const next=[...tickets,created]
                  setTickets(next);saveTickets(next);setShowNew(false);setNewNote('')
                }} style={{padding:'7px 16px',borderRadius:6,border:'none',background:'#1A1816',color:'#FFF',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
                  {bm?'Simpan':'Create Ticket'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
