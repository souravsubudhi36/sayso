import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api, Capture } from '../api/client'

const SEV_COLORS: Record<string, string> = {
  critical: '#dc2626', high: '#ea580c', medium: '#d97706', low: '#16a34a',
}

const STATUS_COLORS: Record<string, string> = {
  operational: '#16a34a', shutdown_required: '#dc2626', shutdown_pending_parts: '#d97706',
}

const s: Record<string, React.CSSProperties> = {
  page: { minHeight: '100vh', background: '#f4f6fa' },
  header: { background: '#1a3a5c', padding: '20px 16px', display: 'flex', alignItems: 'center', gap: 12 },
  back: { color: '#94b8d8', background: 'none', border: 'none', fontSize: 24, cursor: 'pointer' },
  title: { color: '#fff', fontSize: 18, fontWeight: 700 },
  body: { padding: '16px' },
  card: { background: '#fff', borderRadius: 14, padding: '16px', marginBottom: 12,
          boxShadow: '0 1px 4px rgba(0,0,0,0.06)' },
  sectionTitle: { fontSize: 12, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' as const,
                  letterSpacing: 0.5, marginBottom: 10 },
  row: { display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9',
         paddingBottom: 8, marginBottom: 8 },
  key: { fontSize: 13, color: '#64748b' },
  val: { fontSize: 13, fontWeight: 600, color: '#1e293b', textAlign: 'right' as const, maxWidth: '55%' },
  defCard: { borderRadius: 10, padding: '12px', marginBottom: 8 },
  badge: { display: 'inline-block', fontSize: 11, fontWeight: 700, borderRadius: 6,
           padding: '2px 8px', color: '#fff', marginBottom: 6 },
  statusBox: { borderRadius: 12, padding: '16px', textAlign: 'center' as const, marginBottom: 12 },
  doneBtn: { width: '100%', background: '#1a3a5c', color: '#fff', border: 'none',
             borderRadius: 14, padding: '16px', fontSize: 16, fontWeight: 700, cursor: 'pointer' },
  pollingMsg: { color: '#94a3b8', textAlign: 'center' as const, padding: '40px 24px', fontSize: 14 },
}

function Row({ k, v }: { k: string; v: unknown }) {
  if (v === null || v === undefined) return null
  const display = typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v)
  return (
    <div style={s.row}>
      <span style={s.key}>{k}</span>
      <span style={s.val}>{display}</span>
    </div>
  )
}

export default function Review() {
  const { captureId } = useParams<{ captureId: string }>()
  const navigate = useNavigate()
  const [capture, setCapture] = useState<Capture | null>(null)
  const [polling, setPolling] = useState(true)

  useEffect(() => {
    if (!captureId) return
    let tries = 0
    const id = setInterval(async () => {
      tries++
      const c = await api.getCapture(captureId).catch(() => null)
      if (c?.structured_data) {
        setCapture(c)
        setPolling(false)
        clearInterval(id)
      } else if (tries > 30) {
        clearInterval(id)
        setPolling(false)
      }
    }, 2000)
    return () => clearInterval(id)
  }, [captureId])

  const sd = capture?.structured_data as Record<string, unknown> | null

  if (polling || !capture?.structured_data) {
    return (
      <div style={s.page}>
        <div style={s.header}>
          <span style={s.title}>Processing…</span>
        </div>
        <div style={s.pollingMsg}>
          <div style={{ fontSize: 40, marginBottom: 16 }}>⚙️</div>
          AI is structuring your voice narration. This takes 10-20 seconds…
        </div>
      </div>
    )
  }

  const mr = sd?.machine_room as Record<string, unknown> | null
  const cab = sd?.car_cab as Record<string, unknown> | null
  const pit = sd?.pit as Record<string, unknown> | null
  const ropes = sd?.ropes as Record<string, unknown> | null
  const safety = sd?.safety_systems as Record<string, unknown> | null
  const deficiencies = capture.deficiencies ?? []
  const liftStatus = capture.lift_status_at_end ?? 'operational'
  const statusColor = STATUS_COLORS[liftStatus] ?? '#16a34a'

  return (
    <div style={s.page}>
      <div style={s.header}>
        <button style={s.back} onClick={() => navigate('/jobs')}>←</button>
        <span style={s.title}>Inspection Review</span>
      </div>

      <div style={s.body}>
        {/* Lift Status */}
        <div style={{ ...s.statusBox, background: `${statusColor}15`, border: `2px solid ${statusColor}` }}>
          <div style={{ color: statusColor, fontWeight: 800, fontSize: 18 }}>
            {liftStatus.replace(/_/g, ' ').toUpperCase()}
          </div>
          <div style={{ color: '#64748b', fontSize: 12, marginTop: 4 }}>
            Confidence: {((capture.confidence_score ?? 0) * 100).toFixed(0)}% · {capture.language_detected?.toUpperCase()}
          </div>
        </div>

        {/* Machine Room */}
        {mr && (
          <div style={s.card}>
            <div style={s.sectionTitle}>Machine Room</div>
            <Row k="Motor" v={mr.motor_condition} />
            <Row k="Oil Level" v={mr.oil_level} />
            <Row k="Brake Lining Wear" v={mr.brake_lining_wear_pct !== null ? `${mr.brake_lining_wear_pct}%` : null} />
            <Row k="Controller" v={mr.controller_status} />
            <Row k="Observations" v={mr.observations} />
          </div>
        )}

        {/* Car Cabin */}
        {cab && (
          <div style={s.card}>
            <div style={s.sectionTitle}>Car / Cabin</div>
            <Row k="All Buttons" v={cab.all_buttons_functional} />
            <Row k="Door Operation" v={cab.door_operation} />
            <Row k="Floor Leveling" v={cab.floor_leveling} />
            <Row k="Emergency Comms" v={cab.emergency_comms_tested} />
          </div>
        )}

        {/* Pit + Ropes */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {pit && (
            <div style={s.card}>
              <div style={s.sectionTitle}>Pit</div>
              <Row k="Water" v={pit.water_present} />
              <Row k="Buffer" v={pit.buffer_condition} />
              <Row k="Clean" v={pit.cleanliness} />
            </div>
          )}
          {ropes && (
            <div style={s.card}>
              <div style={s.sectionTitle}>Ropes</div>
              <Row k="Broken Wires" v={ropes.broken_wires_found} />
              <Row k="Tension" v={ropes.tension_equalized} />
              <Row k="Condition" v={ropes.condition} />
            </div>
          )}
        </div>

        {/* Deficiencies */}
        {deficiencies.length > 0 && (
          <div style={s.card}>
            <div style={s.sectionTitle}>Deficiencies ({deficiencies.length})</div>
            {deficiencies.map((d) => (
              <div key={d.id} style={{ ...s.defCard, background: `${SEV_COLORS[d.severity]}10`,
                                       border: `1px solid ${SEV_COLORS[d.severity]}30` }}>
                <div style={{ ...s.badge, background: SEV_COLORS[d.severity] }}>
                  {d.severity.toUpperCase()}
                </div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{d.zone} — {d.item}</div>
                <div style={{ fontSize: 13, color: '#475569', marginTop: 4 }}>{d.action_required}</div>
              </div>
            ))}
          </div>
        )}

        {/* Transcript */}
        {capture.raw_transcript && (
          <div style={s.card}>
            <div style={s.sectionTitle}>Voice Transcript</div>
            <div style={{ fontSize: 13, color: '#475569', lineHeight: 1.6 }}>
              {capture.raw_transcript}
            </div>
          </div>
        )}

        <button style={s.doneBtn} onClick={() => navigate('/success')}>
          Done — Back to Jobs
        </button>
        <div style={{ height: 32 }} />
      </div>
    </div>
  )
}
