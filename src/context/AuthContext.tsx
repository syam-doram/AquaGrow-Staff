import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api, { getToken, setToken, clearToken } from '../services/api';
import type { ErpOtpChallenge } from '../components/FirebaseOtpPanel';
import { remainingSessionMs, updateSessionExpiry, useErpIdleWarning } from '../services/erpSession';

export interface StaffUser {
  _id: string;
  name: string;
  email: string;
  role: string;
  tenantId?: string;
  active: boolean;
  permissions?: string[];
}

interface AuthContextValue {
  user: StaffUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<ErpOtpChallenge | null>;
  verifyOtp: (challengeId: string, firebaseToken: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null, loading: true,
  login: async () => null, verifyOtp: async () => {}, logout: () => {},
});

export const useAuth = () => useContext(AuthContext);

// Role helpers
export const canStock   = (role: string) => ['stock_staff', 'shop_manager', 'owner', 'inventory_admin', 'operations_admin'].includes(role);
export const canBill    = (role: string) => ['billing_staff', 'shop_manager', 'owner', 'sales_admin', 'operations_admin'].includes(role);
export const canClose   = (role: string) => ['shop_manager', 'owner', 'operations_admin'].includes(role);
export const isManager  = (role: string) => ['shop_manager', 'owner', 'operations_admin', 'inventory_admin', 'sales_admin'].includes(role);

const FALLBACK_STAFF_PERMS: Record<string, string[]> = {
  owner: ['harvests:view', 'harvests:create', 'harvests:update', 'harvests:submit', 'harvests:assign', 'harvests:review', 'harvests:approve', 'harvests:cancel', 'buyer_payments:view', 'buyer_payments:create', 'buyer_payments:verify', 'buyer_payments:reject', 'buyer_payments:allocate', 'buyer_payments:reverse', 'farmers:advances:request', 'farmers:advances:approve', 'farmers:advances:reverse', 'sales:return:request', 'sales:return:approve'],
  super_admin: ['harvests:view', 'harvests:create', 'harvests:update', 'harvests:submit', 'harvests:assign', 'harvests:review', 'harvests:approve', 'harvests:cancel', 'buyer_payments:view', 'buyer_payments:create', 'buyer_payments:verify', 'buyer_payments:reject', 'buyer_payments:allocate', 'buyer_payments:reverse', 'farmers:advances:request', 'farmers:advances:approve', 'farmers:advances:reverse', 'sales:return:request', 'sales:return:approve'],
  operations_admin: ['harvests:view', 'harvests:create', 'harvests:update', 'harvests:submit', 'harvests:assign', 'harvests:review', 'harvests:approve', 'harvests:cancel', 'buyer_payments:view', 'buyer_payments:create', 'farmers:advances:request', 'sales:return:request'],
  shop_manager: ['harvests:view', 'harvests:create', 'harvests:update', 'harvests:submit', 'harvests:assign', 'buyer_payments:view', 'buyer_payments:create', 'farmers:advances:request', 'sales:return:request'],
  sales_admin: ['harvests:view', 'harvests:review', 'buyer_payments:view', 'buyer_payments:create', 'farmers:advances:request', 'sales:return:request'],
  inventory_admin: ['harvests:view', 'harvests:review', 'buyer_payments:view'],
  finance_admin: ['harvests:view', 'harvests:review', 'buyer_payments:view', 'buyer_payments:create', 'buyer_payments:verify', 'buyer_payments:reject', 'buyer_payments:allocate', 'buyer_payments:reverse', 'farmers:advances:request', 'farmers:advances:approve', 'farmers:advances:reverse', 'sales:return:request', 'sales:return:approve'],
  billing_staff: ['harvests:view', 'buyer_payments:view', 'buyer_payments:create', 'farmers:advances:request', 'sales:return:request'],
  stock_staff: ['harvests:view'],
};

export const hasStaffPermission = (user: StaffUser | null | undefined, perm: string): boolean => {
  if (!user) return false;
  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    return user.permissions.includes(perm);
  }
  return (FALLBACK_STAFF_PERMS[user.role] || []).includes(perm);
};

export const canOperateHarvests = (user: StaffUser | null | undefined): boolean =>
  Boolean(user && (isManager(user.role) || hasStaffPermission(user, 'harvests:create') || hasStaffPermission(user, 'harvests:update') || hasStaffPermission(user, 'harvests:view')));

export const canAccessBuyerPayments = (user: StaffUser | null | undefined): boolean =>
  Boolean(user && (isManager(user.role) || hasStaffPermission(user, 'buyer_payments:view') || hasStaffPermission(user, 'buyer_payments:create')));

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<StaffUser | null>(null);
  const [loading, setLoading] = useState(true);

  // On mount, validate token by fetching /staff/me
  const fetchMe = useCallback(async () => {
    const left = remainingSessionMs();
    if (!getToken() || (left !== null && left <= 0)) { clearToken(); setLoading(false); return; }
    try {
      const { data } = await api.get<StaffUser>('/staff/me');
      if (!data.active) { clearToken(); setUser(null); }
      else setUser(data);
    } catch {
      clearToken(); setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchMe(); }, [fetchMe]);

  const acceptLogin = (data: any) => {
    if (!data?.access_token || !data?.user?.active) throw new Error('No valid staff session received.');
    clearToken(); setToken(data.access_token); updateSessionExpiry(data.session_expires_at);
    setUser(data.user);
  };
  const login = async (email: string, password: string): Promise<ErpOtpChallenge | null> => {
    const { data } = await api.post('/staff/login', { email, password });
    if (data?.otp_required) return data as ErpOtpChallenge;
    acceptLogin(data); return null;
  };
  const verifyOtp = async (challengeId: string, firebaseToken: string) => {
    const { data } = await api.post('/auth/erp/verify-otp', { challenge_id: challengeId, firebase_token: firebaseToken });
    acceptLogin(data);
  };
  const expire = useCallback(() => { clearToken(); setUser(null); }, []);
  const logout = useCallback(() => {
    void api.post('/auth/logout', {}).catch(() => {}).finally(expire);
  }, [expire]);
  useEffect(() => {
    const sync = () => { if (!getToken()) setUser(null); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  const remaining = useErpIdleWarning(Boolean(user), expire);
  const [continueError, setContinueError] = useState('');
  const renew = async () => {
    try { await api.get('/auth/erp/session', { headers: { 'X-ERP-Activity': '1' } }); setContinueError(''); }
    catch { setContinueError('Could not extend session. Sign in again if it expires.'); }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, verifyOtp, logout }}>
      {children}
      {user && remaining !== null && <div role="alert" className="fixed bottom-4 right-4 z-[9999] max-w-sm rounded-xl bg-amber-950 p-4 text-white shadow-xl">
        <p>Session expires in {Math.max(0, Math.ceil(remaining / 60000))} minute(s). Save your work.</p>
        {continueError && <p className="text-xs">{continueError}</p>}
        <button onClick={renew} className="mt-2 mr-3 rounded bg-amber-600 px-3 py-2 font-semibold">Continue session</button>
        <button onClick={logout} className="underline">Sign out</button>
      </div>}
    </AuthContext.Provider>
  );
};
