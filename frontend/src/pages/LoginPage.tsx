import { useState, FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'

export default function LoginPage() {
  const [user, setUser] = useState('')
  const [pass, setPass] = useState('')
  const [err,  setErr]  = useState(false)
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()
  const nav = useNavigate()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setTimeout(()=>{
      if (login(user, pass)) {
        nav('/dashboard')
      } else {
        setErr(true); setPass(''); setLoading(false)
      }
    }, 420)
  }

  const FEATURES = [
    {icon:'🛸', label:'Drone scan ingest',      sub:'GeoTIFF · JPEG · up to 2 GB'},
    {icon:'🔍', label:'AI deviation detection', sub:'Pile · Panel · Cable · Structural'},
    {icon:'⚡', label:'Autonomous action',       sub:'Prioritize → Draft → Guardrail'},
    {icon:'📍', label:'Interactive map',         sub:'Array view · String view · Satellite'},
  ]

  return (
    <div style={{
      minHeight:'100vh', display:'flex',
      fontFamily:"'Inter',-apple-system,sans-serif", color:'#1A1816',
    }}>
      {/* ── Left panel ─────────────────────────────────────── */}
      <div style={{
        width:'45%', background:'#1A1816',
        display:'flex', flexDirection:'column',
        padding:'48px 52px', position:'relative', overflow:'hidden',
      }}>
        {/* Subtle grid texture */}
        <svg style={{position:'absolute',inset:0,opacity:0.04,pointerEvents:'none'}} width="100%" height="100%">
          <defs>
            <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path d="M 32 0 L 0 0 0 32" fill="none" stroke="white" strokeWidth="0.5"/>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#grid)"/>
        </svg>

        <div style={{position:'relative',zIndex:1,flex:1,display:'flex',flexDirection:'column'}}>
          {/* Logo */}
          <div style={{marginBottom:'auto'}}>
            <p style={{fontSize:22,fontWeight:700,letterSpacing:'-0.025em',color:'#FAFAF8',marginBottom:4}}>SitePilot</p>
            <p style={{fontSize:13,color:'rgba(255,255,255,0.45)',fontWeight:400}}>Solar construction intelligence</p>
          </div>

          {/* Main copy */}
          <div style={{marginBottom:48}}>
            <p style={{fontSize:13,fontWeight:600,letterSpacing:'0.09em',textTransform:'uppercase',color:'rgba(255,255,255,0.35)',marginBottom:20}}>
              MAIC Nexus 2026 · T1 — AI for Clean Energy
            </p>
            <h1 style={{fontSize:'clamp(28px,3.2vw,40px)',fontWeight:700,letterSpacing:'-0.035em',lineHeight:1.1,color:'#FAFAF8',marginBottom:16}}>
              From drone scan<br/>to approved action.
            </h1>
            <p style={{fontSize:15,color:'rgba(255,255,255,0.55)',lineHeight:1.7,maxWidth:360}}>
              Five AI agents detect, prioritize, draft, guard, and dispatch — so site engineers act on facts, not guesses.
            </p>
          </div>

          {/* Features list */}
          <div style={{display:'flex',flexDirection:'column',gap:14}}>
            {FEATURES.map(f=>(
              <div key={f.label} style={{display:'flex',alignItems:'center',gap:14}}>
                <span style={{fontSize:18,width:28,textAlign:'center'}}>{f.icon}</span>
                <div>
                  <p style={{fontSize:13,fontWeight:600,color:'rgba(255,255,255,0.85)',marginBottom:1}}>{f.label}</p>
                  <p style={{fontSize:11.5,color:'rgba(255,255,255,0.35)'}}>{f.sub}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Stats strip */}
          <div style={{display:'flex',gap:0,borderTop:'1px solid rgba(255,255,255,0.1)',marginTop:36,paddingTop:24}}>
            {[{v:'43 MWp',l:'Modelled'},  {v:'6',l:'Deviations'}, {v:'<1s',l:'Guardrail'}].map((s,i)=>(
              <div key={s.v} style={{flex:1,textAlign:'center',borderLeft:i>0?'1px solid rgba(255,255,255,0.1)':'none',padding:'0 12px'}}>
                <p style={{fontSize:20,fontWeight:700,color:'#FAFAF8',letterSpacing:'-0.04em',marginBottom:3}}>{s.v}</p>
                <p style={{fontSize:10.5,color:'rgba(255,255,255,0.35)'}}>{s.l}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Right panel ────────────────────────────────────── */}
      <div style={{
        flex:1, background:'#FAFAF8',
        display:'flex', alignItems:'center', justifyContent:'center',
        padding:'48px',
      }}>
        <div style={{width:'100%',maxWidth:380}}>
          <p style={{fontSize:24,fontWeight:700,letterSpacing:'-0.025em',marginBottom:6}}>Sign in</p>
          <p style={{fontSize:14,color:'#9B948C',marginBottom:32}}>Enter your credentials to access the dashboard</p>

          <form onSubmit={submit}>
            <label style={{display:'block',marginBottom:16}}>
              <span style={{fontSize:13,fontWeight:500,color:'#6B6560',display:'block',marginBottom:6}}>Username</span>
              <input type="text" value={user} autoComplete="username"
                onChange={e=>{setUser(e.target.value);setErr(false)}}
                placeholder="demo"
                style={{
                  width:'100%',padding:'11px 14px',borderRadius:9,
                  border:err?'1.5px solid #DC2626':'1px solid rgba(26,24,22,0.16)',
                  fontSize:14,color:'#1A1816',background:'#FFF',
                  outline:'none',boxSizing:'border-box',fontFamily:'inherit',
                  transition:'border-color 0.15s',
                }}
              />
            </label>

            <label style={{display:'block',marginBottom:20}}>
              <span style={{fontSize:13,fontWeight:500,color:'#6B6560',display:'block',marginBottom:6}}>Password</span>
              <input type="password" value={pass} autoComplete="current-password"
                onChange={e=>{setPass(e.target.value);setErr(false)}}
                placeholder="••••••••••••"
                style={{
                  width:'100%',padding:'11px 14px',borderRadius:9,
                  border:err?'1.5px solid #DC2626':'1px solid rgba(26,24,22,0.16)',
                  fontSize:14,color:'#1A1816',background:'#FFF',
                  outline:'none',boxSizing:'border-box',fontFamily:'inherit',
                  transition:'border-color 0.15s',
                }}
              />
            </label>

            {err&&(
              <div style={{background:'#FEF2F2',border:'1px solid #FECACA',borderRadius:7,padding:'10px 14px',marginBottom:16}}>
                <p style={{fontSize:13,color:'#DC2626',fontWeight:500}}>Incorrect credentials</p>
                <p style={{fontSize:12,color:'#9B948C',marginTop:2}}>Try: demo / sitepilot2026</p>
              </div>
            )}

            <button type="submit" disabled={loading} style={{
              width:'100%',padding:'12px 0',borderRadius:9,
              background:loading?'rgba(26,24,22,0.5)':'#1A1816',color:'#FAFAF8',
              fontSize:14,fontWeight:600,border:'none',cursor:loading?'wait':'pointer',
              fontFamily:'inherit',display:'flex',alignItems:'center',justifyContent:'center',gap:8,
              transition:'background 0.15s',
            }}>
              {loading&&<span style={{width:14,height:14,border:'2px solid rgba(255,255,255,0.3)',borderTopColor:'#fff',borderRadius:'50%',animation:'spin 0.7s linear infinite',display:'inline-block'}}/>}
              {loading?'Signing in…':'Sign in →'}
            </button>
          </form>

          {/* Demo hint */}
          <div style={{marginTop:24,padding:'12px 14px',borderRadius:8,background:'rgba(26,24,22,0.04)',border:'1px solid rgba(26,24,22,0.08)'}}>
            <p style={{fontSize:12,color:'#9B948C',marginBottom:4,fontWeight:500}}>Demo credentials</p>
            <p style={{fontSize:13,fontFamily:'monospace',color:'#1A1816'}}>
              <span style={{color:'#6B6560'}}>user:</span> demo &nbsp;&nbsp;
              <span style={{color:'#6B6560'}}>pass:</span> sitepilot2026
            </p>
          </div>

          <p style={{fontSize:11.5,color:'#9B948C',textAlign:'center',marginTop:28,lineHeight:1.6}}>
            All data synthetic · Dry-run mode · No external transmissions
          </p>
        </div>
      </div>

      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  )
}
