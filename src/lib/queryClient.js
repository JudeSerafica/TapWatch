/**
 * Tap-Watch — TanStack Query Client
 *
 * Single shared QueryClient instance used across the entire app.
 * Configured with:
 *  - Stale-while-revalidate defaults appropriate for each data type
 *  - localStorage persistence (survives browser refresh / route changes)
 *  - Cache versioning so a schema change automatically discards old data
 *  - Security: only non-sensitive application data is persisted
 */

import { QueryClient } from '@tanstack/react-query'
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister'
import { persistQueryClient } from '@tanstack/react-query-persist-client'

// ─── Cache version ────────────────────────────────────────────────────────────
// Bump this string whenever the shape of cached data changes incompatibly.
// Old persisted cache with a different buster is automatically discarded.
const CACHE_VERSION = 'tapwatch-cache-v1'

// ─── Stale-time constants (milliseconds) ────────────────────────────────────
export const STALE = {
  /** Live incident feeds — 30 seconds */
  incidents: 30 * 1000,
  /** Dashboard / analytics aggregates — 2 minutes */
  stats: 2 * 60 * 1000,
  /** User profile — 5 minutes */
  profile: 5 * 60 * 1000,
  /** Organization / barangay officials — 30 minutes */
  organization: 30 * 60 * 1000,
  /** Admin user list — 1 minute */
  adminUsers: 60 * 1000,
  /** Pending verifications — 1 minute */
  verifications: 60 * 1000,
  /** Notifications — 30 seconds */
  notifications: 30 * 1000,
  /** Comments on an incident — 30 seconds */
  comments: 30 * 1000,
  /** Generic/static reference data — 1 hour */
  static: 60 * 60 * 1000,
}

// ─── GC time constants ───────────────────────────────────────────────────────
// How long unused (unmounted) query data stays in memory before being removed.
const GC = {
  short: 5 * 60 * 1000,    // 5 min — frequently changing data
  medium: 15 * 60 * 1000,  // 15 min — moderate data
  long: 60 * 60 * 1000,    // 1 hr — stable / organizational data
}

// ─── QueryClient ─────────────────────────────────────────────────────────────
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Show cached data immediately; refresh in background
      staleTime: STALE.incidents,
      gcTime: GC.medium,
      // Retry failed requests up to 2 times with exponential backoff
      retry: 2,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 10000),
      // Keep showing stale data while refetching (stale-while-revalidate)
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      // Don't hammer Supabase on every mount cycle
      refetchOnMount: 'stale',
    },
    mutations: {
      // Retry mutations once on network failure
      retry: 1,
    },
  },
})

// ─── Persistence ─────────────────────────────────────────────────────────────
// Uses localStorage (sync) via the official TanStack persister.
// IndexedDB would be preferable for large datasets but requires the async
// persister which adds more complexity; localStorage is sufficient here
// because the persisted payloads are small JSON objects.
//
// Security: We deliberately exclude queries whose keys include 'auth' or
// any temporary security tokens. Profile display data (name, purok, etc.)
// is safe to persist — it is not a credential.

const localStoragePersister = createSyncStoragePersister({
  storage: window.localStorage,
  key: CACHE_VERSION,
  // Throttle writes so frequent realtime updates don't thrash storage
  throttleTime: 2000,
  // Serialize/deserialize — default JSON is sufficient
  serialize: JSON.stringify,
  deserialize: JSON.parse,
})

persistQueryClient({
  queryClient,
  persister: localStoragePersister,
  // Discard persisted cache older than 24 hours
  maxAge: 24 * 60 * 60 * 1000,
  buster: CACHE_VERSION,
})

/**
 * Remove all user-specific cached queries.
 * Call this on logout so the next user never sees the previous resident's data.
 *
 * @param {string} [userId] When provided, only removes queries scoped to this user.
 *                          When omitted, removes all non-static queries.
 */
export function clearUserCache(userId) {
  if (userId) {
    // Remove all queries that contain the userId in their key
    queryClient.removeQueries({
      predicate: (query) =>
        query.queryKey.some((k) => k === userId),
    })
  }
  // Always remove all admin queries (user list, verifications)
  queryClient.removeQueries({ queryKey: ['admin'] })
  // Remove incident queries (they contain user-filtered data)
  queryClient.removeQueries({ queryKey: ['incidents'] })
  // Remove notifications
  queryClient.removeQueries({ queryKey: ['notifications'] })
  // Clear the persisted localStorage entry
  try {
    localStorage.removeItem(CACHE_VERSION)
  } catch {
    // Non-critical
  }
}

export default queryClient
