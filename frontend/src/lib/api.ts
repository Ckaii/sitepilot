/**
 * SitePilot API client — single typed gateway to the FastAPI backend.
 * Every call carries the auth token, times out fast, and throws ApiError
 * so pages can fall back to local state when the backend is unreachable.
 */

export const API_BASE = 'http://localhost:8000'
const TIMEOUT_MS = 6000

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function getToken(): string | null {
  return localStorage.getItem('sp_token')
}
export function setToken(token: string | null) {
  if (token) localStorage.setItem('sp_token', token)
  else localStorage.removeItem('sp_token')
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS)
  const headers: Record<string, string> = {
    ...(init.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    ...(init.headers as Record<string, string> ?? {}),
  }
  const token = getToken()
  if (token) headers['Authorization'] = `Bearer ${token}`

  try {
    const res = await fetch(`${API_BASE}${path}`, { ...init, headers, signal: ctrl.signal })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      throw new ApiError(res.status, text || res.statusText)
    }
    return (await res.json()) as T
  } finally {
    clearTimeout(timer)
  }
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ScanCatalogEntry {
  scan_id: string; index: number
  label: string; label_bm: string
  date: string; date_bm: string
  desc: string; desc_bm: string
  panels: number; cables: number; piles_ok: number
  deviation_count: number; analyzed: boolean
}

export interface ScanDeviation {
  id: string; lat: number; lon: number
  type: string; severity: 'high' | 'medium' | 'low'
  label: string; inv_id: string; action: string
}

export interface ScanDetail extends Omit<ScanCatalogEntry, 'index' | 'deviation_count' | 'analyzed'> {
  deviations: ScanDeviation[]
  array_status: Record<string, { panels: number; pilesOk: number }>
}

export interface WorkOrderDto {
  id: string; devId: string; scan: string; type: string; location: string
  severity: 'high' | 'medium' | 'low'
  priority: 'urgent' | 'high' | 'medium' | 'low'
  status: 'open' | 'in_progress' | 'resolved'
  exposure_myr: number; milestone: string
  createdAt: string; updatedAt: string; note?: string
}

export interface SensorsDto {
  timestamp: string; simulated: boolean; demo_clock: boolean
  kpis: {
    irradiance_wm2: number; pr_pct: number; capacity_factor_pct: number
    generation_today_mwh: number; generation_forecast_mwh: number
  }
  hours: string[]
  gen_planned: number[]
  gen_actual: (number | null)[]
  arrays: Record<string, { pr: number; temp: number; status: 'ok' | 'warn' }>
  weather: {
    temperature_c: number; humidity_pct: number; wind_ms: number
    cloud_pct: number; uv_index: number; sunrise: string; sunset: string
  }
}

export interface ScheduleDto {
  contract_myr: number; weeks: number; today_week: number
  activities: {
    id: string; label: string; label_bm: string
    start: number; end: number; color: string
    actual: Record<string, number>
  }[]
  milestones: {
    id: string; name: string; name_bm: string
    week: number; payment_pct: number
    status: 'complete' | 'partial' | 'upcoming'
  }[]
  milestone_progress: Record<string, Record<string, number>>
  s_curve: {
    planned: number[]; actual: (number | null)[]; forecast: (number | null)[]
    dates: string[]; today_week: number
  }
  deviation_history: { scan: string; label: string; high: number; medium: number; low: number }[]
}

// ── Endpoints ─────────────────────────────────────────────────────────────────

export const api = {
  health: () => request<{ status: string }>('/'),

  login: (username: string, password: string) =>
    request<{ token: string; user: string }>('/auth/login', {
      method: 'POST', body: JSON.stringify({ username, password }),
    }),
  logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),

  site: () => request<Record<string, unknown>>('/site'),
  scans: () => request<{ available: string[]; catalog: ScanCatalogEntry[] }>('/scans'),
  scan: (id: string) => request<ScanDetail>(`/scans/${id}`),
  schedule: () => request<ScheduleDto>('/schedule'),
  sensors: () => request<SensorsDto>('/sensors'),

  runPipeline: (scanId: string) =>
    request<Record<string, unknown>>('/run-pipeline', {
      method: 'POST', body: JSON.stringify({ scan_id: scanId }),
    }),
  analysis: (scanId: string) => request<Record<string, unknown>>(`/analysis/${scanId}`),
  deviations: () => request<unknown[]>('/deviations'),
  notices: () => request<unknown[]>('/notices'),

  workOrders: {
    list: () => request<WorkOrderDto[]>('/work-orders'),
    create: (wo: Omit<WorkOrderDto, 'id' | 'createdAt' | 'updatedAt'>) =>
      request<WorkOrderDto>('/work-orders', { method: 'POST', body: JSON.stringify(wo) }),
    bulk: (items: Omit<WorkOrderDto, 'id' | 'createdAt' | 'updatedAt'>[]) =>
      request<WorkOrderDto[]>('/work-orders/bulk', { method: 'POST', body: JSON.stringify({ items }) }),
    patch: (id: string, patch: { status?: WorkOrderDto['status']; note?: string }) =>
      request<WorkOrderDto>(`/work-orders/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),
  },
}
