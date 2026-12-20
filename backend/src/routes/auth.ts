import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { signToken, verifyToken } from '../lib/jwt'
import { generateId, generateMagicToken } from '../lib/ids'
import { now, getUserByEmail, getUserByExternalAuth, createUser, getUserById } from '../lib/db'
import {
  signupSchema,
  loginSchema,
  magicLinkSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from '../lib/validation'
import { AppError } from '../lib/errors'
import { sendEmail, isEmailConfigured, appUrl } from '../lib/email'
import { checkEmailRateLimit, tooManyRequests } from '../lib/rateLimit'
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

  const limit = await checkEmailRateLimit(c.env, c.req.raw.headers, email)
  if (!limit.allowed) return tooManyRequests(c, limit.retryAfter)

  const user = await getUserByEmail(c.env.DB, email)
  if (!user) {
    return c.json({ error: 'No account with that email', code: 'NOT_FOUND' }, 404)
  }

  if (!isEmailConfigured(c.env)) {
    return c.json(
      { error: 'Email sign in is not set up yet. Sign in with your password.', code: 'EMAIL_NOT_CONFIGURED' },
      503
    )
  }

  const token = generateMagicToken()
  await c.env.RELFI_MAGIC_TOKENS.put(`magic:${token}`, JSON.stringify({ email }), {
    expirationTtl: 900,
  })

  const link = `${appUrl(c.env)}/magic-link?token=${encodeURIComponent(token)}`
  const sent = await sendEmail(c.env, {
    to: email,
    subject: 'Your REL·FI sign in link',
    html: emailHtml({
      title: 'Your sign in link',
      intro: 'Tap the button below to sign in to REL·FI. This link works once and expires in 15 minutes.',
      link,
      label: 'Sign in to REL·FI',
    }),
    text: `Sign in to REL·FI: ${link}\nThis link expires in 15 minutes.`,
  })

  if (!sent) {
    await c.env.RELFI_MAGIC_TOKENS.delete(`magic:${token}`)
    return c.json({ error: 'Could not send the email. Try again in a moment.', code: 'EMAIL_FAILED' }, 502)
  }

  return c.json({ message: 'Magic link sent. Check your email.' })
})

authRoutes.post('/forgot-password', zValidator('json', forgotPasswordSchema), async (c) => {
  const { email } = c.req.valid('json')
  const genericMessage = 'If that email has an account, a reset link is on the way.'

  const limit = await checkEmailRateLimit(c.env, c.req.raw.headers, email)
  if (!limit.allowed) return tooManyRequests(c, limit.retryAfter)

  const user = await getUserByEmail(c.env.DB, email)
  if (!user || !user.password_hash) {
    return c.json({ message: genericMessage })
  }

  if (!isEmailConfigured(c.env)) {
    return c.json(
      { error: 'Password reset email is not set up yet. Contact the game admin.', code: 'EMAIL_NOT_CONFIGURED' },
      503
    )
  }

  const token = generateMagicToken()
  await c.env.RELFI_MAGIC_TOKENS.put(
    `reset:${token}`,
    JSON.stringify({ user_id: user.id, email }),
    { expirationTtl: 1800 }
  )

  const link = `${appUrl(c.env)}/reset-password?token=${encodeURIComponent(token)}`
  const sent = await sendEmail(c.env, {
    to: email,
    subject: 'Reset your REL·FI password',
    html: emailHtml({
      title: 'Reset your password',
      intro:
        'Tap the button below to choose a new password. This link works once and expires in 30 minutes. If you did not ask for this, you can ignore this email.',
      link,
      label: 'Choose a new password',
    }),
    text: `Reset your REL·FI password: ${link}\nThis link expires in 30 minutes.`,
  })

  if (!sent) {
    await c.env.RELFI_MAGIC_TOKENS.delete(`reset:${token}`)
    return c.json({ error: 'Could not send the email. Try again in a moment.', code: 'EMAIL_FAILED' }, 502)
  }

  return c.json({ message: genericMessage })
})

authRoutes.post('/reset-password', zValidator('json', resetPasswordSchema), async (c) => {
  const { token, password } = c.req.valid('json')

  const data = await c.env.RELFI_MAGIC_TOKENS.get(`reset:${token}`)
  if (!data) {
    return c.json({ error: 'This reset link is invalid or has expired.', code: 'INVALID_TOKEN' }, 400)
  }

  const { user_id } = JSON.parse(data) as { user_id: string; email?: string }
  const user = await getUserById(c.env.DB, user_id)
  if (!user) {
    await c.env.RELFI_MAGIC_TOKENS.delete(`reset:${token}`)
    return c.json({ error: 'Account not found.', code: 'NOT_FOUND' }, 404)
  }

  const passwordHash = await hashPassword(password, c.env)
  await c.env.DB.prepare('UPDATE users SET password_hash = ? WHERE id = ?')
    .bind(passwordHash, user.id as string)
    .run()
  await c.env.RELFI_MAGIC_TOKENS.delete(`reset:${token}`)

  const role = resolveRole(user.email as string | null, c.env, user.role as string | null)
  const jwt = await signToken({ user_id: user.id as string, role }, c.env)

  return c.json({
    token: jwt,
    user: {
      id: user.id,
      display_name: user.display_name,
      email: user.email,
      role,
      avatar_url: user.avatar_url,
    },
  })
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

function emailHtml(input: { title: string; intro: string; link: string; label: string }): string {
  return `<!doctype html>
<html><body style="margin:0;padding:24px;background:#fff6d6;font-family:Arial,Helvetica,sans-serif;color:#101012">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
    <table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border:2px solid #101012;border-radius:20px;padding:28px">
      <tr><td style="font-size:28px;font-weight:800;letter-spacing:-0.02em">REL·FI</td></tr>
      <tr><td style="font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#555">Insight Games</td></tr>
      <tr><td style="padding-top:20px;font-size:22px;font-weight:800">${input.title}</td></tr>
      <tr><td style="padding-top:10px;font-size:15px;line-height:1.55;color:#333">${input.intro}</td></tr>
      <tr><td style="padding-top:22px">
        <a href="${input.link}" style="display:inline-block;background:#e5232e;color:#ffffff;text-decoration:none;font-weight:800;font-size:15px;padding:14px 22px;border-radius:14px;border:2px solid #101012">${input.label}</a>
      </td></tr>
      <tr><td style="padding-top:18px;font-size:12px;line-height:1.5;color:#666">If the button does not work, copy this link into your browser:<br><a href="${input.link}" style="color:#b3141d;word-break:break-all">${input.link}</a></td></tr>
    </table>
  </td></tr></table>
</body></html>`
}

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
