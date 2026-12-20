import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { checkEmailRateLimit, EMAIL_RATE_LIMITS } from './rateLimit'
import type { Env } from '../index'

class FakeKV {
  store = new Map<string, string>()
  async get(key: string) {
    return this.store.get(key) ?? null
  }
  async put(key: string, value: string) {
    this.store.set(key, value)
  }
}

function headers(ip: string) {
  return new Headers({ 'cf-connecting-ip': ip })
}

function makeEnv() {
  return { RELFI_RATE_LIMITS: new FakeKV() } as unknown as Env
}

describe('checkEmailRateLimit', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-18T00:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('allows up to the per-email limit and blocks the next request', async () => {
    const env = makeEnv()
    for (let i = 0; i < EMAIL_RATE_LIMITS.perEmail.limit; i++) {
      const res = await checkEmailRateLimit(env, headers('1.1.1.1'), 'a@b.com')
      expect(res.allowed).toBe(true)
    }
    const blocked = await checkEmailRateLimit(env, headers('2.2.2.2'), 'A@B.com')
    expect(blocked.allowed).toBe(false)
    expect(blocked.retryAfter).toBeGreaterThan(0)
  })

  it('blocks one IP after the per-IP limit across different emails', async () => {
    const env = makeEnv()
    for (let i = 0; i < EMAIL_RATE_LIMITS.perIp.limit; i++) {
      const res = await checkEmailRateLimit(env, headers('9.9.9.9'), `user${i}@b.com`)
      expect(res.allowed).toBe(true)
    }
    const blocked = await checkEmailRateLimit(env, headers('9.9.9.9'), 'fresh@b.com')
    expect(blocked.allowed).toBe(false)
  })

  it('allows requests again after the window ends', async () => {
    const env = makeEnv()
    for (let i = 0; i < EMAIL_RATE_LIMITS.perEmail.limit; i++) {
      await checkEmailRateLimit(env, headers('3.3.3.3'), 'c@d.com')
    }
    expect((await checkEmailRateLimit(env, headers('3.3.3.3'), 'c@d.com')).allowed).toBe(false)
    vi.advanceTimersByTime((EMAIL_RATE_LIMITS.perEmail.windowSeconds + 1) * 1000)
    expect((await checkEmailRateLimit(env, headers('3.3.3.3'), 'c@d.com')).allowed).toBe(true)
  })
})
