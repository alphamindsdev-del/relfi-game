import { Hono } from 'hono'
import { zValidator } from '@hono/zod-validator'
import { updateProfileSchema } from '../lib/validation'
import { AuthMiddleware } from '../middleware/auth'
import type { Env } from '../index'

export const usersRoutes = new Hono<{ Bindings: Env }>()

usersRoutes.get('/me', AuthMiddleware, async (c) => {
  const user = c.get('user')
  const profile = await c.env.DB.prepare(
    'SELECT id, display_name, email, avatar_url, role, created_at FROM users WHERE id = ?'
  ).bind(user.user_id).first()

  if (!profile) return c.json({ error: 'User not found', code: 'NOT_FOUND' }, 404)
  return c.json(profile)
})

usersRoutes.patch('/me', AuthMiddleware, zValidator('json', updateProfileSchema), async (c) => {
  const user = c.get('user')
  const data = c.req.valid('json')

  const updates: string[] = []
  const values: unknown[] = []

  for (const [key, value] of Object.entries(data)) {
    if (value !== undefined) {
      updates.push(`${key} = ?`)
      values.push(value)
    }
  }

  if (updates.length > 0) {
    values.push(user.user_id)
    await c.env.DB.prepare(
      `UPDATE users SET ${updates.join(', ')} WHERE id = ?`
    ).bind(...values).run()
  }

  const profile = await c.env.DB.prepare(
    'SELECT id, display_name, email, avatar_url, role, created_at FROM users WHERE id = ?'
  ).bind(user.user_id).first()

  return c.json(profile)
})

async function loadStats(db: D1Database, userId: string) {
  // Separate subqueries keep the numbers honest: joining rooms and answers in
  // one query multiplies tokens by the number of answers.
  const gameplay = await db.prepare(
    `SELECT
       COUNT(DISTINCT rp.room_id) AS games_played,
       COALESCE(SUM(rp.total_tokens), 0) AS lifetime_tokens
     FROM room_players rp
     JOIN rooms r ON r.id = rp.room_id
     WHERE rp.user_id = ? AND r.status <> 'lobby'`
  )
    .bind(userId)
    .first<{ games_played: number; lifetime_tokens: number }>()

  const answers = await db.prepare(
    `SELECT
       COALESCE(SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END), 0) AS correct_answers,
       COUNT(*) AS total_answers
     FROM round_answers
     WHERE user_id = ?`
  )
    .bind(userId)
    .first<{ correct_answers: number; total_answers: number }>()

  const seer = await db.prepare(
    `SELECT
       COUNT(*) AS seer_rounds,
       COALESCE(SUM(CASE WHEN ra.is_correct = 1 THEN 1 ELSE 0 END), 0) AS seer_correct
     FROM rounds r
     JOIN round_answers ra ON ra.round_id = r.id AND ra.user_id = r.seer_user_id
     WHERE r.seer_user_id = ?`
  )
    .bind(userId)
    .first<{ seer_rounds: number; seer_correct: number }>()

  const gamesPlayed = gameplay?.games_played || 0
  const lifetimeTokens = gameplay?.lifetime_tokens || 0

  return {
    games_played: gamesPlayed,
    lifetime_tokens: lifetimeTokens,
    avg_tokens_per_game: gamesPlayed > 0 ? lifetimeTokens / gamesPlayed : 0,
    correct_answers: answers?.correct_answers || 0,
    total_answers: answers?.total_answers || 0,
    seer_rounds: seer?.seer_rounds || 0,
    seer_correct: seer?.seer_correct || 0,
  }
}

usersRoutes.get('/me/stats', AuthMiddleware, async (c) => {
  const user = c.get('user')
  return c.json(await loadStats(c.env.DB, user.user_id))
})

/**
 * Profile card: lifetime stats plus the player's place on the global board.
 * Rank tiers live on the client, so they can be drawn as a full ladder.
 */
usersRoutes.get('/me/profile', AuthMiddleware, async (c) => {
  const user = c.get('user')
  const stats = await loadStats(c.env.DB, user.user_id)

  const ahead = await c.env.DB.prepare(
    `SELECT COUNT(*) AS ahead FROM (
       SELECT rp.user_id, SUM(rp.total_tokens) AS tokens
       FROM room_players rp
       JOIN users gu ON gu.id = rp.user_id AND gu.is_guest = 0
       JOIN rooms r ON r.id = rp.room_id
       WHERE r.status <> 'lobby'
       GROUP BY rp.user_id
       HAVING tokens > ?
     )`
  )
    .bind(stats.lifetime_tokens)
    .first<{ ahead: number }>()

  const totals = await c.env.DB.prepare(
    `SELECT COUNT(DISTINCT rp.user_id) AS players
     FROM room_players rp
     JOIN users gu ON gu.id = rp.user_id AND gu.is_guest = 0
     JOIN rooms r ON r.id = rp.room_id
     WHERE r.status <> 'lobby'`
  ).first<{ players: number }>()

  return c.json({
    ...stats,
    accuracy:
      stats.total_answers > 0
        ? Math.round((stats.correct_answers / stats.total_answers) * 100)
        : 0,
    global_rank: stats.games_played > 0 ? (ahead?.ahead || 0) + 1 : null,
    total_players: totals?.players || 0,
  })
})
