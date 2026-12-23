import axios from 'axios';
import { normalizeRelativeApiPath, resolveApiBaseUrl } from './apiConfig';
import { clearSessionExpiry, sessionActivityHeaders, updateSessionExpiry } from './erpSession';

export { normalizeRelativeApiPath, resolveApiBaseUrl };

export const API_BASE_URL = resolveApiBaseUrl({
  VITE_API_BASE_URL: (import.meta as any).env?.VITE_API_BASE_URL,
  VITE_APP_ENV: (import.meta as any).env?.VITE_APP_ENV,
  MODE: (import.meta as any).env?.MODE,
  hostname: typeof window !== 'undefined' ? window.location.hostname : undefined,
});

export const TOKEN_KEY = 'aquagrow_staff_token';

export const getToken = (): string | null => localStorage.getItem(TOKEN_KEY);
export const setToken = (t: string)       => localStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => { localStorage.removeItem(TOKEN_KEY); clearSessionExpiry(); };

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
});

// Attach token automatically and guard against duplicate /api/api/ prefixes
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`;
    for (const [key, value] of Object.entries(sessionActivityHeaders())) config.headers[key] = value;
  }
  if (config.url) {
    config.url = normalizeRelativeApiPath(config.url, config.baseURL || API_BASE_URL);
  }
  return config;
});

// Clear token only on 401 (expired/invalid auth), not on 403 RBAC denials
api.interceptors.response.use(
  (res) => {
    if (getToken() && res.config.headers?.Authorization === `Bearer ${getToken()}`) updateSessionExpiry(res.headers?.['x-erp-session-expires-at']);
    return res;
  },
  (err) => {
    const status = err.response?.status;
    const url = err.config?.url ?? '';
    const isAuthEndpoint = url.includes('/staff/login') || url.includes('/staff/me') || url.includes('/auth/erp/verify-otp');
    if (status === 401 && !isAuthEndpoint && getToken() && err.config?.headers?.Authorization === `Bearer ${getToken()}`) {
      clearToken();
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(err);
  }
);

export default api;
