import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000, // 1 minute fresh cache
        gcTime: 10 * 60 * 1000, // 10 minutes cache retention
        refetchOnWindowFocus: true, // Auto resync when returning to tab
        refetchOnReconnect: true, // Auto resync when network returns
        retry: (failureCount, error: any) => {
          // Never retry unauthorized or forbidden requests
          const msg = error?.message?.toLowerCase?.() || "";
          if (msg.includes("unauthorized") || msg.includes("forbidden") || msg.includes("jwt") || msg.includes("401") || msg.includes("403")) {
            return false;
          }
          return failureCount < 2;
        },
        retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 10000),
      },
      mutations: {
        retry: false, // Don't blindly retry mutations to avoid duplicate writes
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 30 * 1000,
  });

  return router;
};
