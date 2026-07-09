const BASE = '/api'

function getToken() { return localStorage.getItem('access_token') }

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken()
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  })
  if (res.status === 401) { localStorage.removeItem('access_token'); window.location.href = '/login' }
  if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.detail ?? 'Error') }
  return res.json()
}

export interface Summary {
  total_assets: number
  jobs_this_month: number
  open_deficiencies: number
  compliance_rate: number
  recent_captures: Capture[]
}

export interface Deficiency {
  id: string; zone: string; item: string; severity: string
  action_required: string; follow_up_required: boolean; resolved: boolean
  asset_name?: string; location?: string; scheduled_date?: string
}

export interface Capture {
  id: string; job_id: string; raw_transcript: string | null
  language_detected: string | null; structured_data: Record<string, unknown> | null
  confidence_score: number | null; lift_status_at_end: string | null
  duration_seconds: number | null; submitted_at: string; deficiencies: Deficiency[]
}

export interface AssetHistoryEntry {
  job_id: string; scheduled_date: string; visit_type: string; status: string
  capture_id: string | null; confidence_score: number | null
  lift_status_at_end: string | null; submitted_at: string | null
}

export const api = {
  login: (email: string, password: string) =>
    request<{ access_token: string }>('/auth/login', {
      method: 'POST', body: JSON.stringify({ email, password }),
    }),
  summary: () => request<Summary>('/dashboard/summary'),
  openDeficiencies: () => request<Deficiency[]>('/dashboard/deficiencies/open'),
  assetHistory: (id: string) => request<AssetHistoryEntry[]>(`/dashboard/assets/${id}/history`),
  getCapture: (id: string) => request<Capture>(`/captures/${id}`),
  resolveDeficiency: (captureId: string, defId: string) =>
    request<void>(`/captures/${captureId}/deficiencies/${defId}/resolve`, { method: 'PATCH' }),
  pdfUrl: (captureId: string) => `${BASE}/captures/${captureId}/pdf`,
}
