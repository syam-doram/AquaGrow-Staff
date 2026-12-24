import React from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Loader2 } from 'lucide-react';
import { canAccessStaffPage } from '../utils/staffAccess';
import { useStaffI18n } from '../i18n/staffLabels';

const ProtectedRoute: React.FC = () => {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  const { lang } = useStaffI18n();

  if (loading) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <Loader2 size={28} className="animate-spin text-emerald-400" />
      </div>
    );
  }

  if (!user) return <Navigate to="/login" replace />;
  if (!user.active) {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-4">
        <div className="text-center">
          <p className="text-red-400 font-semibold text-lg">Account Deactivated</p>
          <p className="text-zinc-500 text-sm mt-1">Contact your manager to restore access.</p>
        </div>
      </div>
    );
  }

  if (!canAccessStaffPage(user, pathname)) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center max-w-sm">
          <p className="font-semibold text-lg">{lang === 'te' ? 'ఈ పేజీకి అనుమతి లేదు' : 'Page access denied'}</p>
          <p className="text-sm mt-2">{lang === 'te' ? 'మీకు అవసరమైన అనుమతి కోసం అడ్మిన్‌ను సంప్రదించండి.' : 'Contact your admin for the required permissions.'}</p>
          <Link to="/" className="inline-block mt-4 rounded-xl bg-emerald-600 px-4 py-2 text-white">{lang === 'te' ? 'డ్యాష్‌బోర్డ్' : 'Back to dashboard'}</Link>
        </div>
      </div>
    );
  }
  return <Outlet />;
};

export default ProtectedRoute;
