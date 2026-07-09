const BASE = '/api'

function getToken() {
  return localStorage.getItem('access_token')
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken()
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      ...(init.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  })
  if (res.status === 401) {
    localStorage.removeItem('access_token')
    window.location.href = '/login'
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }))
    throw new Error(err.detail || 'Request failed')
  }
  return res.json()
}

export const api = {
  login: (email: string, password: string) =>
    request<{ access_token: string; refresh_token: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<{ id: string; name: string; role: string; license_number: string }>('/auth/me'),

  jobs: () => request<Job[]>('/jobs/'),

  startJob: (id: string) =>
    request<void>(`/jobs/${id}/start`, { method: 'PATCH' }),

  uploadCapture: (jobId: string, blob: Blob, durationSeconds: number) => {
    const form = new FormData()
    form.append('job_id', jobId)
    form.append('duration_seconds', String(durationSeconds))
    form.append('audio', blob, 'recording.webm')
    return request<{ capture_id: string; status: string }>('/captures/upload', {
      method: 'POST',
      body: form,
    })
  },

  getCapture: (id: string) => request<Capture>(`/captures/${id}`),
}

export interface Job {
  id: string
  asset_id: string
  technician_id: string
  scheduled_date: string
  visit_type: string
  status: string
  asset?: {
    name: string
    location: string
    registration_number: string
    floor_count: number
  }
}

export interface Deficiency {
  id: string
  zone: string
  item: string
  severity: 'low' | 'medium' | 'high' | 'critical'
  action_required: string
  follow_up_required: boolean
  resolved: boolean
}

export interface Capture {
  id: string
  job_id: string
  raw_transcript: string | null
  language_detected: string | null
  structured_data: Record<string, unknown> | null
  confidence_score: number | null
  lift_status_at_end: string | null
  duration_seconds: number | null
  submitted_at: string
  deficiencies: Deficiency[]
}
