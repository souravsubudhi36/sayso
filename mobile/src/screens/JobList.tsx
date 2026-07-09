import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, Job } from '../api/client'

const VISIT_LABELS: Record<string, string> = {
  monthly_preventive: 'Monthly PM',
  quarterly_inspection: 'Quarterly',
  annual_certification: 'Annual Cert',
  breakdown_response: 'Breakdown',
  post_repair_inspection: 'Post-Repair',
}

const STATUS_COLORS: Record<string, string> = {
  scheduled: '#2563eb',
  in_progress: '#d97706',
  completed: '#16a34a',
  cancelled: '#6b7280',
}

const s: Record<string, React.CSSProperties> = {
  page: { minHeight: '100vh', background: '#f4f6fa' },
  header: { background: '#1a3a5c', padding: '20px 16px 16px', display: 'flex',
            justifyContent: 'space-between', alignItems: 'center' },
  title: { color: '#fff', fontSize: 20, fontWeight: 700 },
  logout: { color: '#94b8d8', fontSize: 13, background: 'none', border: 'none', cursor: 'pointer' },
  list: { padding: '12px 16px', display: 'flex', flexDirection: 'column', gap: 12 },
  card: { background: '#fff', borderRadius: 14, padding: '16px', boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
          cursor: 'pointer', border: '1.5px solid transparent' },
  badge: { display: 'inline-block', fontSize: 11, fontWeight: 700, borderRadius: 6,
           padding: '2px 8px', color: '#fff' },
  assetName: { fontSize: 17, fontWeight: 700, color: '#1a1a2e', marginTop: 6 },
  meta: { fontSize: 13, color: '#64748b', marginTop: 4 },
  empty: { textAlign: 'center' as const, padding: '60px 24px', color: '#94a3b8' },
}

export default function JobList() {
  const [jobs, setJobs] = useState<Job[]>([])
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  useEffect(() => {
    api.jobs()
      .then(setJobs)
      .catch(() => navigate('/login'))
      .finally(() => setLoading(false))
  }, [navigate])

  function logout() {
    localStorage.removeItem('access_token')
    navigate('/login')
  }

  const today = new Date().toISOString().split('T')[0]
  const todaysJobs = jobs.filter((j) => j.scheduled_date === today && j.status !== 'completed')
  const otherJobs = jobs.filter((j) => j.scheduled_date !== today || j.status === 'completed')

  function JobCard({ job }: { job: Job }) {
    return (
      <div style={s.card} onClick={() => navigate(`/capture/${job.id}`)}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ ...s.badge, background: STATUS_COLORS[job.status] }}>
            {job.status.replace('_', ' ').toUpperCase()}
          </span>
          <span style={{ fontSize: 12, color: '#94a3b8' }}>{job.scheduled_date}</span>
        </div>
        <div style={s.assetName}>{job.asset?.name ?? 'Lift'}</div>
        <div style={s.meta}>
          {job.asset?.location} · {VISIT_LABELS[job.visit_type] ?? job.visit_type}
        </div>
        {job.asset?.registration_number && (
          <div style={{ ...s.meta, fontSize: 11 }}>Reg: {job.asset.registration_number}</div>
        )}
      </div>
    )
  }

  return (
    <div style={s.page}>
      <div style={s.header}>
        <span style={s.title}>My Jobs</span>
        <button style={s.logout} onClick={logout}>Sign out</button>
      </div>

      {loading ? (
        <div style={s.empty}>Loading jobs…</div>
      ) : jobs.length === 0 ? (
        <div style={s.empty}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
          <div>No jobs assigned yet.</div>
        </div>
      ) : (
        <div style={s.list}>
          {todaysJobs.length > 0 && (
            <>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b', paddingTop: 4 }}>TODAY</div>
              {todaysJobs.map((j) => <JobCard key={j.id} job={j} />)}
            </>
          )}
          {otherJobs.length > 0 && (
            <>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#64748b', paddingTop: 8 }}>
                OTHER
              </div>
              {otherJobs.map((j) => <JobCard key={j.id} job={j} />)}
            </>
          )}
        </div>
      )}
    </div>
  )
}
