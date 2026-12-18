import { apiClient } from './apiClient';
import { useAuthStore } from '@/store/useAuthStore';

/**
 * Server logout first (POST /v1/auth/logout revokes every session for
 * this user), then always clear the local token/cookie — even if the
 * backend is unreachable or the token was already revoked, the admin
 * must end up logged out on this device. Short timeout so a dead
 * backend never traps the user on the logout button.
 */
export async function logoutFromServer(): Promise<void> {
  try {
    await apiClient.post('/v1/auth/logout', {}, { timeout: 5000 });
  } catch {
    // Already-revoked token or offline: local clear below still applies.
  } finally {
    useAuthStore.getState().logout();
  }
}
