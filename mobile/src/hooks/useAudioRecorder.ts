import { useRef, useState, useCallback } from 'react'

export type RecorderState = 'idle' | 'recording' | 'stopped'

export function useAudioRecorder() {
  const [state, setState] = useState<RecorderState>('idle')
  const [blob, setBlob] = useState<Blob | null>(null)
  const [durationSeconds, setDurationSeconds] = useState(0)

  const mediaRecorder = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])
  const startTime = useRef<number>(0)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  const start = useCallback(async () => {
    chunks.current = []
    setBlob(null)
    setDurationSeconds(0)

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const mr = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' })

    mr.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.current.push(e.data)
    }

    mr.onstop = () => {
      const result = new Blob(chunks.current, { type: 'audio/webm' })
      setBlob(result)
      stream.getTracks().forEach((t) => t.stop())
      if (timer.current) clearInterval(timer.current)
      setDurationSeconds(Math.round((Date.now() - startTime.current) / 1000))
    }

    mr.start(250) // collect every 250ms for offline chunking
    mediaRecorder.current = mr
    startTime.current = Date.now()
    setState('recording')

    timer.current = setInterval(() => {
      setDurationSeconds(Math.round((Date.now() - startTime.current) / 1000))
    }, 1000)
  }, [])

  const stop = useCallback(() => {
    mediaRecorder.current?.stop()
    setState('stopped')
  }, [])

  const reset = useCallback(() => {
    mediaRecorder.current?.stop()
    setBlob(null)
    setDurationSeconds(0)
    setState('idle')
  }, [])

  return { state, blob, durationSeconds, start, stop, reset }
}
