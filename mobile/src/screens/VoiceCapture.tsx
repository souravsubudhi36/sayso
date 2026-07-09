import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api, Job } from '../api/client'
import { useAudioRecorder } from '../hooks/useAudioRecorder'
import { queueOfflineUpload } from '../hooks/useOfflineSync'

function formatTime(s: number) {
  const m = Math.floor(s / 60)
  return `${m}:${String(s % 60).padStart(2, '0')}`
}

const s: Record<string, React.CSSProperties> = {
  page: { minHeight: '100vh', background: '#0f1f35', display: 'flex', flexDirection: 'column' },
  header: { padding: '20px 16px 0', display: 'flex', alignItems: 'center', gap: 12 },
  back: { color: '#94b8d8', background: 'none', border: 'none', fontSize: 24, cursor: 'pointer' },
  assetName: { color: '#fff', fontSize: 18, fontWeight: 700 },
  assetMeta: { color: '#94b8d8', fontSize: 13 },
  center: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center',
            justifyContent: 'center', padding: '32px 24px' },
  timer: { color: '#fff', fontSize: 56, fontWeight: 300, fontVariantNumeric: 'tabular-nums',
           letterSpacing: -2, marginBottom: 8 },
  hint: { color: '#64b5f6', fontSize: 14, marginBottom: 48, textAlign: 'center' as const },
  recBtn: { width: 100, height: 100, borderRadius: '50%', border: 'none', cursor: 'pointer',
            fontSize: 36, display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 0 40px rgba(239,68,68,0.5)', transition: 'transform 0.1s',
            background: '#ef4444' },
  stopBtn: { width: 100, height: 100, borderRadius: '50%', border: 'none', cursor: 'pointer',
             fontSize: 36, display: 'flex', alignItems: 'center', justifyContent: 'center',
             background: '#fff', boxShadow: '0 0 40px rgba(255,255,255,0.3)' },
  submitBtn: { width: '100%', background: '#22c55e', color: '#fff', border: 'none',
               borderRadius: 14, padding: '16px', fontSize: 18, fontWeight: 700, cursor: 'pointer',
               marginTop: 24 },
  rerecord: { color: '#94b8d8', background: 'none', border: 'none', fontSize: 14,
              cursor: 'pointer', marginTop: 16 },
  wave: { display: 'flex', gap: 4, alignItems: 'center', height: 48, marginBottom: 32 },
}

const TIPS = [
  'Machine room mein jaake bolo: motor ki condition, oil level, brake lining wear percentage',
  'Car cabin mein check karo: sab buttons kaam kar rahe hain? Doors theek se band ho rahe hain?',
  'Pit mein: paani hai? Buffer condition? Cleanliness?',
  'Ropes: koi tuta hua wire? Tension equalized?',
  'Safety devices: overspeed governor test kiya? ARD tested?',
  'Koi deficiency ho toh clearly bolo: zone, item, aur kitni urgent hai',
]

export default function VoiceCapture() {
  const { jobId } = useParams<{ jobId: string }>()
  const navigate = useNavigate()
  const { state, blob, durationSeconds, start, stop, reset } = useAudioRecorder()
  const [job, setJob] = useState<Job | null>(null)
  const [uploading, setUploading] = useState(false)
  const [tipIndex, setTipIndex] = useState(0)
  const [waveHeights, setWaveHeights] = useState<number[]>(Array(12).fill(8))

  useEffect(() => {
    if (jobId) api.jobs().then((jobs) => setJob(jobs.find((j) => j.id === jobId) ?? null))
  }, [jobId])

  useEffect(() => {
    if (state !== 'recording') return
    const id = setInterval(() => {
      setWaveHeights(Array(12).fill(0).map(() => 8 + Math.random() * 32))
      setTipIndex((i) => (i + 1) % TIPS.length)
    }, 2000)
    return () => clearInterval(id)
  }, [state])

  async function handleSubmit() {
    if (!blob || !jobId) return
    setUploading(true)
    try {
      if (navigator.onLine) {
        const { capture_id } = await api.uploadCapture(jobId, blob, durationSeconds)
        navigate(`/review/${capture_id}`)
      } else {
        await queueOfflineUpload(jobId, blob, durationSeconds)
        navigate('/jobs', { state: { offlineQueued: true } })
      }
    } catch (err) {
      alert('Upload failed. Recording saved offline and will retry when connected.')
      await queueOfflineUpload(jobId, blob, durationSeconds)
      navigate('/jobs')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div style={s.page}>
      <div style={s.header}>
        <button style={s.back} onClick={() => navigate('/jobs')}>←</button>
        <div>
          <div style={s.assetName}>{job?.asset?.name ?? 'Lift'}</div>
          <div style={s.assetMeta}>{job?.asset?.location}</div>
        </div>
      </div>

      <div style={s.center}>
        {state === 'idle' && (
          <>
            <div style={{ color: '#94b8d8', fontSize: 15, textAlign: 'center', marginBottom: 48 }}>
              Tap the mic and narrate your inspection findings in Hindi or English
            </div>
            <button style={s.recBtn} onClick={start}>🎙️</button>
            <div style={{ color: '#64748b', fontSize: 13, marginTop: 20 }}>Tap to start recording</div>
          </>
        )}

        {state === 'recording' && (
          <>
            <div style={s.timer}>{formatTime(durationSeconds)}</div>
            <div style={s.hint}>{TIPS[tipIndex]}</div>
            <div style={s.wave}>
              {waveHeights.map((h, i) => (
                <div key={i} style={{
                  width: 4, height: h, background: '#ef4444',
                  borderRadius: 2, transition: 'height 0.2s',
                }} />
              ))}
            </div>
            <button style={s.stopBtn} onClick={stop}>⏹</button>
            <div style={{ color: '#94b8d8', fontSize: 13, marginTop: 20 }}>Tap to stop</div>
          </>
        )}

        {state === 'stopped' && (
          <>
            <div style={{ color: '#22c55e', fontSize: 48, marginBottom: 8 }}>✅</div>
            <div style={{ color: '#fff', fontSize: 20, fontWeight: 700, marginBottom: 4 }}>
              Recording complete
            </div>
            <div style={{ color: '#94b8d8', fontSize: 14, marginBottom: 8 }}>
              Duration: {formatTime(durationSeconds)}
            </div>
            <button style={{ ...s.submitBtn, opacity: uploading ? 0.7 : 1 }}
                    onClick={handleSubmit} disabled={uploading}>
              {uploading ? 'Uploading & processing…' : 'Submit Inspection'}
            </button>
            <button style={s.rerecord} onClick={reset}>Re-record</button>
          </>
        )}
      </div>
    </div>
  )
}
