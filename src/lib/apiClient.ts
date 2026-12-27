import axios from 'axios';
import { useAuthStore } from '@/store/useAuthStore';
import { env } from './env';
import { orderKeyFor, rememberOrderKey } from './orderKeys';
import { localServerMessage } from './serverMessages';

const apiClient = axios.create({
  baseURL: env.API_URL,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

const onAdminPage = () =>
  typeof window !== 'undefined' && window.location.pathname.startsWith('/admin');

apiClient.interceptors.request.use((config) => {
  // Admin sign-in is an HttpOnly cookie on this site, so admin pages go
  // through the same-origin proxy even when customers call the backend
  // directly. The extra header proves the request came from this app.
  if (onAdminPage()) {
    config.baseURL = '/api';
    config.headers['X-Requested-With'] = 'smartprint';
  }
  const key = orderKeyFor(config.url, config.data);
  if (key) config.headers['X-Order-Key'] = key;
  return config;
});

// One redirect per page load: parallel requests failing with 401
// after a revocation must not stack navigations.
let redirectingToLogin = false;

apiClient.interceptors.response.use(
  (response) => {
    rememberOrderKey(response.data);
    return response;
  },
  (error) => {
    // A 401 on an admin page means the session expired or was revoked.
    // Customer pages also get 401 (phone search without OTP, someone
    // else's order) and that must not sign an admin out. Auth endpoints
    // are excluded: a wrong current password is not a lost session.
    const url = String(error.config?.url ?? '');
    const isAuthEndpoint =
      /\/v1\/auth\/(login|logout|change-password|forgot-password|reset-password)/.test(url);
    if (error.response?.status === 401 && onAdminPage() && !isAuthEndpoint &&
        useAuthStore.getState().user) {
      useAuthStore.getState().logout();
      // Redirect to login, keeping the target so login returns here.
      const { pathname, search } = window.location;
      const onAuthPage =
        pathname.startsWith('/admin/login') ||
        pathname.startsWith('/admin/register') ||
        pathname.startsWith('/admin/reset-password');
      if (!redirectingToLogin && !onAuthPage) {
        redirectingToLogin = true;
        window.location.replace(
          `/admin/login?redirect=${encodeURIComponent(pathname + search)}`,
        );
      }
    }

    const raw = error.response?.data?.message;
    const serverMessage = Array.isArray(raw) ? raw.join(' ') : raw;
    // Bengali-first UI: never surface raw axios English ("Network
    // Error", "timeout of 30000ms exceeded") to customers. Known server
    // refusals are translated; others pass through unchanged (callers
    // pattern-match some, e.g. SMS-not-configured in OtpVerify).
    const message =
      (serverMessage && localServerMessage(String(serverMessage))) ||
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
