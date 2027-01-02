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
  verifyOtp: (challengeId: string, proof: string, method?: 'sms' | 'email') => Promise<void>;
  sendEmailOtp: (challengeId: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue>({
  user: null, loading: true,
  login: async () => null, verifyOtp: async () => {}, sendEmailOtp: async () => {}, logout: () => {},
});

export const useAuth = () => useContext(AuthContext);

export { hasStaffPermission } from '../utils/staffAccess';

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
  const sendEmailOtp = async (challengeId: string) => { await api.post('/auth/erp/send-email-otp', { challenge_id: challengeId }); };
  const verifyOtp = async (challengeId: string, proof: string, method: 'sms' | 'email' = 'sms') => {
    const { data } = await api.post('/auth/erp/verify-otp', { challenge_id: challengeId,
      ...(method === 'email' ? { method, email_code: proof } : { firebase_token: proof }) });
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
    <AuthContext.Provider value={{ user, loading, login, verifyOtp, sendEmailOtp, logout }}>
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
