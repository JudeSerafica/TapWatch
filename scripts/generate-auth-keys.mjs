/**
 * Generates the RSA key pair used to encrypt auth requests
 * (src/lib/secureApi.js ↔ api/_lib/envelope.js).
 *
 *   node scripts/generate-auth-keys.mjs           → prints both env lines
 *   node scripts/generate-auth-keys.mjs --write   → appends them to .env if missing
 *
 * VITE_AUTH_PUBLIC_KEY  goes into the app bundle (safe to be public).
 * AUTH_PRIVATE_KEY      server only — never prefix it with VITE_ and never commit it.
 * Both must also be set in Vercel → Project → Settings → Environment Variables.
 */

import { generateKeyPairSync } from 'crypto'
import { existsSync, readFileSync, appendFileSync } from 'fs'

const { publicKey, privateKey } = generateKeyPairSync('rsa', {
  modulusLength: 3072,
  publicKeyEncoding:  { type: 'spki',  format: 'der' },
  privateKeyEncoding: { type: 'pkcs8', format: 'der' },
})

const lines = [
  `VITE_AUTH_PUBLIC_KEY=${publicKey.toString('base64')}`,
  `AUTH_PRIVATE_KEY=${privateKey.toString('base64')}`,
]

if (process.argv.includes('--write')) {
  const current = existsSync('.env') ? readFileSync('.env', 'utf8') : ''
  if (/^(VITE_AUTH_PUBLIC_KEY|AUTH_PRIVATE_KEY)=/m.test(current)) {
    console.error('.env already has auth keys — not overwriting. Remove them first to rotate.')
    process.exit(1)
  }
  const sep = current && !current.endsWith('\n') ? '\n' : ''
  appendFileSync('.env', `${sep}\n# Auth request encryption (scripts/generate-auth-keys.mjs)\n${lines.join('\n')}\n`)
  console.log('Added VITE_AUTH_PUBLIC_KEY and AUTH_PRIVATE_KEY to .env')
} else {
  console.log(lines.join('\n'))
}
