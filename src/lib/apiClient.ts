import axios from 'axios';
import { useAuthStore } from '@/store/useAuthStore';
import { env } from './env';

const apiClient = axios.create({
  baseURL: env.API_URL,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

// Request interceptor for auth token
apiClient.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // Only an authenticated request failing with 401 means the admin
    // session expired. Public endpoints also return 401 (e.g. phone
    // search without OTP) and must not log an admin out.
    const hadAuth = Boolean(error.config?.headers?.Authorization);
    if (error.response?.status === 401 && hadAuth) {
      useAuthStore.getState().logout();
    }

    const raw = error.response?.data?.message;
    const message =
      (Array.isArray(raw) ? raw.join(' ') : raw) ||
      error.message ||
      'An unexpected error occurred';
    const err = new Error(message) as Error & { status?: number };
    err.status = error.response?.status;
    return Promise.reject(err);
  }
);

export { apiClient };
