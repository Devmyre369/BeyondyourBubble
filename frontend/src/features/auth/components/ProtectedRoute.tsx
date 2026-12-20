import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'

export default function ProtectedRoute() {
  const { isAuthenticated, authReady } = useAuth()

  // Wait until the stored session has been checked.
  if (!authReady) {
    return null
  }

  // Redirect only after authentication restoration finishes.
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  return <Outlet />
}