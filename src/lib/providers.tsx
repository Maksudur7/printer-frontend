'use client';

import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@/components/feedback/Toaster';
import { toast } from './toast';
import { useEffect, useState } from 'react';
import { installGlobalErrorHandlers } from './analytics';

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        // Every failed save/delete shows one consistent toast unless the
        // mutation opts out with meta: { silent: true }.
        mutationCache: new MutationCache({
          onError: (err, _v, _c, mutation) => {
            if (!mutation.meta?.silent) toast.error(err);
          },
        }),
        defaultOptions: {
          // Cached data shows instantly when returning to a page; it is
          // refreshed in the background after 30s.
          queries: { staleTime: 30_000, gcTime: 10 * 60_000, retry: 1, refetchOnWindowFocus: false },
        },
      })
  );

  // No-op unless NEXT_PUBLIC_ERROR_ENDPOINT is set.
  useEffect(() => {
    installGlobalErrorHandlers();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <Toaster />
    </QueryClientProvider>
  );
}
