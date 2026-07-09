import { useState, FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'

const s: Record<string, React.CSSProperties> = {
  page: { minHeight: '100vh', background: '#1a3a5c', display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', padding: '24px' },
  logo: { color: '#fff', fontSize: 32, fontWeight: 800, letterSpacing: -1, marginBottom: 8 },
  sub: { color: '#94b8d8', fontSize: 14, marginBottom: 40 },
  card: { background: '#fff', borderRadius: 16, padding: '32px 24px', width: '100%', maxWidth: 380 },
  label: { fontSize: 13, fontWeight: 600, color: '#334155', display: 'block', marginBottom: 6 },
  input: { width: '100%', border: '1.5px solid #e2e8f0', borderRadius: 10, padding: '12px 14px',
           fontSize: 16, outline: 'none', marginBottom: 16 },
  btn: { width: '100%', background: '#1a3a5c', color: '#fff', border: 'none', borderRadius: 10,
         padding: '14px', fontSize: 16, fontWeight: 700, cursor: 'pointer', marginTop: 8 },
  err: { color: '#dc2626', fontSize: 13, marginTop: 12, textAlign: 'center' as const },
}

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const { access_token } = await api.login(email, password)
      localStorage.setItem('access_token', access_token)
      navigate('/jobs')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={s.page}>
      <div style={s.logo}>sayso</div>
      <div style={s.sub}>Field Technician App</div>
      <div style={s.card}>
        <form onSubmit={handleSubmit}>
          <label style={s.label}>Email</label>
          <input style={s.input} type="email" value={email}
            onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          <label style={s.label}>Password</label>
          <input style={s.input} type="password" value={password}
            onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          <button style={s.btn} disabled={loading}>
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
          {error && <p style={s.err}>{error}</p>}
        </form>
      </div>
    </div>
  )
}
