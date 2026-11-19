import { create } from 'zustand';

interface JobStore {
  currentToken: string | null;
  currentJobId: string | null;
  customerPhone: string | null;
  customerName: string | null;
  recentTokens: string[];

  setCurrentJob: (token: string, jobId: string) => void;
  setCustomerPhone: (phone: string) => void;
  setCustomerName: (name: string) => void;
  addRecentToken: (token: string) => void;
  clearJob: () => void;
}

export const useJobStore = create<JobStore>((set) => ({
  currentToken: null,
  currentJobId: null,
  customerPhone: null,
  customerName: null,
  recentTokens: [],

  setCurrentJob: (token, jobId) => {
    set((state) => {
      const tokens = [token, ...state.recentTokens.filter((t) => t !== token)].slice(0, 10);
      return {
        currentToken: token,
        currentJobId: jobId,
        recentTokens: tokens,
      };
    });
  },

  setCustomerPhone: (phone) => set({ customerPhone: phone }),
  setCustomerName: (name) => set({ customerName: name }),

  addRecentToken: (token) => {
    set((state) => ({
      recentTokens: [token, ...state.recentTokens.filter((t) => t !== token)].slice(0, 10),
    }));
  },

  clearJob: () => set({ currentToken: null, currentJobId: null }),
}));
