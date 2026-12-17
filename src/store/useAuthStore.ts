import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { User } from '@/lib/types';

interface AuthState {
  user: User | null;
  token: string | null;
  isApproved: boolean;
  
  setAuth: (user: User, token: string) => void;
  setApproved: (status: boolean) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      isApproved: false,

      setAuth: (user, token) => {
        // Set HTTP cookie for Next.js Edge Middleware
        if (typeof document !== 'undefined') {
          // Secure only on https: a Secure cookie is dropped on plain-http
          // LAN deployments, which would bounce admins to login forever.
          const secure = window.location.protocol === 'https:' ? '; Secure' : '';
          document.cookie = `print_auth_token=${encodeURIComponent(token)}; path=/; max-age=${7*24*60*60}; SameSite=Lax${secure}`;
        }
        set({ 
          user, 
          token, 
          isApproved: user.role === 'SUPER_ADMIN' ? true : Boolean(user.isApproved)
        });
      },
      
      setApproved: (isApproved) => set({ isApproved }),
      
      logout: () => {
        // Clear the auth cookie
        if (typeof document !== 'undefined') {
          const secure = window.location.protocol === 'https:' ? '; Secure' : '';
          document.cookie = `print_auth_token=; path=/; max-age=0; SameSite=Lax${secure}`;
        }
        set({ user: null, token: null, isApproved: false });
      },
    }),
    {
      name: 'printer-auth-store',
    }
  )
);
