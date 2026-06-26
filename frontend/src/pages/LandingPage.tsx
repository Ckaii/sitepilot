import { useEffect, useState, CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import DroneScene from '../components/DroneScene'

type Align = 'left' | 'right' | 'center'

const SECTIONS = [
  {
    id: 'hero', align: 'left' as Align,
    eyebrow: 'Solar construction intelligence · MAIC Nexus T1',
    headline: ['From insight', 'to action.'],
    body: 'SitePilot monitors your solar farm build in real time — detecting every deviation, pricing the delay, and dispatching corrective notices before problems compound.',
  },
  {
    id: 'problem', align: 'left' as Align,
    eyebrow: 'The cost of late detection',
    stat: 'RM 2.5B',
    statLabel: "Solarvest's EPCC order book — delays compound daily at RM 8,500/day",
    headline: ['Problems surface', 'too late.'],
    body: 'Manual site checks happen weekly at best. By the time a pile offset is flagged, rework costs and milestone slip are already locked in. SitePilot closes that gap to hours.',
  },
  {
    id: 'detection', align: 'right' as Align,
    eyebrow: 'Agent 1 — Detection',
    headline: ['Every deviation,', 'every scan.'],
    body: 'Pile positions, panel counts, cable routing — each drone scan compared against the design plan and flagged with exact location, magnitude, and GPS timestamp.',
  },
  {
    id: 'action', align: 'right' as Align,
    eyebrow: 'Agents 2 · 3 · 4 — Prioritize · Draft · Guard',
    headline: ['Autonomous action,', 'with guardrails.'],
    body: 'Each deviation is priced in delay days and milestone exposure. A corrective notice is drafted, reviewed by the guardrail agent, and released — or blocked — in under a second.',
  },
  {
    id: 'cta', align: 'center' as Align, cta: true,
    eyebrow: 'MAIC Nexus T1 · AI for Clean Energy · Solarvest',
    headline: ["Built for Malaysia's", '12.62 GWp.'],
    body: "Sitemark proved the category in Europe. SitePilot brings it to Southeast Asia — with local language support, Malaysia-specific milestone structures, and an autonomous execution layer Sitemark doesn't claim to have.",
  },
] as const

const PIPELINE_STEPS = [
  {n:'M1',label:'Scan Ingest',     color:'#1D4ED8',desc:'Drone orthophoto → georeferenced tiles'},
  {n:'M2',label:'Detect',          color:'#7C3AED',desc:'CV model flags pile, panel, cable deviations'},
  {n:'M3',label:'Prioritize',      color:'#059669',desc:'Delay days · milestone exposure · severity score'},
  {n:'M4',label:'Draft',           color:'#D97706',desc:'Claude generates corrective notice per deviation'},
  {n:'M5',label:'Guardrail',       color:'#DC2626',desc:'Blocks out-of-range inputs before dispatch'},
]

const STATS = [
  {v:'43 MWp', l:'Site capacity modelled'},
  {v:'5',      l:'Drone scans processed'},
  {v:'6',      l:'Deviations detected'},
  {v:'RM 43K', l:'Delay exposure surfaced'},
  {v:'<1 s',   l:'Guardrail response time'},
]

export default function LandingPage() {
  const [scrollProg, setScrollProg] = useState(0)
  const [activeIdx, setActiveIdx]   = useState(0)
  const [navBg, setNavBg]           = useState(false)
  const [mousePos, setMousePos]     = useState({ x: 0, y: 0 })
  const { authed }                  = useAuth()
  const nav                         = useNavigate()

  useEffect(() => {
    const onScroll = () => {
      const docH = document.documentElement.scrollHeight - window.innerHeight
      const prog = Math.min(1, Math.max(0, window.scrollY / docH))
      setScrollProg(prog)
      setActiveIdx(Math.min(Math.round(prog * (SECTIONS.length - 1)), SECTIONS.length - 1))
      setNavBg(window.scrollY > 60)
    }
    const onMouseMove = (e: MouseEvent) => {
      setMousePos({
        x: (e.clientX / window.innerWidth)  * 2 - 1,
        y: -((e.clientY / window.innerHeight) * 2 - 1),
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('mousemove', onMouseMove, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('mousemove', onMouseMove)
    }
  }, [])

  const navStyle: CSSProperties = {
    position: 'fixed', top: 0, left: 0, right: 0, zIndex: 200,
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '18px 52px',
    background: navBg ? 'rgba(250,250,248,0.92)' : 'transparent',
    backdropFilter: navBg ? 'blur(20px) saturate(180%)' : 'none',
    WebkitBackdropFilter: navBg ? 'blur(20px) saturate(180%)' : 'none',
    borderBottom: navBg ? '1px solid rgba(26,24,22,0.08)' : 'none',
    transition: 'background 0.35s, border-color 0.35s',
  }

  return (
    <div style={{ background: '#FAFAF8', minHeight: '100vh' }}>

      {/* ── Nav ──────────────────────────────────────────────── */}
      <nav style={navStyle}>
        <div style={{
          fontWeight: 700, fontSize: 20, letterSpacing: '-0.025em', color: '#1A1816',
        }}>SitePilot</div>

        <ul style={{ display: 'flex', gap: 36, listStyle: 'none' }}>
          {[
            { label: 'How it works', scroll: 1.2 },
            { label: 'Agents',       scroll: 2.4 },
            { label: 'For Solarvest', scroll: 4.0 },
          ].map(({ label, scroll }) => (
            <li key={label}>
              <span
                onClick={() => window.scrollTo({ top: window.innerHeight * scroll, behavior: 'smooth' })}
                style={{ fontSize: 15, color: '#6B6560', cursor: 'pointer' }}
              >{label}</span>
            </li>
          ))}
        </ul>

        <button onClick={() => nav(authed ? '/dashboard' : '/login')} style={{
          fontSize: 15, fontWeight: 500, padding: '9px 22px',
          borderRadius: 980, background: '#1A1816', color: '#FAFAF8',
          border: 'none', cursor: 'pointer',
        }}>Open dashboard</button>
      </nav>

      {/* ── Sticky 3-D canvas (full width) ───────────────────── */}
      <div style={{
        position: 'sticky', top: 0, height: '100vh',
        width: '100%', zIndex: 1, pointerEvents: 'none',
      }}>
        <DroneScene scrollProgress={scrollProg} mouseX={mousePos.x} mouseY={mousePos.y} />
      </div>

      {/* ── Scroll track (overlays canvas) ───────────────────── */}
      <div style={{ marginTop: '-100vh', position: 'relative', zIndex: 2 }}>
        {SECTIONS.map((sec, i) => {
          const visible = activeIdx === i
          const align   = sec.align

          const inner: CSSProperties = {
            maxWidth: align === 'center' ? 580 : 460,
            textAlign: align,
            opacity: visible ? 1 : 0,
            transform: visible ? 'translateY(0)' : 'translateY(36px)',
            transition: 'opacity 0.7s cubic-bezier(0.25,0.46,0.45,0.94), transform 0.7s cubic-bezier(0.25,0.46,0.45,0.94)',
            pointerEvents: visible ? 'auto' : 'none',
          }

          return (
            <section key={sec.id} style={{
              height: i === SECTIONS.length - 1 ? '110vh' : '180vh',
              display: 'flex', alignItems: 'flex-start',
              padding: '0 8%',
              paddingTop: 'max(68px, 14vh)',
              pointerEvents: 'none',
            }}>
              <div style={{
                width: '100%', display: 'flex',
                justifyContent:
                  align === 'right'  ? 'flex-end' :
                  align === 'center' ? 'center'   : 'flex-start',
              }}>
                <div style={inner}>

                  {/* Eyebrow */}
                  <p style={{
                    fontSize: 12, fontWeight: 600, letterSpacing: '0.09em',
                    textTransform: 'uppercase', color: '#9B948C', marginBottom: 22,
                  }}>{sec.eyebrow}</p>

                  {/* Stat (problem section) */}
                  {'stat' in sec && (
                    <>
                      <p style={{
                        fontWeight: 700,
                        fontSize: 'clamp(58px, 7.5vw, 100px)',
                        letterSpacing: '-0.042em', lineHeight: 1,
                        color: '#1A1816', marginBottom: 8,
                      }}>{sec.stat}</p>
                      <p style={{
                        fontSize: 13, color: '#9B948C',
                        letterSpacing: '0.02em', marginBottom: 26,
                      }}>{sec.statLabel}</p>
                    </>
                  )}

                  {/* Headline */}
                  {i === 0 ? (
                    <h1 style={{
                      fontWeight: 700,
                      fontSize: 'clamp(64px, 8.5vw, 112px)',
                      letterSpacing: '-0.042em', lineHeight: 1.0,
                      color: '#1A1816', marginBottom: 28,
                    }}>
                      {sec.headline.map((line, j) => (
                        <span key={j}>{line}{j < sec.headline.length - 1 && <br />}</span>
                      ))}
                    </h1>
                  ) : (
                    <h2 style={{
                      fontWeight: 700,
                      fontSize: 'clamp(44px, 5.8vw, 82px)',
                      letterSpacing: '-0.038em', lineHeight: 1.03,
                      color: '#1A1816', marginBottom: 22,
                    }}>
                      {sec.headline.map((line, j) => (
                        <span key={j}>{line}{j < sec.headline.length - 1 && <br />}</span>
                      ))}
                    </h2>
                  )}

                  {/* Body */}
                  <p style={{
                    fontSize: 18, lineHeight: 1.72,
                    color: '#6B6560', maxWidth: 420,
                    marginLeft: align === 'right' ? 'auto' : undefined,
                  }}>{sec.body}</p>

                  {/* CTA buttons */}
                  {'cta' in sec && (
                    <div style={{
                      marginTop: 36, display: 'flex', gap: 12,
                      justifyContent: 'center',
                    }}>
                      <button onClick={() => nav(authed ? '/dashboard' : '/login')} style={{
                        padding: '14px 32px', borderRadius: 980,
                        background: '#1A1816', color: '#FAFAF8',
                        fontSize: 16, fontWeight: 600, border: 'none', cursor: 'pointer',
                      }}>See the live demo →</button>
                      <button style={{
                        padding: '13px 28px', borderRadius: 980,
                        background: 'transparent', color: '#1A1816',
                        fontSize: 16, fontWeight: 500, cursor: 'pointer',
                        border: '1px solid rgba(26,24,22,0.22)',
                      }}>How it works</button>
                    </div>
                  )}

                  {/* Hero ghost button */}
                  {i === 0 && (
                    <button
                      onClick={() => window.scrollTo({ top: window.innerHeight * 1.2, behavior: 'smooth' })}
                      style={{
                        marginTop: 32, padding: '13px 28px', borderRadius: 980,
                        background: 'transparent', color: '#1A1816',
                        fontSize: 16, fontWeight: 500, cursor: 'pointer',
                        border: '1px solid rgba(26,24,22,0.22)',
                      }}>Learn more ↓</button>
                  )}

                </div>
              </div>
            </section>
          )
        })}
      </div>

      {/* ── Stats strip ──────────────────────────────────────── */}
      <div style={{position:'relative',zIndex:3,background:'#1A1816',padding:'32px 8%'}}>
        <p style={{fontSize:11,fontWeight:600,letterSpacing:'0.10em',color:'rgba(255,255,255,0.4)',textTransform:'uppercase',marginBottom:24,textAlign:'center'}}>
          Demo — Senawang 43 MWp EPCC · Solarvest × LBS Bina
        </p>
        <div style={{display:'flex',justifyContent:'center',gap:0,flexWrap:'wrap'}}>
          {STATS.map((s,i)=>(
            <div key={s.v} style={{
              textAlign:'center',padding:'0 36px',
              borderLeft:i>0?'1px solid rgba(255,255,255,0.12)':'none',
            }}>
              <p style={{fontSize:32,fontWeight:700,letterSpacing:'-0.04em',color:'#FAFAF8',marginBottom:5}}>{s.v}</p>
              <p style={{fontSize:11.5,color:'rgba(255,255,255,0.45)',fontWeight:500}}>{s.l}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Pipeline section ─────────────────────────────────── */}
      <div style={{position:'relative',zIndex:3,background:'#FAFAF8',padding:'64px 8%',borderTop:'1px solid rgba(26,24,22,0.06)'}}>
        <p style={{fontSize:11,fontWeight:600,letterSpacing:'0.09em',textTransform:'uppercase',color:'#9B948C',textAlign:'center',marginBottom:16}}>
          How it works
        </p>
        <h2 style={{fontSize:'clamp(28px,4vw,44px)',fontWeight:700,letterSpacing:'-0.035em',textAlign:'center',marginBottom:10,color:'#1A1816'}}>
          Five agents. One decision chain.
        </h2>
        <p style={{fontSize:16,color:'#6B6560',textAlign:'center',maxWidth:520,margin:'0 auto 48px',lineHeight:1.65}}>
          From raw orthophoto to approved corrective notice — every step is auditable, every decision is explainable.
        </p>
        <div style={{display:'flex',alignItems:'stretch',gap:0,maxWidth:900,margin:'0 auto',position:'relative'}}>
          {PIPELINE_STEPS.map((s,i)=>(
            <div key={s.n} style={{flex:1,position:'relative'}}>
              {/* Connector arrow */}
              {i<PIPELINE_STEPS.length-1&&(
                <div style={{position:'absolute',right:0,top:'50%',transform:'translateY(-50%)',zIndex:2,
                  width:28,display:'flex',alignItems:'center',justifyContent:'center',color:'rgba(26,24,22,0.25)',fontSize:18}}>→</div>
              )}
              <div style={{margin:'0 6px',background:'#FFF',borderRadius:12,border:'1px solid rgba(26,24,22,0.07)',padding:'20px 16px',height:'100%',boxSizing:'border-box'}}>
                <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:10}}>
                  <span style={{fontSize:10,fontWeight:700,color:s.color,background:`${s.color}14`,padding:'2px 8px',borderRadius:4}}>{s.n}</span>
                </div>
                <p style={{fontSize:13.5,fontWeight:700,color:'#1A1816',marginBottom:6}}>{s.label}</p>
                <p style={{fontSize:11.5,color:'#9B948C',lineHeight:1.55}}>{s.desc}</p>
              </div>
            </div>
          ))}
        </div>
        <div style={{textAlign:'center',marginTop:40}}>
          <button onClick={()=>nav(authed?'/dashboard':'/login')} style={{
            padding:'13px 32px',borderRadius:980,background:'#1A1816',color:'#FAFAF8',
            fontSize:15,fontWeight:600,border:'none',cursor:'pointer',
          }}>See it live →</button>
        </div>
      </div>

      {/* ── Footer ───────────────────────────────────────────── */}
      <footer style={{
        position: 'relative', zIndex: 3,
        borderTop: '1px solid rgba(26,24,22,0.08)',
        padding: '28px 8%',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        background: '#FAFAF8', flexWrap: 'wrap', gap: 12,
      }}>
        <div>
          <p style={{fontSize:14,fontWeight:700,color:'#1A1816',marginBottom:3}}>SitePilot</p>
          <p style={{ fontSize: 12, color: '#9B948C' }}>MAIC Nexus 2026 · Track 1 — AI for Clean Energy · Targeting Solarvest</p>
        </div>
        <div style={{textAlign:'right'}}>
          <p style={{ fontSize: 12, color: '#9B948C', marginBottom:2 }}>Built with Claude claude-opus-4-8 · FastAPI · React · react-leaflet</p>
          <p style={{ fontSize: 12, color: '#9B948C' }}>All data synthetic · Dry-run only · No external transmission</p>
        </div>
      </footer>

      {/* ── Scroll hint ──────────────────────────────────────── */}
      <div style={{
        position: 'fixed', bottom: 32, left: '50%', transform: 'translateX(-50%)',
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8,
        opacity: scrollProg > 0.04 ? 0 : 1, transition: 'opacity 0.4s',
        zIndex: 50, pointerEvents: 'none',
      }}>
        <span style={{
          fontSize: 11, letterSpacing: '0.10em', textTransform: 'uppercase', color: '#9B948C',
        }}>Scroll</span>
        <div style={{
          width: 16, height: 16,
          borderRight: '1.5px solid #9B948C', borderBottom: '1.5px solid #9B948C',
          transform: 'rotate(45deg)',
          animation: 'bounce 1.8s ease-in-out infinite',
        }} />
      </div>

      <style>{`
        @keyframes bounce {
          0%, 100% { transform: rotate(45deg) translateY(0); }
          50%       { transform: rotate(45deg) translateY(5px); }
        }
      `}</style>
    </div>
  )
}
