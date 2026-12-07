/**
 * Tap-Watch — Admin Data Hooks
 *
 * Cached queries for all admin-facing data:
 *   - Dashboard stats / hotspots
 *   - User management (profiles + incident enrichment)
 *   - Verification queue
 */

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { queryKeys } from '../lib/queryKeys'
import { STALE } from '../lib/queryClient'
import { getIncidentStats, getHotspots } from '../lib/database'
import {
  getPendingVerifications,
  getReputationLeaderboard,
  getVerifiedUsers,
} from '../lib/userVerification'

// NOTE: supabase is imported lazily inside each async queryFn via
// dynamic import('../lib/supabase') to keep this module side-effect free.

// ─── Dashboard Stats ──────────────────────────────────────────────────────────
export function useIncidentStats(timeRange = '7d') {
  return useQuery({
    queryKey: queryKeys.incidentStats(timeRange),
    queryFn: () =>
      getIncidentStats(timeRange).then(({ data, error }) => {
        if (error) throw error
        return data
      }),
    staleTime: STALE.stats,
  })
}

// ─── Hotspots ─────────────────────────────────────────────────────────────────
export function useHotspots() {
  return useQuery({
    queryKey: queryKeys.hotspots(),
    queryFn: () =>
      getHotspots().then(({ data, error }) => {
        if (error) throw error
        return data ?? {}
      }),
    staleTime: STALE.stats,
  })
}

// ─── Admin — Manage Users ─────────────────────────────────────────────────────
async function fetchAdminUsers() {
  const { supabase: sb } = await import('../lib/supabase')

  const { data: profiles, error: profErr } = await sb
    .from('profiles')
    .select(
      'id, resident_id, full_name, email, phone, purok, address, role, verification_status, created_at, updated_at, is_suspended, suspension_started_at, suspension_expires_at, suspension_reason, suspended_by'
    )
    .order('created_at', { ascending: false })

  if (profErr) throw profErr

  const { data: incidents } = await sb
    .from('incidents')
    .select('user_id, status, is_sos')

  const countMap = {}
  ;(incidents || []).forEach(({ user_id, status, is_sos }) => {
    if (!user_id) return
    if (!countMap[user_id])
      countMap[user_id] = { totalReports: 0, resolvedReports: 0, sosCount: 0 }
    countMap[user_id].totalReports++
    if (status === 'resolved') countMap[user_id].resolvedReports++
    if (is_sos) countMap[user_id].sosCount++
  })

  return (profiles || []).map((p) => ({
    ...p,
    is_suspended: p.is_suspended ?? false,
    totalReports: countMap[p.id]?.totalReports ?? 0,
    resolvedReports: countMap[p.id]?.resolvedReports ?? 0,
    sosCount: countMap[p.id]?.sosCount ?? 0,
  }))
}

export function useAdminUsers() {
  return useQuery({
    queryKey: queryKeys.adminUsers(),
    queryFn: fetchAdminUsers,
    staleTime: STALE.adminUsers,
  })
}

// ─── Invalidate users after any mutation ─────────────────────────────────────
export function useInvalidateAdminUsers() {
  const queryClient = useQueryClient()
  return useCallback(() => {
    queryClient.invalidateQueries({ queryKey: queryKeys.adminUsers() })
  }, [queryClient])
}

// ─── Verification Queue ───────────────────────────────────────────────────────
export function usePendingVerifications() {
  return useQuery({
    queryKey: queryKeys.pendingVerifications(),
    queryFn: () =>
      getPendingVerifications().then(({ data, error }) => {
        if (error) throw error
        return data ?? []
      }),
    staleTime: STALE.verifications,
  })
}

export function useVerifiedUsers(limit = 20) {
  return useQuery({
    queryKey: queryKeys.verifiedUsers(),
    queryFn: () =>
      getVerifiedUsers(limit).then(({ data, error }) => {
        if (error) throw error
        return data ?? []
      }),
    staleTime: STALE.verifications,
  })
}

export function useReputationLeaderboard(limit = 10) {
  return useQuery({
    queryKey: queryKeys.reputationLeaderboard(),
    queryFn: () =>
      getReputationLeaderboard(limit).then(({ data, error }) => {
        if (error) throw error
        return data ?? []
      }),
    staleTime: STALE.verifications,
  })
}
