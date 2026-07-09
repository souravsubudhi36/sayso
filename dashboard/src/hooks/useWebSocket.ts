import { useEffect, useRef, useCallback } from 'react'

export interface WSEvent {
  type: string
  capture_id?: string
  job_id?: string
  confidence?: number
  lift_status?: string
}

export function useWebSocket(onEvent: (e: WSEvent) => void) {
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectTimer = useRef<ReturnType<typeof setTimeout>>()

  const connect = useCallback(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'
    const ws = new WebSocket(`${protocol}://${window.location.host}/ws/dashboard/ws`)

    ws.onmessage = (e) => {
      try { onEvent(JSON.parse(e.data)) } catch { /* ignore malformed */ }
    }

    ws.onclose = () => {
      reconnectTimer.current = setTimeout(connect, 3000)
    }

    ws.onopen = () => {
      const ping = setInterval(() => ws.readyState === 1 && ws.send('ping'), 25000)
      ws.addEventListener('close', () => clearInterval(ping))
    }

    wsRef.current = ws
  }, [onEvent])

  useEffect(() => {
    connect()
    return () => {
      clearTimeout(reconnectTimer.current)
      wsRef.current?.close()
    }
  }, [connect])
}
