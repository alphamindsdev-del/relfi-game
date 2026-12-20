import type { Context } from 'hono'
import type { Env } from '../index'

export type RateLimitRule = {
  /** Maximum number of requests in one window. */
  limit: number
  /** Window length in seconds. */
  windowSeconds: number
}

export type RateLimitResult = {
  allowed: boolean
  /** Seconds until the window resets. */
  retryAfter: number
}

/** Shared limits for the email endpoints (forgot password + magic link). */
export const EMAIL_RATE_LIMITS = {
  perEmail: { limit: 5, windowSeconds: 900 } satisfies RateLimitRule,
  perIp: { limit: 15, windowSeconds: 900 } satisfies RateLimitRule,
}

function clientIp(headers: { get: (name: string) => string | null }): string {
  const cf = headers.get('cf-connecting-ip')?.trim()
  if (cf) return cf
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || 'unknown'
}

async function hashEmail(email: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email.trim().toLowerCase()))
  return Array.from(new Uint8Array(digest))
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/**
 * Counters live in D1 (`rate_limits`), not in KV. KV allows only 1,000 writes
 * per day on the free plan, and the counters alone could use that up.
 */
async function bump(db: D1Database, key: string, rule: RateLimitRule): Promise<RateLimitResult> {
  const nowMs = Date.now()
  const windowMs = rule.windowSeconds * 1000

  try {
    const existing = await db
      .prepare('SELECT count, reset_at FROM rate_limits WHERE key = ?')
      .bind(key)
      .first<{ count: number; reset_at: number }>()

    let count = 1
    let resetAt = nowMs + windowMs
    if (existing && typeof existing.reset_at === 'number' && typeof existing.count === 'number' && nowMs < existing.reset_at) {
      count = existing.count + 1
      resetAt = existing.reset_at
    }

    await db
      .prepare(
        `INSERT INTO rate_limits (key, count, reset_at) VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET count = excluded.count, reset_at = excluded.reset_at`
      )
      .bind(key, count, resetAt)
      .run()

    const retryAfter = Math.max(1, Math.ceil((resetAt - nowMs) / 1000))
    return { allowed: count <= rule.limit, retryAfter }
  } catch (e) {
    // A counter failure must not block sign-in or password reset emails.
    console.error('Rate limit store failed:', e)
    return { allowed: true, retryAfter: 0 }
  }
}

/** Generic fixed-window check for any named key (for example `rl:guest:<ip>`). */
export async function checkKeyRateLimit(env: Env, key: string, rule: RateLimitRule): Promise<RateLimitResult> {
  if (!env.DB) return { allowed: true, retryAfter: 0 }
  return bump(env.DB, key, rule)
}

/**
 * Checks both the per-email and per-IP limits for the email endpoints.
 * A blocked request does not reveal whether the address has an account.
 */
export async function checkEmailRateLimit(
  env: Env,
  headers: { get: (name: string) => string | null },
  email: string
): Promise<RateLimitResult> {
  if (!env.DB) return { allowed: true, retryAfter: 0 }

  const ip = clientIp(headers)
  const emailHash = await hashEmail(email)

  const [ipResult, emailResult] = await Promise.all([
    bump(env.DB, `rl:ip:${ip}`, EMAIL_RATE_LIMITS.perIp),
    bump(env.DB, `rl:email:${emailHash}`, EMAIL_RATE_LIMITS.perEmail),
  ])

  if (!ipResult.allowed) return ipResult
  if (!emailResult.allowed) return emailResult
  return { allowed: true, retryAfter: 0 }
}

export function tooManyRequests(c: Context, retryAfter: number): Response {
  c.header('Retry-After', String(retryAfter))
  return c.json(
    {
      error: 'Too many email requests. Try again in a few minutes.',
      code: 'RATE_LIMITED',
      retry_after: retryAfter,
    },
    429
  )
}
