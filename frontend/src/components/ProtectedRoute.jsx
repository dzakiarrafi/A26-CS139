import { Loader2 } from 'lucide-react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/useAuth';

export default function ProtectedRoute() {
  const { isAuthenticated, checking } = useAuth();
  const location = useLocation();

  if (checking) {
    return (
      <div className="min-h-screen bg-soft-green flex flex-col items-center justify-center gap-3 text-forest px-4">
        <Loader2 className="w-7 h-7 animate-spin text-forest" />
        <p className="text-sm font-medium text-muted">Memverifikasi sesi staf...</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
