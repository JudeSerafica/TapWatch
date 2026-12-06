/**
 * Tap-Watch — Incident Hooks
 *
 * All incident-related useQuery / useMutation hooks.
 *
 * REALTIME ARCHITECTURE
 * ─────────────────────
 * The Supabase Realtime subscription lives as a **module-level singleton**.
 * This means exactly ONE channel is ever open regardless of how many
 * components call `useIncidents()` simultaneously. Previous architecture
 * created one subscription per component, which caused:
 *   - "cannot add postgres_changes callbacks after subscribe()" errors
 *   - ErrorBoundary-triggered remount loops on IncidentMap / Dashboard
 *
 * The singleton subscribes lazily on first `useIncidents()` call and
 * unsubscribes when the last observer goes away via a ref-count.
 */

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { queryKeys, incidentMutationKeys } from '../lib/queryKeys'
import { STALE, queryClient as globalQueryClient } from '../lib/queryClient'
import {
  getIncidents,
  getIncidentById,
  createIncident,
  updateIncident,
  updateIncidentStatus,
  deleteIncident,
  subscribeToIncidents,
  getComments,
  addComment,
} from '../lib/database'

// ─── Module-level "seen" set ─────────────────────────────────────────────────
// Persists across component mount/unmount cycles.
// Populated on first data load so we never alarm for already-existing incidents.
// Only IDs that arrive AFTER the set was first populated trigger alarms.
const _seenIncidentIds = new Set()
let _seenInitialised = false  // true once we've done the first "silence all existing" pass

/**
 * Record all currently-known incident IDs as "already seen" so that
 * navigating to a page does not re-trigger alarms for existing data.
 * Call this whenever the full incident list is first loaded from cache/network.
 */
export function markAllIncidentsSeen(incidents = []) {
  incidents.forEach((i) => _seenIncidentIds.add(i.id))
  _seenInitialised = true
}

/**
 * Returns true if this incident ID is genuinely new (arrived via realtime)
 * and marks it seen. Returns false if it was already known.
 */
export function checkAndMarkSeen(id) {
  if (_seenIncidentIds.has(id)) return false
  _seenIncidentIds.add(id)
  return true
}

// ─── Module-level singleton subscription ─────────────────────────────────────
let _subscription = null   // the Supabase channel object
let _observerCount = 0     // how many mounted components are watching

function patchIncidentCache(payload, qc) {
  // Base ['incidents'] list
  qc.setQueryData(queryKeys.incidents(), (old) => {
    if (!old) return old
    if (payload.eventType === 'INSERT') {
      const exists = old.some((i) => i.id === payload.new.id)
      return exists ? old : [payload.new, ...old]
    }
    if (payload.eventType === 'UPDATE') {
      return old.map((i) => (i.id === payload.new.id ? payload.new : i))
    }
    if (payload.eventType === 'DELETE') {
      return old.filter((i) => i.id !== payload.old.id)
    }
    return old
  })

  // Any active filtered list queries
  qc.setQueriesData(
    { queryKey: ['incidents', 'list'], exact: false },
    (old) => {
      if (!old) return old
      if (payload.eventType === 'INSERT') {
        const exists = old.some((i) => i.id === payload.new.id)
        return exists ? old : [payload.new, ...old]
      }
      if (payload.eventType === 'UPDATE') {
        return old.map((i) => (i.id === payload.new.id ? payload.new : i))
      }
      if (payload.eventType === 'DELETE') {
        return old.filter((i) => i.id !== payload.old.id)
      }
      return old
    }
  )

  // Single-incident detail cache
  if (payload.eventType === 'UPDATE' && payload.new?.id) {
    qc.setQueryData(queryKeys.incident(payload.new.id), (old) =>
      old ? { ...old, ...payload.new } : old
    )
  }
  if (payload.eventType === 'DELETE' && payload.old?.id) {
    qc.removeQueries({ queryKey: queryKeys.incident(payload.old.id) })
  }

  // Invalidate aggregates on structural changes
  if (payload.eventType === 'INSERT' || payload.eventType === 'DELETE') {
    qc.invalidateQueries({ queryKey: queryKeys.incidentStats('7d') })
    qc.invalidateQueries({ queryKey: queryKeys.hotspots() })
  }
}

function startSingletonSubscription() {
  if (_subscription) return // already running
  _subscription = subscribeToIncidents((payload) => {
    // Track new IDs in the seen set so alarm hooks can detect them
    if (payload.eventType === 'INSERT' && payload.new?.id) {
      // NOTE: We do NOT add to _seenIncidentIds here intentionally.
      // checkAndMarkSeen() in the alarm hook will do that, so the hook
      // gets the chance to fire the alarm first.
    }
    patchIncidentCache(payload, globalQueryClient)
  })
}

function stopSingletonSubscription() {
  if (!_subscription) return
  try {
    _subscription.unsubscribe()
  } catch {
    // Non-critical — channel may already be gone
  }
  _subscription = null
}

// ─── Hook: manage singleton lifecycle via ref-counting ───────────────────────
function useIncidentSubscription() {
  // Use a ref so the effect cleanup closes over the correct counter value
  const mounted = useRef(false)

  useEffect(() => {
    if (mounted.current) return // StrictMode double-fire guard
    mounted.current = true
    _observerCount++
    startSingletonSubscription()

    return () => {
      _observerCount--
      if (_observerCount <= 0) {
        _observerCount = 0
        stopSingletonSubscription()
      }
    }
  }, []) // empty — runs once per component mount
}

// ─── Fetch all incidents (optionally filtered) ────────────────────────────────
/**
 * @param {object}  [filters={}]  { type, status, purok, search }
 * @param {object}  [options={}]  Additional useQuery options
 */
export function useIncidents(filters = {}, options = {}) {
  // Manage singleton subscription lifecycle
  useIncidentSubscription()

  // Build a stable key — empty filters reuse the base key
  const hasFilters = Object.keys(filters).some((k) => filters[k])
  const queryKey = hasFilters
    ? queryKeys.incidentsList(filters)
    : queryKeys.incidents()

  return useQuery({
    queryKey,
    queryFn: () =>
      getIncidents(filters).then(({ data, error }) => {
        if (error) throw error
        const incidents = data ?? []
        // Silence alarms for all incidents that exist at load time.
        // Only realtime INSERTs arriving *after* this point should alarm.
        if (!_seenInitialised) {
          markAllIncidentsSeen(incidents)
        }
        return incidents
      }),
    staleTime: STALE.incidents,
    // Realtime only delivers rows the user may read from the incidents table
    // (residents: their own; staff: all), so residents pick up other people's
    // reports by polling the incident_feed view.
    refetchInterval: 30_000,
    ...options,
  })
}

// ─── Fetch a single incident by ID ───────────────────────────────────────────
export function useIncident(id, options = {}) {
  return useQuery({
    queryKey: queryKeys.incident(id),
    queryFn: () =>
      getIncidentById(id).then(({ data, error }) => {
        if (error) throw error
        return data
      }),
    staleTime: STALE.incidents,
    enabled: !!id,
    ...options,
  })
}

// ─── My incidents (resident-specific) ────────────────────────────────────────
/**
 * Returns incidents filtered to the current resident, derived from the
 * already-cached full list to avoid an extra Supabase request.
 */
export function useMyIncidents(userId) {
  const { data: allIncidents = [], isLoading, isFetching } = useIncidents()
  const mine = userId
    ? allIncidents.filter((i) => i.user_id === userId)
    : []
  return { data: mine, isLoading, isFetching }
}

// ─── Create incident mutation ─────────────────────────────────────────────────
export function useCreateIncident(userId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (incidentData) =>
      createIncident(incidentData).then(({ data, error }) => {
        if (error) throw error
        return data
      }),
    onSuccess: (newIncident) => {
      queryClient.setQueryData(queryKeys.incidents(), (old) =>
        old ? [newIncident, ...old] : [newIncident]
      )
      incidentMutationKeys(userId).forEach((key) =>
        queryClient.invalidateQueries({ queryKey: key })
      )
    },
  })
}

// ─── Update incident mutation ─────────────────────────────────────────────────
export function useUpdateIncident(userId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, updates }) =>
      updateIncident(id, updates).then(({ data, error }) => {
        if (error) throw error
        return data
      }),
    onMutate: async ({ id, updates }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.incidents() })
      const previous = queryClient.getQueryData(queryKeys.incidents())
      queryClient.setQueryData(queryKeys.incidents(), (old) =>
        old ? old.map((i) => (i.id === id ? { ...i, ...updates } : i)) : old
      )
      return { previous }
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.incidents(), context.previous)
      }
    },
    onSettled: (_data, _err, { id }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.incident(id) })
      incidentMutationKeys(userId).forEach((key) =>
        queryClient.invalidateQueries({ queryKey: key })
      )
    },
  })
}

// ─── Update status mutation ───────────────────────────────────────────────────
export function useUpdateIncidentStatus(userId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status, responderId }) =>
      updateIncidentStatus(id, status, responderId).then(({ data, error }) => {
        if (error) throw error
        return data
      }),
    onMutate: async ({ id, status }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.incidents() })
      const previous = queryClient.getQueryData(queryKeys.incidents())
      queryClient.setQueryData(queryKeys.incidents(), (old) =>
        old ? old.map((i) => (i.id === id ? { ...i, status } : i)) : old
      )
      return { previous }
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.incidents(), context.previous)
      }
    },
    onSettled: (_data, _err, { id }) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.incident(id) })
      incidentMutationKeys(userId).forEach((key) =>
        queryClient.invalidateQueries({ queryKey: key })
      )
    },
  })
}

// ─── Delete incident mutation ─────────────────────────────────────────────────
export function useDeleteIncident(userId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id) =>
      deleteIncident(id).then(({ error }) => {
        if (error) throw error
        return id
      }),
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.incidents() })
      const previous = queryClient.getQueryData(queryKeys.incidents())
      queryClient.setQueryData(queryKeys.incidents(), (old) =>
        old ? old.filter((i) => i.id !== id) : old
      )
      return { previous }
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKeys.incidents(), context.previous)
      }
    },
    onSettled: () => {
      incidentMutationKeys(userId).forEach((key) =>
        queryClient.invalidateQueries({ queryKey: key })
      )
    },
  })
}

// ─── Comments ─────────────────────────────────────────────────────────────────
export function useComments(incidentId) {
  return useQuery({
    queryKey: queryKeys.comments(incidentId),
    queryFn: () =>
      getComments(incidentId).then(({ data, error }) => {
        if (error) throw error
        return data ?? []
      }),
    staleTime: STALE.comments,
    enabled: !!incidentId,
  })
}

export function useAddComment(incidentId) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ comment, isOfficial }) =>
      addComment(incidentId, comment, isOfficial).then(({ data, error }) => {
        if (error) throw error
        return data
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.comments(incidentId) })
    },
  })
}

// ─── useNewIncidentAlarm ──────────────────────────────────────────────────────
/**
 * Replaces the per-component `useRef(new Set())` alarm pattern.
 *
 * Watches the incidents array and calls the provided callback ONLY for
 * incident IDs that are genuinely new (not present when the app first loaded
 * and not seen on any previous render across all components).
 *
 * This uses the module-level `_seenIncidentIds` set so navigating away and
 * back does NOT re-fire alarms for already-existing incidents.
 *
 * @param {Array}    incidents  The incidents array from useIncidents()
 * @param {Function} onNew      Called with each genuinely-new incident object
 *
 * Usage:
 *   useNewIncidentAlarm(incidents, (inc) => {
 *     if (inc.is_sos && inc.status === 'pending') playSOSAlarm()
 *     else playReportAlarm()
 *   })
 */
export function useNewIncidentAlarm(incidents, onNew) {
  useEffect(() => {
    if (!_seenInitialised) return // Wait until initial load silencing is done
    incidents.forEach((inc) => {
      if (checkAndMarkSeen(inc.id)) {
        onNew(inc)
      }
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incidents])
}
