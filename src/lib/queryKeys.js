/**
 * Tap-Watch — Centralized Query Key Factory
 *
 * All TanStack Query cache keys are defined here so they are consistent
 * across every hook and component. Never hard-code inline key arrays.
 *
 * Convention:
 *   - Top-level scope  : 'incidents' | 'profile' | 'admin' | ...
 *   - Second level     : entity or action
 *   - Third level      : filters / IDs / params (objects are deepEqual-compared)
 */

export const queryKeys = {
  // ── Incidents ───────────────────────────────────────────────────
  /** All incidents (no filters) */
  incidents: () => ['incidents'],

  /** Incidents with specific filters { type, status, purok, search } */
  incidentsList: (filters = {}) => ['incidents', 'list', filters],

  /** Single incident by id */
  incident: (id) => ['incidents', 'detail', id],

  /** Incidents belonging to a specific resident */
  myIncidents: (userId) => ['incidents', 'mine', userId],

  // ── Analytics / Statistics ────────────────────────────────────
  /** Aggregated incident stats for a time range ('7d' | '30d' | '90d') */
  incidentStats: (timeRange = '7d') => ['incidents', 'stats', timeRange],

  /** Hotspot density data */
  hotspots: () => ['incidents', 'hotspots'],

  // ── User / Profile ────────────────────────────────────────────
  /** Resident's own profile row */
  profile: (userId) => ['profile', userId],

  // ── Admin — Users ─────────────────────────────────────────────
  /** Full enriched user list (admin view) */
  adminUsers: () => ['admin', 'users'],

  // ── Admin — Verification ──────────────────────────────────────
  /** Pending verifications queue */
  pendingVerifications: () => ['admin', 'verifications', 'pending'],

  /** Verified users list */
  verifiedUsers: () => ['admin', 'verifications', 'verified'],

  /** Reputation leaderboard */
  reputationLeaderboard: () => ['admin', 'verifications', 'leaderboard'],

  // ── Organization / Contacts ───────────────────────────────────
  /** Emergency contacts / barangay officials (admin write) */
  emergencyContacts: () => ['organization', 'contacts'],

  /** Active barangay officials (resident read) */
  officials: () => ['organization', 'officials'],

  // ── Comments ─────────────────────────────────────────────────
  /** Comments thread for a specific incident */
  comments: (incidentId) => ['incidents', 'comments', incidentId],

  // ── Notifications ─────────────────────────────────────────────
  /** Notification list for a user */
  notifications: (userId) => ['notifications', userId],

  // ── Admin — Settings ──────────────────────────────────────────
  settings: () => ['admin', 'settings'],
}

/**
 * Returns the list of query keys that should be invalidated after any
 * incident is created, updated, or deleted.
 */
export function incidentMutationKeys(userId) {
  return [
    queryKeys.incidents(),
    queryKeys.incidentsList(),
    queryKeys.myIncidents(userId),
    queryKeys.incidentStats('7d'),
    queryKeys.incidentStats('30d'),
    queryKeys.hotspots(),
  ]
}
