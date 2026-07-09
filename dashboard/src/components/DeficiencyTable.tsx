import { Deficiency, api } from '../api/client'

const SEV_COLORS: Record<string, string> = {
  critical: '#dc2626', high: '#ea580c', medium: '#d97706', low: '#16a34a',
}

interface Props {
  deficiencies: Deficiency[]
  onResolved?: (id: string) => void
  captureId?: string
}

export function DeficiencyTable({ deficiencies, onResolved, captureId }: Props) {
  if (!deficiencies.length) {
    return <div style={{ color: '#94a3b8', fontSize: 14, padding: '12px 0' }}>No open deficiencies.</div>
  }

  async function resolve(d: Deficiency) {
    if (!captureId) return
    await api.resolveDeficiency(captureId ?? d.id, d.id)
    onResolved?.(d.id)
  }

  return (
    <div style={{ overflowX: 'auto' as const }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <thead>
          <tr style={{ background: '#f1f5f9' }}>
            {['Severity','Asset','Zone','Item','Action','Follow-up',''].map((h) => (
              <th key={h} style={{ padding: '10px 12px', textAlign: 'left', fontWeight: 700,
                                   color: '#475569', borderBottom: '1px solid #e2e8f0' }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {deficiencies.map((d) => (
            <tr key={d.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
              <td style={{ padding: '10px 12px' }}>
                <span style={{ background: SEV_COLORS[d.severity], color: '#fff', fontSize: 11,
                               fontWeight: 700, borderRadius: 6, padding: '2px 8px' }}>
                  {d.severity.toUpperCase()}
                </span>
              </td>
              <td style={{ padding: '10px 12px', color: '#334155' }}>{d.asset_name ?? '—'}</td>
              <td style={{ padding: '10px 12px', color: '#475569' }}>{d.zone}</td>
              <td style={{ padding: '10px 12px', color: '#1e293b', fontWeight: 600 }}>{d.item}</td>
              <td style={{ padding: '10px 12px', color: '#475569', maxWidth: 240 }}>{d.action_required}</td>
              <td style={{ padding: '10px 12px', color: d.follow_up_required ? '#dc2626' : '#16a34a' }}>
                {d.follow_up_required ? 'Yes' : 'No'}
              </td>
              <td style={{ padding: '10px 12px' }}>
                {captureId && (
                  <button
                    onClick={() => resolve(d)}
                    style={{ fontSize: 12, background: 'none', border: '1px solid #22c55e',
                             color: '#16a34a', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' }}
                  >
                    Resolve
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
