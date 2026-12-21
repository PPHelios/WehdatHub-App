import { infiniteQueryOptions, queryOptions, type QueryClient } from '@tanstack/react-query';
import { api } from './api';

/** The shared queries, defined once: key, fetcher (cancellable), staleTime. Pass `enabled` where the caller needs it. */
export const meOptions = (enabled = true) => queryOptions({ queryKey: ['me'], queryFn: ({ signal }) => api.me(signal), staleTime: 5 * 60_000, enabled });
export const teamOptions = (enabled = true) => queryOptions({ queryKey: ['team'], queryFn: ({ signal }) => api.team(signal), enabled });
export const usageOptions = (enabled = true) => queryOptions({ queryKey: ['usage'], queryFn: ({ signal }) => api.usage(signal), staleTime: 60_000, enabled });
export const configOptions = queryOptions({ queryKey: ['config'], queryFn: ({ signal }) => api.config(signal), staleTime: 5 * 60_000 });
export const unitReportsOptions = (enabled = true) => infiniteQueryOptions({
  queryKey: ['unitReports'], enabled, initialPageParam: 0,
  queryFn: ({ pageParam }) => api.unitReports(pageParam),
  getNextPageParam: (last, pages) => {
    const loaded = pages.reduce((n, p) => n + p.items.length, 0);
    return last.items.length && loaded < last.total ? loaded : undefined;
  },
});

/** After a role change nothing read for the old role stays on screen: every query but `me` is emptied, and open ones load again. */
export const resetForRole = (client: QueryClient) => client.resetQueries({ predicate: (q) => q.queryKey[0] !== 'me' });
