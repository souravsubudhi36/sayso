import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useOfflineSync } from './hooks/useOfflineSync'
import Login from './screens/Login'
import JobList from './screens/JobList'
import VoiceCapture from './screens/VoiceCapture'
import Review from './screens/Review'
import Success from './screens/Success'

function PrivateRoute({ children }: { children: React.ReactNode }) {
  return localStorage.getItem('access_token') ? <>{children}</> : <Navigate to="/login" replace />
}

export default function App() {
  useOfflineSync()
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/jobs" element={<PrivateRoute><JobList /></PrivateRoute>} />
        <Route path="/capture/:jobId" element={<PrivateRoute><VoiceCapture /></PrivateRoute>} />
        <Route path="/review/:captureId" element={<PrivateRoute><Review /></PrivateRoute>} />
        <Route path="/success" element={<PrivateRoute><Success /></PrivateRoute>} />
        <Route path="*" element={<Navigate to="/jobs" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
