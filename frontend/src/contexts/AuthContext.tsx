import { createContext, useContext, useState, ReactNode } from 'react'

interface AuthCtx {
  authed: boolean
  login: (user: string, pass: string) => boolean
  logout: () => void
}

const Ctx = createContext<AuthCtx | null>(null)

// Hardcoded demo credential — hackathon dry-run only
const DEMO_USER = 'demo'
const DEMO_PASS = 'sitepilot2026'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authed, setAuthed] = useState(() => localStorage.getItem('sp_auth') === '1')

  const login = (user: string, pass: string) => {
    if (user === DEMO_USER && pass === DEMO_PASS) {
      localStorage.setItem('sp_auth', '1')
      setAuthed(true)
      return true
    }
    return false
  }

  const logout = () => {
    localStorage.removeItem('sp_auth')
    setAuthed(false)
  }

  return <Ctx.Provider value={{ authed, login, logout }}>{children}</Ctx.Provider>
}

export function useAuth() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useAuth must be inside AuthProvider')
  return ctx
}
