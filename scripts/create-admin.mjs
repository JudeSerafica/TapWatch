/**
 * Creates a new TapWatch admin account (or promotes an existing account).
 *
 *   node scripts/create-admin.mjs
 *
 * Asks for email, full name and password in the terminal. The password is
 * typed hidden, never passed as a command-line argument (those end up in shell
 * history) and never printed or logged.
 *
 * Needs VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.
 * Run it in PowerShell or the VS Code terminal (Git Bash/mintty can't hide input).
 */

import 'dotenv/config'
import readline from 'readline'
import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !serviceKey) {
  console.error('Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env')
  process.exit(1)
}
if (!process.stdin.isTTY) {
  console.error('Run this in an interactive terminal (PowerShell / VS Code terminal) so the password can be hidden.')
  process.exit(1)
}

const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })

// ── Prompt helpers ──────────────────────────────────────────────────────────
// Visible question: a fresh readline per question, closed right after so it
// doesn't fight the raw-mode password reader below.
const ask = (q) => new Promise((resolve) => {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  rl.question(q, (a) => { rl.close(); resolve(a.trim()) })
})

// Hidden question: raw mode, shows * per character, supports backspace.
const askHidden = (q) => new Promise((resolve) => {
  const stdin = process.stdin
  let input = ''
  process.stdout.write(q)

  const cleanup = () => { stdin.removeListener('data', onData); stdin.setRawMode(false); stdin.pause() }
  const onData = (chunk) => {
    for (const ch of chunk.toString('utf8')) {
      if (ch === '\r' || ch === '\n') { cleanup(); process.stdout.write('\n'); resolve(input); return }
      if (ch === '\u0003') { cleanup(); process.stdout.write('\n'); process.exit(130) } // Ctrl+C
      if (ch === '\u007f' || ch === '\b') {
        if (input.length) { input = input.slice(0, -1); process.stdout.write('\b \b') }
        continue
      }
      if (ch >= ' ') { input += ch; process.stdout.write('*') }
    }
  }

  stdin.setRawMode(true)
  stdin.resume()
  stdin.on('data', onData)
})

function fail(msg) {
  console.error(`\n✖ ${msg}`)
  process.exit(1)
}

// ── Main ────────────────────────────────────────────────────────────────────
const email = (await ask('Admin email: ')).toLowerCase()
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Invalid email address.')

const { data: existing, error: lookupError } = await supabase
  .from('profiles').select('id, role, full_name').eq('email', email).maybeSingle()
if (lookupError) fail(`Could not check existing accounts: ${lookupError.message}`)

if (existing) {
  if (existing.role === 'admin') fail('That account is already an admin. Use Forgot Password if you need a new password.')
  const yes = (await ask(`An account with this email already exists (role: ${existing.role}). Promote it to admin? (y/N): `)).toLowerCase()
  if (yes !== 'y') fail('Cancelled.')

  const { error } = await supabase.from('profiles')
    .update({ role: 'admin', updated_at: new Date().toISOString() }).eq('id', existing.id)
  if (error) fail(`Could not promote account: ${error.message}`)

  console.log(`\n✔ ${email} is now an admin. They log in with their existing password.`)
  process.exit(0)
}

const fullName = await ask('Full name: ')
if (!fullName) fail('Full name is required.')

const password = await askHidden('Password (min 10 chars, hidden): ')
if (password.length < 10) fail('Password must be at least 10 characters.')
if (!/[a-z]/i.test(password) || !/\d/.test(password)) fail('Password must contain letters and numbers.')
const confirm = await askHidden('Confirm password: ')
if (confirm !== password) fail('Passwords do not match.')

// 1. Auth user (Supabase stores only a bcrypt hash of the password)
const { data: created, error: createError } = await supabase.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { full_name: fullName },
})
if (createError) fail(`Could not create user: ${createError.message}`)
const userId = created.user.id

// 2. Profile with admin role (handle_new_user normally creates the row;
//    upsert covers the case where it didn't).
const { error: profileError } = await supabase.from('profiles').upsert({
  id: userId,
  email,
  full_name: fullName,
  role: 'admin',
  updated_at: new Date().toISOString(),
}, { onConflict: 'id' })

if (profileError) {
  // Don't leave a half-made account behind.
  await supabase.auth.admin.deleteUser(userId)
  fail(`Could not set admin role (${profileError.message}). The new user was removed; nothing was changed.`)
}

console.log(`\n✔ Admin created: ${email}`)
console.log('  Log in through the Admin Login page.')
process.exit(0)
