import { ReactNode, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

type Tab = 'dashboard' | 'map' | 'scans' | 'operations' | 'tickets' | 'schedules'
type Lang = 'en' | 'bm'

interface SiteNavProps {
  active: Tab
  lang: Lang
  onLangChange?: (l: Lang) => void
  apiOk?: boolean | null
  subnav?: ReactNode  // right side of sub-nav bar (controls specific to the page)
}

const TABS: { id: Tab; en: string; bm: string; path: string }[] = [
  { id: 'dashboard', en: 'Dashboards', bm: 'Papan Pemuka', path: '/dashboard' },
  { id: 'map',       en: 'Map',        bm: 'Peta',         path: '/map'       },
  { id: 'scans',     en: 'Scans',      bm: 'Imbasan',      path: '/scans'     },
  { id: 'operations',en: 'Operations', bm: 'Operasi',      path: '/operations'},
  { id: 'tickets',   en: 'Tickets',    bm: 'Tiket',        path: '/tickets'   },
  { id: 'schedules', en: 'Schedules',  bm: 'Jadual',       path: '/schedules' },
]

export default function SiteNav({ active, lang, onLangChange, apiOk, subnav }: SiteNavProps) {
  const nav = useNavigate()
  const { logout } = useAuth()
  const bm = lang === 'bm'

  useEffect(() => {
    const tab = TABS.find(t => t.id === active)
    document.title = `SitePilot — ${tab ? tab.en : 'Dashboard'}`
  }, [active])

  return (
    <>
      {/* ── Top bar ───────────────────────────────────────────────── */}
      <nav style={{
        display:'flex', alignItems:'center', justifyContent:'space-between',
        padding:'0 24px', height:50, background:'#FFFFFF',
        borderBottom:'1px solid rgba(26,24,22,0.08)', flexShrink:0, zIndex:100,
      }}>
        <div style={{display:'flex',alignItems:'center',gap:12}}>
          <span
            onClick={()=>nav('/dashboard')}
            style={{fontWeight:700,fontSize:14,letterSpacing:'-0.02em',cursor:'pointer'}}>
            SitePilot
          </span>
          <span style={{color:'rgba(26,24,22,0.15)'}}>/</span>
          <span style={{fontSize:13,color:'#1A1816',fontWeight:500}}>SEN-EPCC-2026-01</span>
          <span style={{fontSize:12,color:'#9B948C'}}>Senawang 43 MWp · Negeri Sembilan</span>
        </div>
        <div style={{display:'flex',alignItems:'center',gap:10}}>
          {apiOk !== undefined && (
            <span style={{fontSize:11.5,color:apiOk?'#059669':apiOk===false?'#DC2626':'#9B948C'}}>
              ● {apiOk?(bm?'API disambung':'API connected'):apiOk===false?'API offline':'…'}
            </span>
          )}
          {onLangChange && (
            <div style={{display:'flex',background:'rgba(26,24,22,0.06)',borderRadius:5,overflow:'hidden',border:'1px solid rgba(26,24,22,0.10)'}}>
              {(['en','bm'] as Lang[]).map(l=>(
                <button key={l} onClick={()=>onLangChange(l)}
                  style={{padding:'3px 10px',border:'none',cursor:'pointer',fontSize:11.5,fontWeight:600,fontFamily:'inherit',background:lang===l?'#1A1816':'transparent',color:lang===l?'#FAFAF8':'#6B6560'}}>
                  {l.toUpperCase()}
                </button>
              ))}
            </div>
          )}
          <button onClick={()=>{logout();nav('/')}}
            style={{padding:'4px 12px',borderRadius:5,border:'1px solid rgba(26,24,22,0.14)',background:'transparent',cursor:'pointer',fontSize:12,color:'#6B6560',fontFamily:'inherit'}}>
            {bm?'Log keluar':'Sign out'}
          </button>
        </div>
      </nav>

      {/* ── Sub-nav tabs ──────────────────────────────────────────── */}
      <div style={{
        background:'#FFFFFF', borderBottom:'1px solid rgba(26,24,22,0.08)',
        padding:'0 24px', display:'flex', alignItems:'center', justifyContent:'space-between',
        flexShrink:0,
      }}>
        <div style={{display:'flex',gap:0}}>
          {TABS.map(tab=>{
            const isActive = tab.id === active
            return (
              <div key={tab.id}
                onClick={()=>nav(tab.path)}
                style={{
                  padding:'12px 16px', fontSize:12.5,
                  fontWeight: isActive ? 600 : 500,
                  color: isActive ? '#1A1816' : '#4B4540',
                  borderBottom: isActive ? '2px solid #1A1816' : '2px solid transparent',
                  cursor: 'pointer', whiteSpace:'nowrap', transition:'color 0.12s', userSelect:'none',
                }}
                onMouseEnter={e=>{if(!isActive)(e.currentTarget as HTMLDivElement).style.color='#1A1816'}}
                onMouseLeave={e=>{if(!isActive)(e.currentTarget as HTMLDivElement).style.color='#4B4540'}}>
                {bm ? tab.bm : tab.en}
              </div>
            )
          })}
        </div>
        {subnav && <div style={{display:'flex',alignItems:'center',gap:8}}>{subnav}</div>}
      </div>
    </>
  )
}
