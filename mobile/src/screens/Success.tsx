import { useNavigate } from 'react-router-dom'

export default function Success() {
  const navigate = useNavigate()
  return (
    <div style={{ minHeight: '100vh', background: '#0f1f35', display: 'flex',
                  flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  padding: '32px' }}>
      <div style={{ fontSize: 72, marginBottom: 16 }}>✅</div>
      <div style={{ color: '#fff', fontSize: 24, fontWeight: 800, marginBottom: 8 }}>
        Inspection Submitted
      </div>
      <div style={{ color: '#94b8d8', fontSize: 15, textAlign: 'center', marginBottom: 48 }}>
        Report has been generated and sent to your manager. No paperwork needed.
      </div>
      <button
        onClick={() => navigate('/jobs')}
        style={{ background: '#22c55e', color: '#fff', border: 'none', borderRadius: 14,
                 padding: '16px 40px', fontSize: 16, fontWeight: 700, cursor: 'pointer' }}
      >
        Back to Jobs
      </button>
    </div>
  )
}
