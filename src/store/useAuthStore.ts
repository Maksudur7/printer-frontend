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
          document.cookie = `print_auth_token=${token}; path=/; max-age=${7*24*60*60}; SameSite=Lax; Secure`;
        }
        set({ 
          user, 
          token, 
          isApproved: user.role === 'ADMIN' ? (user as any).isApproved : true 
        });
      },
      
      setApproved: (isApproved) => set({ isApproved }),
      
      logout: () => {
        // Clear the auth cookie
        if (typeof document !== 'undefined') {
          document.cookie = 'print_auth_token=; path=/; max-age=0; SameSite=Lax; Secure';
        }
        set({ user: null, token: null, isApproved: false });
      },
    }),
    {
      name: 'printer-auth-store',
    }
  )
);
