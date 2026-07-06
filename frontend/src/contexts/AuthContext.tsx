import { createContext, useContext, useState, ReactNode } from 'react'
import { api, setToken, ApiError } from '../lib/api'

interface AuthCtx {
  authed: boolean
  login: (user: string, pass: string) => Promise<boolean>
  logout: () => void
}

const Ctx = createContext<AuthCtx | null>(null)

// Demo credential — mirrors the server default; used only when the API is unreachable
const DEMO_USER = 'demo'
const DEMO_PASS = 'sitepilot2026'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [authed, setAuthed] = useState(() => localStorage.getItem('sp_auth') === '1')

  const login = async (user: string, pass: string): Promise<boolean> => {
    try {
      // Server-side auth: credentials validated by the API, token persisted
      const { token } = await api.login(user, pass)
      setToken(token)
      localStorage.setItem('sp_auth', '1')
      setAuthed(true)
      return true
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return false  // wrong credentials
      // API offline — fall back to local demo check so the app stays usable
      if (user === DEMO_USER && pass === DEMO_PASS) {
        localStorage.setItem('sp_auth', '1')
        setAuthed(true)
        return true
      }
      return false
    }
  }

  const logout = () => {
    api.logout().catch(() => {})   // best-effort server-side revoke
    setToken(null)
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
