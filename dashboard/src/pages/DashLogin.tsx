import { useState, FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'

export default function DashLogin() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setLoading(true); setError('')
    try {
      const { access_token } = await api.login(email, password)
      localStorage.setItem('access_token', access_token)
      navigate('/overview')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#1a3a5c', display: 'flex', alignItems: 'center',
                  justifyContent: 'center', padding: 24 }}>
      <div style={{ background: '#fff', borderRadius: 16, padding: '40px 32px', width: '100%', maxWidth: 400 }}>
        <div style={{ fontSize: 28, fontWeight: 800, color: '#1a3a5c', marginBottom: 4 }}>sayso</div>
        <div style={{ color: '#64748b', fontSize: 14, marginBottom: 32 }}>Manager Dashboard</div>
        <form onSubmit={handleSubmit}>
          <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>Email</label>
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" required
                 style={{ width: '100%', border: '1.5px solid #e2e8f0', borderRadius: 10,
                          padding: '12px 14px', fontSize: 16, marginBottom: 16, outline: 'none' }} />
          <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>Password</label>
          <input value={password} onChange={(e) => setPassword(e.target.value)} type="password" required
                 style={{ width: '100%', border: '1.5px solid #e2e8f0', borderRadius: 10,
                          padding: '12px 14px', fontSize: 16, marginBottom: 20, outline: 'none' }} />
          <button type="submit" disabled={loading}
                  style={{ width: '100%', background: '#1a3a5c', color: '#fff', border: 'none',
                           borderRadius: 10, padding: 14, fontSize: 16, fontWeight: 700, cursor: 'pointer' }}>
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
          {error && <div style={{ color: '#dc2626', fontSize: 13, marginTop: 12 }}>{error}</div>}
        </form>
      </div>
    </div>
  )
}
