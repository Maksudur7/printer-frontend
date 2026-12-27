import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { User } from '@/lib/types';

interface AuthState {
  user: User | null;
  isApproved: boolean;

  setAuth: (user: User) => void;
  setApproved: (status: boolean) => void;
  logout: () => void;
}

/**
 * Who is signed in, for drawing the screens. The token itself is in an
 * HttpOnly cookie that only the server can read, set or clear.
 */
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      isApproved: false,

      setAuth: (user) =>
        set({
          user,
          isApproved: user.role === 'SUPER_ADMIN' ? true : Boolean(user.isApproved),
        }),

      setApproved: (isApproved) => set({ isApproved }),

      logout: () => set({ user: null, isApproved: false }),
    }),
    {
      name: 'printer-auth-store',
      version: 1,
      // Older versions kept the token here and in a script-readable
      // cookie: drop both and sign in again.
      migrate: () => {
        if (typeof document !== 'undefined') {
          document.cookie = 'print_auth_token=; path=/; max-age=0; SameSite=Lax';
        }
        return { user: null, isApproved: false } as AuthState;
      },
    }
  )
);
