import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import LandingPage   from './pages/LandingPage'
import LoginPage     from './pages/LoginPage'
import Dashboard     from './pages/Dashboard'
import MapPage       from './pages/MapPage'
import ScansPage     from './pages/ScansPage'
import SensorsPage   from './pages/SensorsPage'
import TicketsPage   from './pages/TicketsPage'
import SchedulesPage from './pages/SchedulesPage'

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { authed } = useAuth()
  return authed ? <>{children}</> : <Navigate to="/login" replace />
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/"           element={<LandingPage />} />
      <Route path="/login"      element={<LoginPage />} />
      <Route path="/dashboard"  element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
      <Route path="/map"        element={<ProtectedRoute><MapPage /></ProtectedRoute>} />
      <Route path="/scans"      element={<ProtectedRoute><ScansPage /></ProtectedRoute>} />
      <Route path="/operations" element={<ProtectedRoute><SensorsPage /></ProtectedRoute>} />
      <Route path="/tickets"    element={<ProtectedRoute><TicketsPage /></ProtectedRoute>} />
      <Route path="/schedules"  element={<ProtectedRoute><SchedulesPage /></ProtectedRoute>} />
      <Route path="*"           element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
