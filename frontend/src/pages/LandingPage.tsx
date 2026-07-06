import { useEffect, useState, CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import DroneScene from '../components/DroneScene'

type Align = 'left' | 'right' | 'center'

const SECTIONS = [
  {
    id: 'hero', align: 'left' as Align,
    eyebrow: 'Solar construction intelligence',
    headline: ['From insight', 'to action.'],
    body: 'SitePilot monitors your solar farm build in real time — detecting every deviation, pricing the delay, and dispatching corrective notices before problems compound.',
  },
  {
    id: 'problem', align: 'left' as Align,
    eyebrow: 'The cost of late detection',
    stat: 'RM 8,500',
    statLabel: 'per day of milestone delay — locked in before anyone on site notices',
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
    eyebrow: 'Built for Southeast Asia',
    headline: ["Built for Malaysia's", '12.62 GWp.'],
    body: 'Bilingual EN/BM interface, RM-denominated exposure tracking, Malaysian milestone payment structures — and an autonomous execution layer that turns every scan into accountable action.',
  },
] as const

const PIPELINE_STEPS = [
  {n:'M1',label:'Scan Ingest',color:'#1D4ED8',desc:'Drone orthophoto → georeferenced tiles'},
  {n:'M2',label:'Detect',     color:'#7C3AED',desc:'CV model flags pile, panel, cable deviations'},
  {n:'M3',label:'Prioritize', color:'#059669',desc:'Delay days · milestone exposure · severity score'},
  {n:'M4',label:'Draft',      color:'#D97706',desc:'Claude generates corrective notice per deviation'},
  {n:'M5',label:'Guardrail',  color:'#DC2626',desc:'Blocks out-of-range inputs before dispatch'},
]

const STATS = [
  {v:'43 MWp', l:'Site capacity modelled'},
  {v:'5',      l:'Drone scans processed'},
  {v:'6',      l:'Deviations detected'},
  {v:'RM 43K', l:'Delay exposure surfaced'},
  {v:'<1 s',   l:'Guardrail response time'},
]

// Scroll offsets (in viewport-heights) for nav links and section dots.
// Sections 0–3 are 180vh tall, the last is 110vh.
const sectionScrollVh = (i: number) => i * 1.8 + 0.05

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

  const scrollToVh = (vh: number) =>
    window.scrollTo({ top: window.innerHeight * vh, behavior: 'smooth' })

  const navStyle: CSSProperties = {
    background: navBg ? 'rgba(250,250,248,0.92)' : 'transparent',
    backdropFilter: navBg ? 'blur(20px) saturate(180%)' : 'none',
    WebkitBackdropFilter: navBg ? 'blur(20px) saturate(180%)' : 'none',
    borderBottom: navBg ? '1px solid rgba(26,24,22,0.08)' : '1px solid transparent',
  }

  return (
    <div style={{ background: '#FAFAF8', minHeight: '100vh' }}>

      {/* ── Nav ──────────────────────────────────────────────── */}
      <nav className="lp-nav" style={navStyle}>
        <div style={{ fontWeight: 700, fontSize: 19, letterSpacing: '-0.025em', color: '#1A1816' }}>
          SitePilot
        </div>

        <ul className="lp-nav-links">
          {[
            { label: 'How it works', vh: sectionScrollVh(1) },
            { label: 'Agents',       vh: sectionScrollVh(2) },
            { label: 'For Malaysia', vh: sectionScrollVh(4) },
          ].map(({ label, vh }) => (
            <li key={label}>
              <span className="lp-nav-link" onClick={() => scrollToVh(vh)}>{label}</span>
            </li>
          ))}
        </ul>

        <button className="lp-btn lp-btn--solid lp-nav-cta" onClick={() => nav(authed ? '/dashboard' : '/login')}>
          Open dashboard
        </button>
      </nav>

      {/* ── Sticky 3-D canvas ────────────────────────────────── */}
      <div style={{ position: 'sticky', top: 0, height: '100vh', width: '100%', zIndex: 1, pointerEvents: 'none' }}>
        <DroneScene scrollProgress={scrollProg} mouseX={mousePos.x} mouseY={mousePos.y} />
      </div>

      {/* ── Section progress dots (desktop) ──────────────────── */}
      <div className="lp-dots">
        {SECTIONS.map((sec, i) => (
          <button
            key={sec.id}
            aria-label={sec.id}
            onClick={() => scrollToVh(sectionScrollVh(i))}
            className={`lp-dot${activeIdx === i ? ' lp-dot--on' : ''}`}
          />
        ))}
      </div>

      {/* ── Scroll narrative (overlays canvas) ───────────────── */}
      <div style={{ marginTop: '-100vh', position: 'relative', zIndex: 2 }}>
        {SECTIONS.map((sec, i) => {
          const visible = activeIdx === i
          return (
            <section
              key={sec.id}
              className="lp-section"
              style={{ height: i === SECTIONS.length - 1 ? '110vh' : '180vh' }}
            >
              <div className={`lp-row lp-row--${sec.align}`}>
                <div
                  className={`lp-inner lp-inner--${sec.align}`}
                  style={{
                    opacity: visible ? 1 : 0,
                    transform: visible ? 'translateY(0)' : 'translateY(36px)',
                    pointerEvents: visible ? 'auto' : 'none',
                  }}
                >
                  {/* Index + eyebrow */}
                  <p className="lp-eyebrow">
                    <span style={{ color: '#C4BEB8', marginRight: 10 }}>0{i + 1}</span>
                    {sec.eyebrow}
                  </p>

                  {/* Stat (problem section) */}
                  {'stat' in sec && (
                    <>
                      <p className="lp-stat-big">{sec.stat}</p>
                      <p className="lp-stat-label">{sec.statLabel}</p>
                    </>
                  )}

                  {/* Headline */}
                  {i === 0 ? (
                    <h1 className="lp-h1">
                      {sec.headline.map((line, j) => (
                        <span key={j}>{line}{j < sec.headline.length - 1 && <br />}</span>
                      ))}
                    </h1>
                  ) : (
                    <h2 className="lp-h2">
                      {sec.headline.map((line, j) => (
                        <span key={j}>{line}{j < sec.headline.length - 1 && <br />}</span>
                      ))}
                    </h2>
                  )}

                  {/* Body */}
                  <p className="lp-body">{sec.body}</p>

                  {/* CTA buttons */}
                  {'cta' in sec && (
                    <div className="lp-btn-row lp-btn-row--center">
                      <button className="lp-btn lp-btn--solid lp-btn--lg" onClick={() => nav(authed ? '/dashboard' : '/login')}>
                        See the live demo →
                      </button>
                      <button className="lp-btn lp-btn--ghost lp-btn--lg" onClick={() => scrollToVh(sectionScrollVh(1))}>
                        How it works
                      </button>
                    </div>
                  )}

                  {/* Hero ghost button */}
                  {i === 0 && (
                    <div className="lp-btn-row">
                      <button className="lp-btn lp-btn--ghost lp-btn--lg" onClick={() => scrollToVh(sectionScrollVh(1))}>
                        Learn more ↓
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )
        })}
      </div>

      {/* ── Stats strip ──────────────────────────────────────── */}
      <div className="lp-stats" style={{ position: 'relative', zIndex: 3 }}>
        <p className="lp-stats-caption">Live demo — Senawang 43 MWp EPCC · Negeri Sembilan</p>
        <div className="lp-stats-grid">
          {STATS.map(s => (
            <div key={s.v} className="lp-stat">
              <p className="lp-stat-v">{s.v}</p>
              <p className="lp-stat-l">{s.l}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Pipeline section ─────────────────────────────────── */}
      <div className="lp-pipe-wrap" style={{ position: 'relative', zIndex: 3 }}>
        <p className="lp-kicker">How it works</p>
        <h2 className="lp-pipe-title">Five agents. One decision chain.</h2>
        <p className="lp-pipe-sub">
          From raw orthophoto to approved corrective notice — every step is auditable, every decision is explainable.
        </p>

        <div className="lp-pipe">
          {PIPELINE_STEPS.map((s, i) => (
            <div key={s.n} className="lp-pipe-cell">
              <div className="lp-pipe-card">
                <span className="lp-pipe-badge" style={{ color: s.color, background: `${s.color}14` }}>{s.n}</span>
                <p className="lp-pipe-label">{s.label}</p>
                <p className="lp-pipe-desc">{s.desc}</p>
              </div>
              {i < PIPELINE_STEPS.length - 1 && <span className="lp-pipe-arrow">→</span>}
            </div>
          ))}
        </div>

        <div style={{ textAlign: 'center', marginTop: 40 }}>
          <button className="lp-btn lp-btn--solid lp-btn--lg" onClick={() => nav(authed ? '/dashboard' : '/login')}>
            See it live →
          </button>
        </div>
      </div>

      {/* ── Footer ───────────────────────────────────────────── */}
      <footer className="lp-footer" style={{ position: 'relative', zIndex: 3 }}>
        <div>
          <p style={{ fontSize: 14, fontWeight: 700, color: '#1A1816', marginBottom: 3 }}>SitePilot</p>
          <p style={{ fontSize: 12, color: '#9B948C' }}>Solar construction intelligence · Detect → Prioritize → Draft → Guard → Act</p>
        </div>
        <div className="lp-footer-right">
          <p style={{ fontSize: 12, color: '#9B948C', marginBottom: 2 }}>Built with Claude claude-opus-4-8 · FastAPI · React · react-leaflet</p>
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
        <span style={{ fontSize: 11, letterSpacing: '0.10em', textTransform: 'uppercase', color: '#9B948C' }}>Scroll</span>
        <div style={{
          width: 16, height: 16,
          borderRight: '1.5px solid #9B948C', borderBottom: '1.5px solid #9B948C',
          transform: 'rotate(45deg)', animation: 'bounce 1.8s ease-in-out infinite',
        }} />
      </div>

      {/* ── Landing styles + responsive rules ────────────────── */}
      <style>{`
        @keyframes bounce {
          0%, 100% { transform: rotate(45deg) translateY(0); }
          50%       { transform: rotate(45deg) translateY(5px); }
        }

        /* Nav */
        .lp-nav {
          position: fixed; top: 0; left: 0; right: 0; z-index: 200;
          display: flex; align-items: center; justify-content: space-between;
          padding: 14px clamp(20px, 5vw, 52px);
          transition: background 0.35s, border-color 0.35s;
        }
        .lp-nav-links { display: flex; gap: clamp(20px, 3vw, 36px); list-style: none; }
        .lp-nav-link  { font-size: 14.5px; color: #6B6560; cursor: pointer; transition: color 0.15s; }
        .lp-nav-link:hover { color: #1A1816; }

        /* Buttons */
        .lp-btn {
          border-radius: 980px; font-family: inherit; cursor: pointer;
          transition: transform 0.15s, box-shadow 0.15s, background 0.15s;
        }
        .lp-btn--solid { background: #1A1816; color: #FAFAF8; border: none; }
        .lp-btn--solid:hover { box-shadow: 0 6px 20px rgba(26,24,22,0.25); transform: translateY(-1px); }
        .lp-btn--ghost { background: transparent; color: #1A1816; border: 1px solid rgba(26,24,22,0.22); }
        .lp-btn--ghost:hover { border-color: rgba(26,24,22,0.45); }
        .lp-btn--lg    { padding: 13px 30px; font-size: 15.5px; font-weight: 600; }
        .lp-nav-cta    { padding: 8px 20px; font-size: 14px; font-weight: 500; }
        .lp-btn-row {
          margin-top: 34px; display: flex; gap: 12px; flex-wrap: wrap;
        }
        .lp-btn-row--center { justify-content: center; }

        /* Scroll sections */
        .lp-section {
          display: flex; align-items: flex-start;
          padding: 0 clamp(20px, 7vw, 96px);
          padding-top: max(76px, 14vh);
          pointer-events: none;
        }
        .lp-row { width: 100%; display: flex; justify-content: flex-start; }
        .lp-row--right  { justify-content: flex-end; }
        .lp-row--center { justify-content: center; }
        .lp-inner {
          max-width: 480px; text-align: left;
          transition: opacity 0.7s cubic-bezier(0.25,0.46,0.45,0.94),
                      transform 0.7s cubic-bezier(0.25,0.46,0.45,0.94);
        }
        .lp-inner--right  { text-align: right; }
        .lp-inner--center { max-width: 600px; text-align: center; }

        /* Type scale */
        .lp-eyebrow {
          font-size: 12px; font-weight: 600; letter-spacing: 0.09em;
          text-transform: uppercase; color: #9B948C; margin-bottom: 20px;
        }
        .lp-h1 {
          font-weight: 700; font-size: clamp(46px, 8.5vw, 112px);
          letter-spacing: -0.042em; line-height: 1.0; color: #1A1816; margin-bottom: 26px;
        }
        .lp-h2 {
          font-weight: 700; font-size: clamp(36px, 5.8vw, 82px);
          letter-spacing: -0.038em; line-height: 1.04; color: #1A1816; margin-bottom: 20px;
        }
        .lp-body {
          font-size: clamp(15px, 1.9vw, 18px); line-height: 1.72;
          color: #6B6560; max-width: 420px;
        }
        .lp-inner--right  .lp-body { margin-left: auto; }
        .lp-inner--center .lp-body { margin-left: auto; margin-right: auto; }
        .lp-stat-big {
          font-weight: 700; font-size: clamp(50px, 7.5vw, 100px);
          letter-spacing: -0.042em; line-height: 1; color: #1A1816; margin-bottom: 8px;
        }
        .lp-stat-label { font-size: 13px; color: #9B948C; letter-spacing: 0.02em; margin-bottom: 24px; }

        /* Section dots */
        .lp-dots {
          position: fixed; right: 26px; top: 50%; transform: translateY(-50%);
          display: flex; flex-direction: column; gap: 12px; z-index: 60;
        }
        .lp-dot {
          width: 8px; height: 8px; border-radius: 50%; padding: 0;
          background: rgba(26,24,22,0.18); border: none; cursor: pointer;
          transition: background 0.25s, transform 0.25s;
        }
        .lp-dot:hover  { background: rgba(26,24,22,0.4); }
        .lp-dot--on    { background: #1A1816; transform: scale(1.35); }

        /* Stats strip */
        .lp-stats { background: #1A1816; padding: 36px clamp(20px, 6vw, 80px); }
        .lp-stats-caption {
          font-size: 11px; font-weight: 600; letter-spacing: 0.10em;
          color: rgba(255,255,255,0.4); text-transform: uppercase;
          margin-bottom: 26px; text-align: center;
        }
        .lp-stats-grid { display: flex; justify-content: center; flex-wrap: wrap; row-gap: 26px; }
        .lp-stat { text-align: center; padding: 0 clamp(18px, 3.5vw, 40px); border-left: 1px solid rgba(255,255,255,0.12); }
        .lp-stat:first-child { border-left: none; }
        .lp-stat-v { font-size: clamp(24px, 3vw, 32px); font-weight: 700; letter-spacing: -0.04em; color: #FAFAF8; margin-bottom: 5px; }
        .lp-stat-l { font-size: 11.5px; color: rgba(255,255,255,0.45); font-weight: 500; }

        /* Pipeline */
        .lp-pipe-wrap {
          background: #FAFAF8; padding: clamp(44px, 7vw, 72px) clamp(20px, 6vw, 80px);
          border-top: 1px solid rgba(26,24,22,0.06);
        }
        .lp-kicker {
          font-size: 11px; font-weight: 600; letter-spacing: 0.09em; text-transform: uppercase;
          color: #9B948C; text-align: center; margin-bottom: 14px;
        }
        .lp-pipe-title {
          font-size: clamp(26px, 4vw, 44px); font-weight: 700; letter-spacing: -0.035em;
          text-align: center; margin-bottom: 10px; color: #1A1816;
        }
        .lp-pipe-sub {
          font-size: clamp(14px, 1.8vw, 16px); color: #6B6560; text-align: center;
          max-width: 520px; margin: 0 auto 44px; line-height: 1.65;
        }
        .lp-pipe {
          display: grid; grid-template-columns: repeat(5, 1fr);
          gap: 12px; max-width: 940px; margin: 0 auto;
        }
        .lp-pipe-cell { position: relative; }
        .lp-pipe-card {
          background: #FFF; border-radius: 12px; border: 1px solid rgba(26,24,22,0.07);
          padding: 18px 15px; height: 100%; box-sizing: border-box;
          transition: box-shadow 0.18s, transform 0.18s;
        }
        .lp-pipe-card:hover { box-shadow: 0 8px 24px rgba(26,24,22,0.08); transform: translateY(-2px); }
        .lp-pipe-badge {
          display: inline-block; font-size: 10px; font-weight: 700;
          padding: 2px 8px; border-radius: 4px; margin-bottom: 10px;
        }
        .lp-pipe-label { font-size: 13.5px; font-weight: 700; color: #1A1816; margin-bottom: 6px; }
        .lp-pipe-desc  { font-size: 11.5px; color: #9B948C; line-height: 1.55; }
        .lp-pipe-arrow {
          position: absolute; right: -13px; top: 50%; transform: translateY(-50%);
          color: rgba(26,24,22,0.25); font-size: 16px; z-index: 2;
        }

        /* Footer */
        .lp-footer {
          border-top: 1px solid rgba(26,24,22,0.08);
          padding: 26px clamp(20px, 6vw, 80px);
          display: flex; justify-content: space-between; align-items: center;
          background: #FAFAF8; flex-wrap: wrap; gap: 14px;
        }
        .lp-footer-right { text-align: right; }

        /* ── Tablet ─────────────────────────────────────────── */
        @media (max-width: 899px) {
          .lp-pipe { grid-template-columns: repeat(3, 1fr); max-width: 560px; }
          .lp-pipe-arrow { display: none; }
          .lp-stat { padding: 0 22px; }
          .lp-dots { display: none; }
        }

        /* ── Mobile ─────────────────────────────────────────── */
        @media (max-width: 719px) {
          .lp-nav-links { display: none; }

          /* All narrative sections read top-left on small screens */
          .lp-row--right, .lp-row--center { justify-content: flex-start; }
          .lp-inner, .lp-inner--right, .lp-inner--center {
            max-width: 100%; text-align: left;
          }
          .lp-inner--right .lp-body,
          .lp-inner--center .lp-body { margin-left: 0; margin-right: 0; }
          .lp-btn-row--center { justify-content: flex-start; }

          .lp-stats-grid {
            display: grid; grid-template-columns: repeat(2, 1fr); gap: 22px 8px;
            max-width: 420px; margin: 0 auto;
          }
          .lp-stat, .lp-stat:first-child { border-left: none; padding: 0 8px; }

          .lp-footer { flex-direction: column; align-items: flex-start; }
          .lp-footer-right { text-align: left; }
        }

        @media (max-width: 479px) {
          .lp-pipe { grid-template-columns: repeat(2, 1fr); }
          .lp-btn--lg { padding: 12px 24px; font-size: 14.5px; width: 100%; text-align: center; }
          .lp-btn-row { flex-direction: column; }
        }
      `}</style>
    </div>
  )
}
