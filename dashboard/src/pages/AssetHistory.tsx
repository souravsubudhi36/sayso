import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api, AssetHistoryEntry } from '../api/client'

const STATUS_COLORS: Record<string, string> = {
  operational: '#16a34a', shutdown_required: '#dc2626', shutdown_pending_parts: '#d97706',
}

const VISIT_LABELS: Record<string, string> = {
  monthly_preventive: 'Monthly PM', quarterly_inspection: 'Quarterly',
  annual_certification: 'Annual Cert', breakdown_response: 'Breakdown',
  post_repair_inspection: 'Post-Repair',
}

export default function AssetHistory() {
  const { assetId } = useParams<{ assetId: string }>()
  const navigate = useNavigate()
  const [history, setHistory] = useState<AssetHistoryEntry[]>([])

  useEffect(() => {
    if (assetId) api.assetHistory(assetId).then(setHistory)
  }, [assetId])

  return (
    <div style={{ minHeight: '100vh', background: '#f4f6fa', padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
        <button onClick={() => navigate(-1)}
                style={{ background: '#1a3a5c', color: '#fff', border: 'none', borderRadius: 8,
                         padding: '8px 16px', cursor: 'pointer', fontSize: 14 }}>
          ← Back
        </button>
        <h1 style={{ fontSize: 20, fontWeight: 800, color: '#1a1a2e' }}>Asset History</h1>
      </div>

      <div style={{ background: '#fff', borderRadius: 14, padding: 20, boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ background: '#f8fafc' }}>
              {['Date','Visit Type','Job Status','Lift Status','Confidence','Report'].map((h) => (
                <th key={h} style={{ padding: '10px 12px', textAlign: 'left', fontWeight: 700,
                                     color: '#475569', borderBottom: '1px solid #e2e8f0' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {history.map((row) => (
              <tr key={row.job_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                <td style={{ padding: '10px 12px' }}>{row.scheduled_date}</td>
                <td style={{ padding: '10px 12px' }}>{VISIT_LABELS[row.visit_type] ?? row.visit_type}</td>
                <td style={{ padding: '10px 12px', fontWeight: 600, color: row.status === 'completed' ? '#16a34a' : '#64748b' }}>
                  {row.status}
                </td>
                <td style={{ padding: '10px 12px' }}>
                  {row.lift_status_at_end ? (
                    <span style={{ color: STATUS_COLORS[row.lift_status_at_end] ?? '#64748b', fontWeight: 600 }}>
                      {row.lift_status_at_end.replace(/_/g,' ')}
                    </span>
                  ) : '—'}
                </td>
                <td style={{ padding: '10px 12px' }}>
                  {row.confidence_score !== null ? `${(row.confidence_score * 100).toFixed(0)}%` : '—'}
                </td>
                <td style={{ padding: '10px 12px' }}>
                  {row.capture_id ? (
                    <a href={api.pdfUrl(row.capture_id)} target="_blank" rel="noreferrer"
                       style={{ color: '#2563eb', fontSize: 12, textDecoration: 'none' }}>
                      PDF ↗
                    </a>
                  ) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {history.length === 0 && (
          <div style={{ color: '#94a3b8', fontSize: 14, padding: '20px 0' }}>No history yet.</div>
        )}
      </div>
    </div>
  )
}
