import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { signToken, verifyToken } from '../lib/jwt'
import { generateId, generateMagicToken } from '../lib/ids'
import { now, getUserByEmail, getUserByExternalAuth, createUser, getUserById } from '../lib/db'
import { signupSchema, loginSchema, magicLinkSchema } from '../lib/validation'
import { AppError } from '../lib/errors'
import type { Env } from '../index'

export const authRoutes = new Hono<{ Bindings: Env }>()

/**
 * Admin authorisation.
 *
 * The community admins (AlphaMinds Commons) sign in here with the same email
 * they use on the Commons. `ADMIN_EMAILS` is a comma-separated allowlist of
 * those addresses — exact emails, or a whole domain as `@alphaminds.com`.
 * Matching accounts are promoted to `role = 'admin'`, which unlocks the admin
 * API (deck/question editing) and the in-game admin tools.
 */
function isAllowlistedAdmin(email: string | null | undefined, env: Env): boolean {
  if (!email) return false
  const target = email.trim().toLowerCase()
  const entries = (env.ADMIN_EMAILS || '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)

  return entries.some((entry) => {
    if (entry.startsWith('@')) return target.endsWith(entry)
    if (entry.startsWith('*@')) return target.endsWith(entry.slice(1))
    return target === entry
  })
}

function resolveRole(
  email: string | null | undefined,
  env: Env,
  current?: string | null
): 'admin' | 'player' {
  if (current === 'admin' || isAllowlistedAdmin(email, env)) return 'admin'
  return 'player'
}

authRoutes.post('/signup', zValidator('json', signupSchema), async (c) => {
  const { email, password, display_name } = c.req.valid('json') as {
    email: string
    password: string
    display_name: string
  }

  const existing = await getUserByEmail(c.env.DB, email)
  if (existing) {
    return c.json({ error: 'Email already registered', code: 'EMAIL_EXISTS' }, 409)
  }

  const id = generateId()
  const passwordHash = await hashPassword(password, c.env)
  const createdAt = now()
  const role = resolveRole(email, c.env)

  await createUser(c.env.DB, {
    id,
    display_name,
    email,
    role,
    external_auth_source: 'standalone',
    password_hash: passwordHash,
    created_at: createdAt,
  })

  const token = await signToken({ user_id: id, role }, c.env)

  return c.json({ token, user: { id, display_name, email, role } }, 201)
})

authRoutes.post('/login', zValidator('json', loginSchema), async (c) => {
  const { email, password } = c.req.valid('json')

  const user = await getUserByEmail(c.env.DB, email)
  if (!user || !user.password_hash) {
    return c.json({ error: 'Invalid email or password', code: 'INVALID_CREDENTIALS' }, 401)
  }

  const valid = await verifyPassword(password, user.password_hash as string, c.env)
  if (!valid) {
    return c.json({ error: 'Invalid email or password', code: 'INVALID_CREDENTIALS' }, 401)
  }

  // Re-check the allowlist on every login so adding an admin email promotes an
  // existing account without a migration or a re-signup.
  const role = resolveRole(user.email as string | null, c.env, user.role as string | null)
  if (role !== user.role) {
    await c.env.DB.prepare('UPDATE users SET role = ? WHERE id = ?')
      .bind(role, user.id as string)
      .run()
  }

  const token = await signToken({ user_id: user.id as string, role }, c.env)

  return c.json({
    token,
    user: {
      id: user.id,
      display_name: user.display_name,
      email: user.email,
      role: user.role,
      avatar_url: user.avatar_url,
    },
  })
})

authRoutes.post('/magic-link', zValidator('json', magicLinkSchema), async (c) => {
  const { email } = c.req.valid('json')

  const user = await getUserByEmail(c.env.DB, email)
  if (!user) {
    return c.json({ error: 'No account with that email', code: 'NOT_FOUND' }, 404)
  }

  const token = generateMagicToken()
  await c.env.RELFI_MAGIC_TOKENS.put(`magic:${token}`, JSON.stringify({ email }), {
    expirationTtl: 900,
  })

  // In production, send email via transactional email API
  const magicUrl = `https://relfigames.com/api/auth/magic-link/verify?token=${token}`
  console.log(`Magic link for ${email}: ${magicUrl}`)

  return c.json({ message: 'Magic link sent if email exists' })
})

authRoutes.get('/magic-link/verify', async (c) => {
  const token = c.req.query('token')
  if (!token) {
    return c.json({ error: 'Missing token', code: 'INVALID_REQUEST' }, 400)
  }

  const data = await c.env.RELFI_MAGIC_TOKENS.get(`magic:${token}`)
  if (!data) {
    return c.json({ error: 'Invalid or expired token', code: 'INVALID_TOKEN' }, 401)
  }

  await c.env.RELFI_MAGIC_TOKENS.delete(`magic:${token}`)

  const { email } = JSON.parse(data)
  const user = await getUserByEmail(c.env.DB, email)
  if (!user) {
    return c.json({ error: 'User not found', code: 'NOT_FOUND' }, 404)
  }

  const role = resolveRole(email, c.env, user.role as string | null)
  if (role !== user.role) {
    await c.env.DB.prepare('UPDATE users SET role = ? WHERE id = ?')
      .bind(role, user.id as string)
      .run()
  }

  const jwt = await signToken({ user_id: user.id as string, role }, c.env)
  return c.json({ token: jwt })
})

authRoutes.get('/embed-exchange', async (c) => {
  const alphamindsToken = c.req.query('alphaminds_token')
  if (!alphamindsToken) {
    return c.json({ error: 'Missing alphaminds_token', code: 'INVALID_REQUEST' }, 400)
  }

  const authUrl = c.env.ALPHAMINDS_AUTH_URL
  if (!authUrl) {
    return c.json({ error: 'AlphaMinds auth not configured', code: 'NOT_CONFIGURED' }, 500)
  }

  const response = await fetch(`${authUrl}/verify?token=${alphamindsToken}`, {
    headers: { 'Content-Type': 'application/json' },
  })

  if (!response.ok) {
    return c.json({ error: 'Invalid AlphaMinds token', code: 'INVALID_TOKEN' }, 401)
  }

  const alphaUser = await response.json() as { id: string; email?: string; display_name: string }

  let user = await getUserByExternalAuth(c.env.DB, 'alphaminds', alphaUser.id)
  let role: 'admin' | 'player' = 'player'

  if (!user) {
    const id = generateId()
    role = resolveRole(alphaUser.email, c.env)
    await createUser(c.env.DB, {
      id,
      display_name: alphaUser.display_name || 'AlphaMinds User',
      email: alphaUser.email || null,
      external_auth_source: 'alphaminds',
      external_auth_id: alphaUser.id,
      role,
      created_at: now(),
    })
    user = await getUserById(c.env.DB, id)
  } else {
    role = resolveRole(
      (user.email as string | null) ?? alphaUser.email,
      c.env,
      user.role as string | null
    )
    if (role !== user.role) {
      await c.env.DB.prepare('UPDATE users SET role = ? WHERE id = ?')
        .bind(role, user.id as string)
        .run()
    }
  }

  const jwt = await signToken({ user_id: user!.id as string, role }, c.env)
  return c.json({ token: jwt, user: { id: user!.id, display_name: user!.display_name, role } })
})

async function hashPassword(password: string, env: Env): Promise<string> {
  const encoder = new TextEncoder()
  const data = encoder.encode(password + env.JWT_SECRET)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function verifyPassword(password: string, storedHash: string, env: Env): Promise<boolean> {
  const hash = await hashPassword(password, env)
  return hash === storedHash
}
