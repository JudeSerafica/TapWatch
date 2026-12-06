/**
 * secureFetch — POST to our own /api with an encrypted body and response.
 *
 * Each call makes a one-time AES-256-GCM key, encrypts the JSON body with it,
 * and wraps the key with the server's RSA-OAEP public key
 * (VITE_AUTH_PUBLIC_KEY). Only the server's private key can open it. The
 * server encrypts its reply with the same one-time key.
 *
 * Use it for anything carrying passwords, OTP codes or session tokens.
 * Server side: api/_lib/envelope.js.
 */

import API_BASE_URL from '../config'

const PUBLIC_KEY_B64 = import.meta.env.VITE_AUTH_PUBLIC_KEY

const toB64 = (buf) => {
  const bytes = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
  return btoa(s)
}
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

let publicKeyPromise = null
function getPublicKey() {
  if (!PUBLIC_KEY_B64 || !globalThis.crypto?.subtle) return null
  publicKeyPromise ||= crypto.subtle.importKey(
    'spki', fromB64(PUBLIC_KEY_B64), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt'],
  )
  return publicKeyPromise
}

/**
 * @param {string} path            e.g. '/api/auth/login'
 * @param {object} body            plain JSON body (encrypted before sending)
 * @param {{ token?: string }} [o] optional Supabase access token (Bearer)
 * @returns {Promise<{ ok: boolean, status: number, data: object }>}
 */
export async function secureFetch(path, body = {}, { token } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = `Bearer ${token}`

  const publicKey = getPublicKey()
  let aesKey = null
  let payload

  if (publicKey) {
    aesKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
    const rawKey  = await crypto.subtle.exportKey('raw', aesKey)
    const wrapped = await crypto.subtle.encrypt({ name: 'RSA-OAEP' }, await publicKey, rawKey)
    const iv      = crypto.getRandomValues(new Uint8Array(12))
    const data    = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv }, aesKey, new TextEncoder().encode(JSON.stringify(body)),
    )
    payload = JSON.stringify({ envelope: { v: 1, k: toB64(wrapped), iv: toB64(iv), d: toB64(data) } })
  } else {
    // Never fall back to plaintext: the server refuses it anyway.
    console.error('[secureFetch] Encryption unavailable (VITE_AUTH_PUBLIC_KEY missing or no WebCrypto) — request not sent.')
    return { ok: false, status: 0, data: { error: 'Secure connection unavailable. Please update the app or contact the administrator.' } }
  }

  const res  = await fetch(`${API_BASE_URL}${path}`, { method: 'POST', headers, body: payload })
  const text = await res.text()

  let data
  try { data = (text ? JSON.parse(text) : {}) ?? {} } catch { data = {} }

  if (data?.sealed && aesKey) {
    try {
      const plain = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: fromB64(data.sealed.iv) }, aesKey, fromB64(data.sealed.d),
      )
      data = JSON.parse(new TextDecoder().decode(plain)) ?? {}
    } catch {
      data = { error: 'Unable to read server response. Please try again.' }
    }
  }

  return { ok: res.ok, status: res.status, data }
}
