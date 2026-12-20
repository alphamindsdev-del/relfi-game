import { Hono } from 'hono'
import { AuthMiddleware } from '../middleware/auth'
import type { Env } from '../index'
import { storeGet } from '../lib/store'
import {
  addVoiceParticipant,
  ensureVoicePreset,
  isVoiceConfigured,
  RealtimeKitError,
  VOICE_PRESET_NAME,
} from '../lib/realtimekit'

export const voiceRoutes = new Hono<{ Bindings: Env }>()

/**
 * POST /api/rooms/:code/voice
 *
 * Returns a short-lived RealtimeKit participant token for the caller. Only a
 * player who is actually seated in the room can ask for one. The room's
 * meeting id is kept in the room Durable Object, so everyone in the game
 * joins the same voice table.
 */
voiceRoutes.post('/:code/voice', AuthMiddleware, async (c) => {
  const code = c.req.param('code').toUpperCase()
  const user = c.get('user')
  const env = c.env

  if (!isVoiceConfigured(env)) {
    return c.json(
      { error: 'Voice table is not set up yet.', code: 'VOICE_NOT_CONFIGURED' },
      503
    )
  }

  const roomId = await storeGet(env.DB, `code:${code}`)
  if (!roomId) {
    return c.json({ error: 'Room not found', code: 'ROOM_NOT_FOUND' }, 404)
  }

  const room = (await env.DB.prepare(
    'SELECT id, host_user_id FROM rooms WHERE id = ?'
  )
    .bind(roomId)
    .first()) as { id: string; host_user_id: string } | null
  if (!room) {
    return c.json({ error: 'Room not found', code: 'ROOM_NOT_FOUND' }, 404)
  }

  const member = await env.DB.prepare(
    'SELECT 1 AS ok FROM room_players WHERE room_id = ? AND user_id = ? AND left_at IS NULL'
  )
    .bind(roomId, user.user_id)
    .first()
  if (!member && room.host_user_id !== user.user_id) {
    return c.json({ error: 'You are not in this room.', code: 'FORBIDDEN' }, 403)
  }

  const profile = (await env.DB.prepare('SELECT display_name FROM users WHERE id = ?')
    .bind(user.user_id)
    .first()) as { display_name?: string } | null
  const displayName = profile?.display_name?.trim() || 'Player'

  try {
    await ensureVoicePreset(env)

    const stub = env.ROOM_STATE.get(env.ROOM_STATE.idFromName(roomId))
    let meetingId = await stub.ensureVoiceMeeting(`REL·FI room ${code}`)

    const issueToken = () =>
      addVoiceParticipant(env, meetingId, {
        name: displayName,
        customId: `${user.user_id}-${crypto.randomUUID()}`,
      })

    let token: string
    try {
      token = await issueToken()
    } catch (err) {
      // A long-idle RealtimeKit meeting can stop accepting participants.
      // Replace only that room's meeting, then try one more time.
      if (
        err instanceof RealtimeKitError &&
        err.status >= 400 &&
        err.status < 500 &&
        err.status !== 401 &&
        err.status !== 403
      ) {
        await stub.resetVoiceMeeting()
        meetingId = await stub.ensureVoiceMeeting(`REL·FI room ${code}`)
        token = await issueToken()
      } else {
        throw err
      }
    }

    return c.json({ token, meeting_id: meetingId, preset: VOICE_PRESET_NAME })
  } catch (err) {
    console.error('voice token error', err)
    return c.json(
      { error: 'Could not start the voice table. Please try again.', code: 'VOICE_UNAVAILABLE' },
      502
    )
  }
})
