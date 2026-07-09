import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api, Capture } from '../api/client'
import { DeficiencyTable } from '../components/DeficiencyTable'

const SEV_COLORS: Record<string, string> = {
  operational: '#16a34a', shutdown_required: '#dc2626', shutdown_pending_parts: '#d97706',
}

export default function JobDetail() {
  const { captureId } = useParams<{ captureId: string }>()
  const navigate = useNavigate()
  const [capture, setCapture] = useState<Capture | null>(null)

  useEffect(() => {
    if (captureId) api.getCapture(captureId).then(setCapture)
  }, [captureId])

  if (!capture) return <div style={{ padding: 40, color: '#94a3b8' }}>Loading…</div>

  const sd = capture.structured_data as Record<string, unknown> | null
  const liftStatus = capture.lift_status_at_end ?? 'operational'

  return (
    <div style={{ minHeight: '100vh', background: '#f4f6fa', padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 24 }}>
        <button onClick={() => navigate(-1)}
                style={{ background: '#1a3a5c', color: '#fff', border: 'none', borderRadius: 8,
                         padding: '8px 16px', cursor: 'pointer', fontSize: 14 }}>
          ← Back
        </button>
        <h1 style={{ fontSize: 20, fontWeight: 800, color: '#1a1a2e' }}>
          Inspection Detail
        </h1>
        <a href={api.pdfUrl(capture.id)} target="_blank" rel="noreferrer"
           style={{ marginLeft: 'auto', background: '#2563eb', color: '#fff', textDecoration: 'none',
                    borderRadius: 8, padding: '8px 16px', fontSize: 14, fontWeight: 600 }}>
          Download PDF
        </a>
      </div>

      {/* Status banner */}
      <div style={{ background: `${SEV_COLORS[liftStatus]}15`, border: `2px solid ${SEV_COLORS[liftStatus]}`,
                    borderRadius: 14, padding: '16px 24px', marginBottom: 20,
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ color: SEV_COLORS[liftStatus], fontWeight: 800, fontSize: 18 }}>
          {liftStatus.replace(/_/g,' ').toUpperCase()}
        </div>
        <div style={{ color: '#64748b', fontSize: 13 }}>
          Confidence: {((capture.confidence_score ?? 0) * 100).toFixed(0)}% · {capture.language_detected?.toUpperCase()} · {capture.duration_seconds}s
        </div>
      </div>

      {/* Structured data preview */}
      {sd && (
        <div style={{ background: '#fff', borderRadius: 14, padding: 20, marginBottom: 20,
                      boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>Structured Data</div>
          <pre style={{ fontSize: 12, color: '#334155', overflowX: 'auto' as const,
                        background: '#f8fafc', padding: 16, borderRadius: 8 }}>
            {JSON.stringify(sd, null, 2)}
          </pre>
        </div>
      )}

      {/* Deficiencies */}
      <div style={{ background: '#fff', borderRadius: 14, padding: 20, marginBottom: 20,
                    boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
        <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 16 }}>
          Deficiencies ({capture.deficiencies.length})
        </div>
        <DeficiencyTable
          deficiencies={capture.deficiencies}
          captureId={capture.id}
          onResolved={(id) =>
            setCapture((c) => c && ({ ...c, deficiencies: c.deficiencies.filter((d) => d.id !== id) }))
          }
        />
      </div>

      {/* Transcript */}
      {capture.raw_transcript && (
        <div style={{ background: '#fff', borderRadius: 14, padding: 20,
                      boxShadow: '0 1px 4px rgba(0,0,0,0.06)' }}>
          <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 12 }}>Voice Transcript</div>
          <div style={{ fontSize: 13, color: '#475569', lineHeight: 1.8 }}>{capture.raw_transcript}</div>
        </div>
      )}
    </div>
  )
}
