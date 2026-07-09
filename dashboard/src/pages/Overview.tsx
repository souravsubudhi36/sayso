import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, Summary, Deficiency } from '../api/client'
import { DeficiencyTable } from '../components/DeficiencyTable'
import { useWebSocket, WSEvent } from '../hooks/useWebSocket'

const SEV_BORDER: Record<string, string> = {
  critical: '#dc2626', high: '#ea580c', medium: '#d97706', low: '#16a34a',
}

const s: Record<string, React.CSSProperties> = {
  page: { minHeight: '100vh', background: '#f4f6fa' },
  sidebar: { width: 220, background: '#1a3a5c', minHeight: '100vh', padding: '24px 0',
             position: 'fixed', left: 0, top: 0, bottom: 0 },
  logo: { color: '#fff', fontSize: 22, fontWeight: 800, padding: '0 24px', marginBottom: 32 },
  navItem: { padding: '10px 24px', color: '#94b8d8', fontSize: 14, cursor: 'pointer',
             display: 'block', textDecoration: 'none' },
  content: { marginLeft: 220, padding: '32px' },
  pageTitle: { fontSize: 24, fontWeight: 800, color: '#1a1a2e', marginBottom: 24 },
  kpiGrid: { display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 16, marginBottom: 32 },
  kpi: { background: '#fff', borderRadius: 14, padding: '20px', boxShadow: '0 1px 4px rgba(0,0,0,0.06)' },
  kpiVal: { fontSize: 32, fontWeight: 800, color: '#1a3a5c' },
  kpiLabel: { fontSize: 13, color: '#64748b', marginTop: 4 },
  card: { background: '#fff', borderRadius: 14, padding: '20px', boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
          marginBottom: 20 },
  cardTitle: { fontSize: 15, fontWeight: 700, color: '#1a1a2e', marginBottom: 16 },
  liveDot: { display: 'inline-block', width: 8, height: 8, borderRadius: '50%',
             background: '#22c55e', marginRight: 8, animation: 'pulse 2s infinite' },
  toast: { position: 'fixed', bottom: 24, right: 24, background: '#1a3a5c', color: '#fff',
           borderRadius: 12, padding: '14px 20px', fontSize: 14, zIndex: 999,
           boxShadow: '0 4px 20px rgba(0,0,0,0.3)', maxWidth: 320 },
}

export default function Overview() {
  const navigate = useNavigate()
  const [summary, setSummary] = useState<Summary | null>(null)
  const [deficiencies, setDeficiencies] = useState<Deficiency[]>([])
  const [toast, setToast] = useState<string | null>(null)

  useEffect(() => {
    api.summary().then(setSummary).catch(() => navigate('/login'))
    api.openDeficiencies().then(setDeficiencies)
  }, [navigate])

  const handleWS = useCallback((e: WSEvent) => {
    if (e.type === 'capture_complete') {
      const msg = `New inspection completed · Confidence: ${((e.confidence ?? 0) * 100).toFixed(0)}%`
      setToast(msg)
      setTimeout(() => setToast(null), 5000)
      // Refresh summary
      api.summary().then(setSummary)
      api.openDeficiencies().then(setDeficiencies)
    }
  }, [])

  useWebSocket(handleWS)

  function logout() { localStorage.removeItem('access_token'); navigate('/login') }

  return (
    <div style={s.page}>
      <style>{`@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }`}</style>

      {/* Sidebar */}
      <div style={s.sidebar}>
        <div style={s.logo}>sayso</div>
        <a style={s.navItem} onClick={() => navigate('/overview')}>📊 Overview</a>
        <a style={s.navItem} onClick={() => navigate('/deficiencies')}>⚠️ Deficiencies</a>
        <a style={s.navItem} onClick={logout}>↩ Sign Out</a>
      </div>

      {/* Main content */}
      <div style={s.content}>
        <div style={s.pageTitle}>
          <span style={s.liveDot} />
          Dashboard
        </div>

        {summary && (
          <div style={s.kpiGrid}>
            <div style={s.kpi}>
              <div style={s.kpiVal}>{summary.total_assets}</div>
              <div style={s.kpiLabel}>Total Assets</div>
            </div>
            <div style={s.kpi}>
              <div style={s.kpiVal}>{summary.jobs_this_month}</div>
              <div style={s.kpiLabel}>Jobs This Month</div>
            </div>
            <div style={{ ...s.kpi, borderLeft: `4px solid ${summary.open_deficiencies > 0 ? '#ea580c' : '#16a34a'}` }}>
              <div style={{ ...s.kpiVal, color: summary.open_deficiencies > 0 ? '#ea580c' : '#1a3a5c' }}>
                {summary.open_deficiencies}
              </div>
              <div style={s.kpiLabel}>Open Deficiencies</div>
            </div>
            <div style={s.kpi}>
              <div style={{ ...s.kpiVal, color: summary.compliance_rate >= 80 ? '#16a34a' : '#dc2626' }}>
                {summary.compliance_rate}%
              </div>
              <div style={s.kpiLabel}>Compliance Rate</div>
            </div>
          </div>
        )}

        {/* Live feed */}
        <div style={s.card}>
          <div style={s.cardTitle}>Recent Inspections</div>
          {(summary?.recent_captures ?? []).length === 0 ? (
            <div style={{ color: '#94a3b8', fontSize: 14 }}>No inspections yet.</div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ background: '#f8fafc' }}>
                  {['Date','Capture ID','Status','Confidence',''].map((h) => (
                    <th key={h} style={{ padding: '8px 12px', textAlign: 'left', color: '#475569',
                                        fontWeight: 700, borderBottom: '1px solid #e2e8f0' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(summary?.recent_captures ?? []).map((c) => (
                  <tr key={c.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px 12px' }}>{c.submitted_at?.slice(0,10)}</td>
                    <td style={{ padding: '10px 12px', fontFamily: 'monospace', color: '#64748b', fontSize: 12 }}>
                      {c.id.slice(0,8)}…
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{ color: c.lift_status_at_end === 'operational' ? '#16a34a' : '#dc2626',
                                     fontWeight: 600 }}>
                        {(c.lift_status_at_end ?? 'pending').replace(/_/g,' ')}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      {c.confidence_score !== null ? `${(c.confidence_score * 100).toFixed(0)}%` : '—'}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <a href={api.pdfUrl(c.id)} target="_blank" rel="noreferrer"
                         style={{ fontSize: 12, color: '#2563eb', textDecoration: 'none' }}>
                        PDF ↗
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Open deficiencies */}
        <div style={s.card}>
          <div style={s.cardTitle}>Open Deficiencies</div>
          <DeficiencyTable
            deficiencies={deficiencies}
            onResolved={(id) => setDeficiencies((prev) => prev.filter((d) => d.id !== id))}
          />
        </div>
      </div>

      {/* Toast notification */}
      {toast && (
        <div style={s.toast}>
          🔔 {toast}
          <button onClick={() => setToast(null)}
                  style={{ marginLeft: 16, background: 'none', border: 'none', color: '#94b8d8', cursor: 'pointer' }}>
            ✕
          </button>
        </div>
      )}
    </div>
  )
}
