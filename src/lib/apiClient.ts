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

// One redirect per page load: parallel requests failing with 401
// after a revocation must not stack navigations.
let redirectingToLogin = false;

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // Only an authenticated request failing with 401 means the admin
    // session expired / was revoked. Public endpoints also return 401
    // (e.g. phone search without OTP) and must not log an admin out.
    // Auth endpoints are excluded: a wrong current password on
    // change-password (or a stale token riding along on login) is not
    // a session revocation and must not kick the admin out mid-form.
    const hadAuth = Boolean(error.config?.headers?.Authorization);
    const url = String(error.config?.url ?? '');
    const isAuthEndpoint =
      /\/v1\/auth\/(login|logout|change-password|forgot-password|reset-password)/.test(url);
    if (error.response?.status === 401 && hadAuth && !isAuthEndpoint) {
      useAuthStore.getState().logout();
      // Clean redirect to login from admin pages (keeping the target
      // so login returns here); customer pages just drop the stale
      // admin token silently.
      if (typeof window !== 'undefined' && !redirectingToLogin) {
        const { pathname, search } = window.location;
        const onAuthPage =
          pathname.startsWith('/admin/login') ||
          pathname.startsWith('/admin/register') ||
          pathname.startsWith('/admin/reset-password');
        if (pathname.startsWith('/admin') && !onAuthPage) {
          redirectingToLogin = true;
          window.location.replace(
            `/admin/login?redirect=${encodeURIComponent(pathname + search)}`,
          );
        }
      }
    }

    const raw = error.response?.data?.message;
    const serverMessage = Array.isArray(raw) ? raw.join(' ') : raw;
    // Bengali-first UI: never surface raw axios English ("Network
    // Error", "timeout of 30000ms exceeded") to customers. Server
    // messages pass through unchanged (callers pattern-match some,
    // e.g. SMS-not-configured in OtpVerify).
    const message =
      serverMessage ||
      (error.code === 'ECONNABORTED'
        ? 'সংযোগে বেশি সময় লাগছে। ইন্টারনেট দেখে আবার চেষ্টা করুন — টাকা দিয়ে থাকলে আবার দেবেন না।'
        : !error.response
          ? 'ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না। সংযোগ দেখে আবার চেষ্টা করুন — টাকা দিয়ে থাকলে আবার দেবেন না।'
          : 'কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন, বা দোকানের সহায়তা নিন।');
    const err = new Error(message) as Error & { status?: number };
    err.status = error.response?.status;
    return Promise.reject(err);
  }
);

export { apiClient };
