import { Hono } from 'hono'
import { cors } from 'hono/cors'
// import { csrf } from 'hono/csrf'
import { logger } from 'hono/logger'
import { authRoutes } from './routes/auth'
import { categoriesRoutes } from './routes/categories'
import { decksRoutes } from './routes/decks'
import { cardsRoutes } from './routes/cards'
import { roomsRoutes } from './routes/rooms'
import { voiceRoutes } from './routes/voice'
import { usersRoutes } from './routes/users'
import { wsTicketRoute } from './routes/ws-ticket'
import { uploadRoutes } from './routes/upload'
import { adminRoutes } from './routes/admin'
import { generateRoutes } from './routes/generate'
import { leaderboardRoutes } from './routes/leaderboard'
import type { JwtPayload } from './lib/jwt'

export type Env = {
  DB: D1Database
  RELFI_ROOM_CODES: KVNamespace
  RELFI_WS_TICKETS: KVNamespace
  RELFI_MAGIC_TOKENS: KVNamespace
  RELFI_RATE_LIMITS: KVNamespace
  ASSETS: R2Bucket
  ROOM_STATE: DurableObjectNamespace<import('./durable/RoomState').RoomState>
  /** Cloudflare Workers AI. Optional so local dev without the binding still runs. */
  AI?: { run: (model: string, input: unknown) => Promise<unknown> }
  JWT_SECRET: string
  ALPHAMINDS_AUTH_URL?: string
  /** Comma-separated allowlist of admin emails / @domains (see routes/auth.ts). */
  ADMIN_EMAILS?: string
  /** Extra allowed browser origins, comma separated. Wildcards like https://*.example.com work. */
  ALLOWED_ORIGINS?: string
  /** Cloudflare RealtimeKit voice table. Optional: voice returns 503 until set. */
  REALTIMEKIT_ACCOUNT_ID?: string
  REALTIMEKIT_APP_ID?: string
  REALTIMEKIT_API_TOKEN?: string
  /** Resend transactional email for magic links and password resets. */
  RESEND_API_KEY?: string
  RESEND_FROM?: string
  /** Public web address used in emailed links. */
  APP_URL?: string
  ENVIRONMENT: 'development' | 'production'
}

declare module 'hono' {
  interface ContextVariableMap {
    user: JwtPayload
  }
}

const app = new Hono<{ Bindings: Env }>()

app.use('*', logger())
function isAllowedOrigin(origin: string, env: Env): boolean {
  const allowed = [
    'https://relfigames.com',
    'https://www.relfigames.com',
    'https://rel-figame.com',
    'https://www.rel-figame.com',
    'https://*.alphaminds.com',
    'https://*.alphamindsdev.workers.dev',
    'https://*.workers.dev',
    'https://*.pages.dev',
    'http://localhost:5173',
    'http://localhost:3000',
    'http://localhost:8080',
    'http://127.0.0.1:5173',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:8080',
    ...(env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
  ]

  return allowed.some((entry) => {
    if (!entry.includes('*')) return origin === entry
    const [scheme, ...rest] = entry.split('://')
    const suffix = rest.join('://').replace('*', '')
    return origin.startsWith(`${scheme}://`) && origin.endsWith(suffix)
  })
}

app.use('*', cors({
  origin: (origin, c) => {
    if (!origin) return '*'
    return isAllowedOrigin(origin, c.env) ? origin : null
  },
  credentials: true,
}))
// app.use('*', csrf({ origin: (o) => true }))  // enable for production

app.onError((err, c) => {
  console.error('Unhandled API error:', err)
  return c.json(
    {
      error: 'The server hit an unexpected problem. Please try again.',
      code: 'SERVER_ERROR',
      detail: err instanceof Error ? err.message : String(err),
    },
    500
  )
})

app.notFound((c) => c.json({ error: 'API route not found', code: 'NOT_FOUND' }, 404))

app.get('/api/health', (c) => c.json({ status: 'ok', timestamp: Date.now() }))

app.route('/api/auth', authRoutes)
app.route('/api/categories', categoriesRoutes)
app.route('/api/decks', decksRoutes)
app.route('/api/decks', cardsRoutes)
app.route('/api/rooms', roomsRoutes)
app.route('/api/rooms', voiceRoutes)
app.route('/api/rooms', wsTicketRoute)
app.route('/api/users', usersRoutes)
app.route('/api/admin', adminRoutes)
app.route('/api/admin', generateRoutes)
app.route('/api/leaderboard', leaderboardRoutes)
app.route('/api', uploadRoutes)

export default app

export { RoomState } from './durable/RoomState'
