/**
 * Encrypted request/response "envelopes" for the auth API.
 *
 * HTTPS already encrypts traffic on the wire. This adds a second layer so
 * passwords, OTP codes and session tokens are not readable in DevTools,
 * browser extensions that inspect requests, or TLS-terminating proxies.
 *
 * Request  (from src/lib/secureApi.js):
 *   { envelope: { v: 1, k, iv, d } }
 *     k  = RSA-OAEP-SHA256(public key, one-time AES-256 key)   base64
 *     iv = 12-byte AES-GCM IV                                   base64
 *     d  = AES-256-GCM(JSON body) with the 16-byte tag appended base64
 *
 * Response: res.json(obj) is replaced so the client gets
 *   { sealed: { iv, d } }  — encrypted with the same one-time AES key.
 *
 * Requests without an envelope are refused (426): encryption is required.
 *
 * Key: AUTH_PRIVATE_KEY = base64 PKCS#8 DER (scripts/generate-auth-keys.mjs).
 */

import {
  createPrivateKey, privateDecrypt, constants,
  createCipheriv, createDecipheriv, randomBytes,
} from 'crypto'

let cachedKey

function getPrivateKey() {
  if (cachedKey !== undefined) return cachedKey
  const b64 = process.env.AUTH_PRIVATE_KEY
  cachedKey = b64
    ? createPrivateKey({ key: Buffer.from(b64, 'base64'), format: 'der', type: 'pkcs8' })
    : null
  return cachedKey
}

/**
 * Decrypts req.body in place when it carries an envelope and seals res.json.
 * Returns true if it already sent an error response.
 */
export function openEnvelope(req, res) {
  const privateKey = getPrivateKey()
  if (!privateKey) {
    console.error('[ENVELOPE] AUTH_PRIVATE_KEY is not set.')
    res.status(500).json({ error: 'Server configuration error.' })
    return true
  }

  // Encryption is required: plain-JSON bodies (e.g. from outdated app
  // builds) are refused so passwords / codes never travel unencrypted.
  const env = req.body?.envelope
  if (!env || typeof env !== 'object') {
    res.status(426).json({ error: 'This version of the app is out of date. Please update TapWatch and try again.' })
    return true
  }

  let aesKey
  let body
  try {
    aesKey = privateDecrypt(
      { key: privateKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
      Buffer.from(String(env.k), 'base64'),
    )
    if (aesKey.length !== 32) throw new Error('bad key length')

    const iv   = Buffer.from(String(env.iv), 'base64')
    const data = Buffer.from(String(env.d), 'base64')
    if (iv.length !== 12 || data.length < 17) throw new Error('bad envelope')

    const decipher = createDecipheriv('aes-256-gcm', aesKey, iv)
    decipher.setAuthTag(data.subarray(data.length - 16))
    const plain = Buffer.concat([decipher.update(data.subarray(0, data.length - 16)), decipher.final()])
    body = JSON.parse(plain.toString('utf8'))
  } catch {
    res.status(400).json({ error: 'Invalid request.' })
    return true
  }

  req.body = body && typeof body === 'object' && !Array.isArray(body) ? body : {}

  const sendJson = res.json.bind(res)
  res.json = (obj) => {
    const iv     = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', aesKey, iv)
    const sealed = Buffer.concat([cipher.update(JSON.stringify(obj ?? null), 'utf8'), cipher.final(), cipher.getAuthTag()])
    return sendJson({ sealed: { iv: iv.toString('base64'), d: sealed.toString('base64') } })
  }
  return false
}

/** Vercel: export default withEnvelope(handler) */
export function withEnvelope(handler) {
  return async (req, res) => {
    if (req.method === 'POST' && openEnvelope(req, res)) return
    return handler(req, res)
  }
}

/** Express (server.js): app.use(envelopeMiddleware) after express.json() */
export function envelopeMiddleware(req, res, next) {
  if (req.method === 'POST' && openEnvelope(req, res)) return
  next()
}
