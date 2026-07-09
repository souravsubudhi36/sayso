import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import DashLogin from './pages/DashLogin'
import Overview from './pages/Overview'
import JobDetail from './pages/JobDetail'
import AssetHistory from './pages/AssetHistory'

function PrivateRoute({ children }: { children: React.ReactNode }) {
  return localStorage.getItem('access_token') ? <>{children}</> : <Navigate to="/login" replace />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<DashLogin />} />
        <Route path="/overview" element={<PrivateRoute><Overview /></PrivateRoute>} />
        <Route path="/job/:captureId" element={<PrivateRoute><JobDetail /></PrivateRoute>} />
        <Route path="/asset/:assetId/history" element={<PrivateRoute><AssetHistory /></PrivateRoute>} />
        <Route path="*" element={<Navigate to="/overview" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
