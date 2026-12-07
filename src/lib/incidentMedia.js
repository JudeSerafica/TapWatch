import { supabase } from './supabase'

/**
 * Incident photos / videos live in the PRIVATE "incident-media" bucket.
 * incidents.media_url stores the storage path ("<userId>/<file>"), not a URL;
 * the file can only be opened through a short-lived signed URL, and storage
 * policies allow that only for the reporter and staff (admin / responder).
 * See supabase/migrations/20261208_private_incident_media.sql.
 */
export const INCIDENT_MEDIA_BUCKET = 'incident-media'

/** How long a signed media link stays valid, in seconds. */
const SIGNED_URL_TTL = 3600

/**
 * Turns a stored media_url into something an <img>/<video> can load.
 * Accepts a storage path, an old public URL saved before 2026-12-08
 * (only the path after the bucket name is used), or an inline data: URL.
 * Returns null if the file cannot be opened (e.g. no permission).
 */
export async function getIncidentMediaUrl(stored) {
  if (!stored) return null
  if (stored.startsWith('data:') || stored.startsWith('blob:')) return stored

  const path = stored.split(`/${INCIDENT_MEDIA_BUCKET}/`).pop()

  try {
    const { data, error } = await supabase.storage
      .from(INCIDENT_MEDIA_BUCKET)
      .createSignedUrl(path, SIGNED_URL_TTL)

    if (error) {
      console.error('Error creating incident media link:', error)
      return null
    }
    return data.signedUrl
  } catch (err) {
    console.error('Error getting incident media link:', err)
    return null
  }
}
