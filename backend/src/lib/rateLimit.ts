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

type Counter = { count: number; resetAt: number }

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

async function bump(kv: KVNamespace, key: string, rule: RateLimitRule): Promise<RateLimitResult> {
  const nowMs = Date.now()
  const windowMs = rule.windowSeconds * 1000
  let counter: Counter | null = null

  try {
    const raw = await kv.get(key)
    if (raw) counter = JSON.parse(raw) as Counter
  } catch {
    counter = null
  }

  if (!counter || typeof counter.resetAt !== 'number' || typeof counter.count !== 'number' || nowMs >= counter.resetAt) {
    counter = { count: 0, resetAt: nowMs + windowMs }
  }

  counter.count += 1
  const retryAfter = Math.max(1, Math.ceil((counter.resetAt - nowMs) / 1000))

  try {
    await kv.put(key, JSON.stringify(counter), { expirationTtl: retryAfter })
  } catch (e) {
    // A KV failure must not block sign-in or password reset emails.
    console.error('Rate limit store failed:', e)
    return { allowed: true, retryAfter: 0 }
  }

  return { allowed: counter.count <= rule.limit, retryAfter }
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
  const kv = env.RELFI_RATE_LIMITS
  if (!kv) return { allowed: true, retryAfter: 0 }

  const ip = clientIp(headers)
  const emailHash = await hashEmail(email)

  const [ipResult, emailResult] = await Promise.all([
    bump(kv, `rl:ip:${ip}`, EMAIL_RATE_LIMITS.perIp),
    bump(kv, `rl:email:${emailHash}`, EMAIL_RATE_LIMITS.perEmail),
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
