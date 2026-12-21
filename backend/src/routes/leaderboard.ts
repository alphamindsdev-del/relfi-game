import { Hono } from 'hono'
import { OptionalAuthMiddleware } from '../middleware/auth'
import type { Env } from '../index'

/**
 * Global leaderboard.
 *
 * Tokens are summed from every finished or running room. `period=week` limits
 * the sum to rooms created in the last 7 days, so the weekly board resets on its
 * own and a long time player cannot sit on old points.
 */
export const leaderboardRoutes = new Hono<{ Bindings: Env }>()

leaderboardRoutes.use('*', OptionalAuthMiddleware)

const WEEK_SECONDS = 7 * 24 * 60 * 60

type EntryRow = {
  id: string
  display_name: string
  avatar_url?: string | null
  tokens: number
  games: number
  correct: number
  answers: number
}

function periodSql(period: string) {
  // Rooms that never left the lobby put players on the board with 0 tokens.
  // Keep only rooms that started a round.
  if (period !== 'week') {
    return {
      join: 'JOIN rooms r ON r.id = rp.room_id',
      where: "r.status <> 'lobby'",
      params: [] as unknown[],
    }
  }
  return {
    join: 'JOIN rooms r ON r.id = rp.room_id',
    where: "r.status <> 'lobby' AND r.created_at >= ?",
    params: [Math.floor(Date.now() / 1000) - WEEK_SECONDS] as unknown[],
  }
}

leaderboardRoutes.get('/', async (c) => {
  const period = c.req.query('period') === 'week' ? 'week' : 'all'
  const limit = Math.max(1, Math.min(100, Number(c.req.query('limit')) || 50))
  const { join, where, params } = periodSql(period)

  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.display_name, u.avatar_url,
       COALESCE(p.tokens, 0) AS tokens,
       COALESCE(p.games, 0) AS games,
       COALESCE(a.correct, 0) AS correct,
       COALESCE(a.answers, 0) AS answers
     FROM users u
     JOIN (
       SELECT rp.user_id, SUM(rp.total_tokens) AS tokens, COUNT(DISTINCT rp.room_id) AS games
       FROM room_players rp
       JOIN users gu ON gu.id = rp.user_id AND gu.is_guest = 0
       ${join}
       WHERE ${where}
       GROUP BY rp.user_id
     ) p ON p.user_id = u.id
     LEFT JOIN (
       SELECT ra.user_id,
         SUM(CASE WHEN ra.is_correct = 1 THEN 1 ELSE 0 END) AS correct,
         COUNT(*) AS answers
       FROM round_answers ra
       GROUP BY ra.user_id
     ) a ON a.user_id = u.id
     WHERE u.is_guest = 0
     ORDER BY tokens DESC, u.display_name COLLATE NOCASE ASC
     LIMIT ?`
  )
    .bind(...params, limit)
    .all<EntryRow>()

  const entries = (results || []).map((row, index) => ({
    ...row,
    avatar_url: row.avatar_url || null,
    rank: index + 1,
  }))

  const totals = await c.env.DB.prepare(
    `SELECT COUNT(DISTINCT rp.user_id) AS players,
       COALESCE(SUM(rp.total_tokens), 0) AS tokens
     FROM room_players rp
     JOIN users gu ON gu.id = rp.user_id AND gu.is_guest = 0
     ${join}
     WHERE ${where}`
  )
    .bind(...params)
    .first<{ players: number; tokens: number }>()

  let me = null
  const user = c.get('user')
  if (user?.user_id) {
    const meRow = await c.env.DB.prepare('SELECT is_guest FROM users WHERE id = ?')
      .bind(user.user_id)
      .first<{ is_guest?: number }>()
    if (meRow?.is_guest) {
      return c.json({
        period,
        entries,
        me: null,
        total_players: totals?.players || 0,
        total_tokens: totals?.tokens || 0,
        updated_at: Date.now(),
      })
    }
    const mine = await c.env.DB.prepare(
      `SELECT COALESCE(SUM(rp.total_tokens), 0) AS tokens,
         COUNT(DISTINCT rp.room_id) AS games
       FROM room_players rp
       ${join}
       WHERE ${where} AND rp.user_id = ?`
    )
      .bind(...params, user.user_id)
      .first<{ tokens: number; games: number }>()

    const myTokens = mine?.tokens || 0
    const myGames = mine?.games || 0

    if (myGames > 0) {
      const stats = await c.env.DB.prepare(
        `SELECT u.id, u.display_name, u.avatar_url,
           COALESCE(a.correct, 0) AS correct,
           COALESCE(a.answers, 0) AS answers
         FROM users u
         LEFT JOIN (
           SELECT ra.user_id,
             SUM(CASE WHEN ra.is_correct = 1 THEN 1 ELSE 0 END) AS correct,
             COUNT(*) AS answers
           FROM round_answers ra
           GROUP BY ra.user_id
         ) a ON a.user_id = u.id
         WHERE u.id = ?`
      )
        .bind(user.user_id)
        .first<{ id: string; display_name: string; avatar_url?: string | null; correct: number; answers: number }>()

      if (stats) {
        // Same order as the list: tokens first, then the display name.
        const ahead = await c.env.DB.prepare(
          `SELECT COUNT(*) AS ahead FROM (
             SELECT rp.user_id, SUM(rp.total_tokens) AS tokens, u.display_name
             FROM room_players rp
             ${join}
             JOIN users u ON u.id = rp.user_id AND u.is_guest = 0
             WHERE ${where}
             GROUP BY rp.user_id
             HAVING tokens > ? OR (tokens = ? AND lower(u.display_name) < lower(?))
           )`
        )
          .bind(...params, myTokens, myTokens, stats.display_name)
          .first<{ ahead: number }>()

        me = {
          ...stats,
          avatar_url: stats.avatar_url || null,
          tokens: myTokens,
          games: myGames,
          rank: (ahead?.ahead || 0) + 1,
        }
      }
    }
  }

  return c.json({
    period,
    entries,
    me,
    total_players: totals?.players || 0,
    total_tokens: totals?.tokens || 0,
    updated_at: Date.now(),
  })
})
