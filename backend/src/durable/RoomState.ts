import { DurableObject } from 'cloudflare:workers'
import { computeScores, type Mode, type Decision } from './scoring'
import { createVoiceMeeting } from '../lib/realtimekit'
import { storeGet, storeDelete } from '../lib/store'

export type Phase = 'lobby' | 'role_assignment' | 'statement_revealed' | 'reveal' | 'leaderboard' | 'game_ended'

interface PlayerState {
  userId: string
  displayName: string
  avatarUrl?: string
  connected: boolean
  ready: boolean
  role?: 'seer' | 'skeptic' | 'solo'
  locked: boolean
  pick?: string
  decision?: Decision
  trustedSeerId?: string
  tokens: number
  disconnectedAt?: number
  /** A house bot: lives only in room memory, never in D1 or the board. */
  isBot?: boolean
}

interface CardData {
  id: string
  statement_text: string
  statement_image_url?: string
  statement_video_url?: string
  correct_category_id: string
  clue_variant: string
  clue_payload?: string
  clue_type: string
  clue_content?: string
  friction_explanation?: string
}

interface RoomStorage {
  roomId: string
  deckId: string
  mode: Mode
  hostUserId: string
  code: string
  phase: Phase
  players: PlayerState[]
  roundIndex: number
  maxRounds: number
  cardIds: string[]
  currentCardId?: string
  statementText?: string
  statementImageUrl?: string
  statementVideoUrl?: string
  correctCategoryId?: string
  frictionExplanation?: string
  currentRoundNumber?: number
  categoryOptions: { id: string; name: string; color_hex: string; icon_key?: string; short_code?: string }[]
  seerIndex: number
  timerEnd?: number
  roundStartTime?: number
  initialized: boolean
  timerSeconds: number
  /** Kept so a player who reloads on the reveal still sees the answer. */
  lastReveal?: {
    correctCategoryId: string
    correctCategoryName?: string
    perPlayerAnswers: any[]
    frictionExplanation?: string
    tokensAwarded: Record<string, number>
  }
}

type ServerEvent =
  | { type: 'room:state'; state: any }
  | { type: 'player:joined'; userId: string; displayName: string; avatarUrl?: string; ready?: boolean }
  | { type: 'player:profile'; userId: string; displayName: string; avatarUrl?: string }
  | { type: 'player:left'; userId: string }
  | { type: 'player:connection'; userId: string; status: 'connected' | 'disconnected' | 'reconnecting' }
  | { type: 'player:ready_state'; userId: string; ready: boolean }
  | { type: 'round:role_assigned'; role: 'seer' | 'skeptic' | 'solo' }
  | { type: 'round:started'; roundNumber: number; statementText: string; statementImageUrl?: string; statementVideoUrl?: string; categoryOptions: any[]; timerSeconds: number; timerEnd?: number; maxRounds?: number; roles?: Record<string, 'seer' | 'skeptic' | 'solo'> }
  | { type: 'seer:clue'; clueVariant: string; cluePayload?: string; clueType?: string; clueContent?: string }
  | { type: 'round:timer_tick'; secondsRemaining: number }
  | { type: 'player:locked'; userId: string; pick?: string }
  | { type: 'seer:pick_revealed'; userId: string; pick: string }
  | { type: 'round:reveal'; correctCategoryId: string; correctCategoryName?: string; perPlayerAnswers: any[]; frictionExplanation?: string; tokensAwarded: Record<string, number> }
  | { type: 'leaderboard:update'; standings: any[] }
  | { type: 'game:ended'; finalStandings: any[] }
  | { type: 'lobby:countdown'; seconds: number }
  | { type: 'host:changed'; hostUserId: string }
  | { type: 'phase:changed'; phase: Phase; seconds?: number; timerEnd?: number; maxRounds?: number }
  | { type: 'error'; code: string; message: string }

const BOT_NAMES = ['Milo', 'Nora', 'Theo', 'Ivy', 'Remy']

export class RoomState extends DurableObject {
  storage: RoomStorage
  env: any
  private sockets: Map<string, WebSocket> = new Map()
  private spectatorSockets: Set<WebSocket> = new Set()
  private voiceMeetingPromise: Promise<string> | null = null

  constructor(ctx: DurableObjectState, env: any) {
    super(ctx, env)
    this.env = env
    this.storage = {
      roomId: '',
      deckId: '',
      mode: 'seer_skeptic',
      hostUserId: '',
      code: '',
      phase: 'lobby',
      players: [],
      roundIndex: 0,
      maxRounds: 10,
      cardIds: [],
      categoryOptions: [],
      seerIndex: 0,
      initialized: false,
      timerSeconds: 45,
    }
  }

  /**
   * One RealtimeKit meeting per game room. The promise guard makes two
   * simultaneous "join voice" taps share a single create call.
   */
  async ensureVoiceMeeting(title: string): Promise<string> {
    const existing = await this.ctx.storage.get<string>('voiceMeetingId')
    if (existing) return existing

    if (!this.voiceMeetingPromise) {
      this.voiceMeetingPromise = (async () => {
        const meetingId = await createVoiceMeeting(this.env, title)
        await this.ctx.storage.put('voiceMeetingId', meetingId)
        return meetingId
      })().finally(() => {
        this.voiceMeetingPromise = null
      })
    }
    return this.voiceMeetingPromise
  }

  /** Drop a stale meeting id so the next request starts a fresh voice table. */
  async resetVoiceMeeting(): Promise<void> {
    this.voiceMeetingPromise = null
    await this.ctx.storage.delete('voiceMeetingId')
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)

    if (url.pathname.endsWith('/spectate') && request.headers.get('Upgrade') === 'websocket') {
      return this.handleSpectatorWebSocket(request)
    }

    if (request.headers.get('Upgrade') === 'websocket') {
      return this.handleWebSocket(request)
    }

    return new Response('Not found', { status: 404 })
  }

  async initializeFromD1(roomId: string) {
    if (this.storage.initialized) return

    // If the DO was evicted and cold-started, restore the full in-memory
    // game state (phase, roles, picks, seerIndex, ...) from durable
    // storage so a live game never silently resets to the lobby.
    await this.restore(roomId)
    if (this.storage.initialized) return

    const db = this.env.DB
    const room = await db.prepare(
      `SELECT r.*, d.title as deck_title FROM rooms r JOIN decks d ON r.deck_id = d.id WHERE r.id = ?`
    ).bind(roomId).first() as any

    if (!room) throw new Error('Room not found')

    const deckCats = await db.prepare(
      `SELECT c.id, c.name, c.color_hex, c.icon_key, c.short_code FROM categories c
       JOIN deck_categories dc ON c.id = dc.category_id
       WHERE dc.deck_id = ? AND c.is_active = 1`
    ).bind(room.deck_id).all()

    const deckCards = await db.prepare(
      'SELECT id FROM statement_cards WHERE deck_id = ? AND is_active = 1 ORDER BY sort_order ASC'
    ).bind(room.deck_id).all()

    const existingPlayers = await db.prepare(
      'SELECT user_id, total_tokens FROM room_players WHERE room_id = ? AND left_at IS NULL'
    ).bind(roomId).all()

    this.storage.roomId = room.id
    this.storage.deckId = room.deck_id
    this.storage.mode = room.mode as Mode
    this.storage.hostUserId = room.host_user_id
    this.storage.code = room.room_code
    this.storage.categoryOptions = (deckCats.results || []) as any[]
    this.storage.cardIds = (deckCards.results || []).map((r: any) => r.id)

    // Fisher-Yates shuffle so card order is unpredictable
    for (let i = this.storage.cardIds.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.storage.cardIds[i], this.storage.cardIds[j]] = [this.storage.cardIds[j], this.storage.cardIds[i]]
    }

    this.storage.maxRounds = Math.min(this.storage.cardIds.length, 10)

    for (const p of (existingPlayers.results || []) as any[]) {
      const info = await this.fetchAndSetUserInfo(p.user_id)
      this.storage.players.push({
        userId: p.user_id,
        displayName: info?.displayName || `Player ${p.user_id.slice(0, 4)}`,
        avatarUrl: info?.avatarUrl,
        connected: false,
        ready: false,
        locked: false,
        tokens: p.total_tokens || 0,
      })
    }

    this.storage.initialized = true
    await this.persist()
  }

  private async persist() {
    try {
      await this.ctx.storage.put('state', JSON.stringify(this.storage))
    } catch {}
  }

  private async restore(roomId: string) {
    try {
      const saved = await this.ctx.storage.get<string>('state')
      if (!saved) return
      const parsed = JSON.parse(saved) as RoomStorage
      // Only restore state belonging to this room. Sockets are fresh after a
      // wakeup, so connection flags must be reset for the clients to rejoin.
      if (!parsed.roomId || parsed.roomId !== roomId) return
      for (const p of parsed.players) {
        p.connected = false
        p.disconnectedAt = undefined
      }
      this.storage = { ...this.storage, ...parsed }
    } catch {}
  }

  async handleSpectatorWebSocket(request: Request): Promise<Response> {
    const pair = new WebSocketPair()
    const [client, server] = Object.values(pair)
    server.accept()

    const url = new URL(request.url)
    const code = url.searchParams.get('code') || ''
    const roomId = await storeGet(this.env.DB, `code:${code.toUpperCase()}`)
    if (!roomId) {
      server.close(4001, 'Room not found')
      return new Response(null, { status: 101, webSocket: client })
    }

    try {
      await this.initializeFromD1(roomId)
    } catch {
      server.close(4001, 'Room not found')
      return new Response(null, { status: 101, webSocket: client })
    }

    this.spectatorSockets.add(server)

    this.sendTo(server, { type: 'room:state', state: this.getSpectatorState() })

    server.addEventListener('close', () => {
      this.spectatorSockets.delete(server)
    })

    return new Response(null, { status: 101, webSocket: client })
  }

  async handleWebSocket(request: Request): Promise<Response> {
    const pair = new WebSocketPair()
    const [client, server] = Object.values(pair)
    server.accept()

    const ticket = new URL(request.url).searchParams.get('ticket')
    let userId = ''
    let roomId = ''

    if (ticket) {
      const ticketData = await storeGet(this.env.DB, `ticket:${ticket}`)
      if (ticketData) {
        const parsed = JSON.parse(ticketData)
        userId = parsed.user_id
        roomId = parsed.room_id
        await storeDelete(this.env.DB, `ticket:${ticket}`)
      }
    }

    if (!userId || !roomId) {
      server.close(4001, 'Invalid ticket')
      return new Response(null, { status: 101, webSocket: client })
    }

    try {
      await this.initializeFromD1(roomId)
    } catch (e) {
      server.close(4001, 'Room not found')
      return new Response(null, { status: 101, webSocket: client })
    }

    let seerNeedsClue = false
    let isNewPlayer = false

    this.ctx.storage.transactionSync(() => {
      const existing = this.storage.players.find((p) => p.userId === userId)

      if (existing) {
        existing.connected = true
        existing.disconnectedAt = undefined
        this.broadcast({ type: 'player:connection', userId, status: 'reconnecting' })

        if ((existing.role === 'seer' || existing.role === 'solo') && this.storage.phase === 'statement_revealed') {
          seerNeedsClue = true
        }
      } else {
        const player: PlayerState = {
          userId,
          displayName: `Player ${this.storage.players.length + 1}`,
          connected: true,
          ready: true,
          locked: false,
          tokens: 0,
        }
        // A player who joins while a round is running takes a seat right away:
        // in solo they answer alone, in Seer modes they join as a skeptic.
        if (this.storage.phase === 'statement_revealed') {
          player.role = this.storage.mode === 'solo' ? 'solo' : 'skeptic'
        }
        this.storage.players.push(player)
        isNewPlayer = true
        this.broadcast({ type: 'player:joined', userId, displayName: player.displayName, avatarUrl: player.avatarUrl, ready: player.ready })
      }
    })

    // Resolve the account name before the room snapshot goes out, otherwise the
    // first paint (and everyone else's player list) shows "Player 3".
    if (isNewPlayer) {
      const info = await this.fetchAndSetUserInfo(userId)
      if (info) {
        const joined = this.storage.players.find((p) => p.userId === userId)
        if (joined) {
          joined.displayName = info.displayName
          joined.avatarUrl = info.avatarUrl
        }
        this.broadcast({
          type: 'player:profile',
          userId,
          displayName: info.displayName,
          avatarUrl: info.avatarUrl,
        })
      }
    }

    await this.persist()

    if (seerNeedsClue) {
      await this.sendSeerClue(server)
    }

    const oldSocket = this.sockets.get(userId)
    if (oldSocket && oldSocket.readyState !== WebSocket.CLOSED && oldSocket.readyState !== WebSocket.CLOSING) {
      try { oldSocket.close(1000, 'Replaced by new connection') } catch {}
    }

    this.sockets.set(userId, server)

    this.sendTo(server, { type: 'room:state', state: this.getSanitizedState() })

    // A reload on the reveal must not leave the player on "Revealing the answer...".
    if (this.storage.phase === 'reveal' && this.storage.lastReveal) {
      this.sendTo(server, { type: 'round:reveal', ...this.storage.lastReveal })
    }

    // A late joiner who lands mid-round gets the full round package so they
    // can play the rest of the round, not sit on a blank screen.
    if (isNewPlayer && this.storage.phase === 'statement_revealed') {
      const joined = this.storage.players.find((p) => p.userId === userId)
      if (joined?.role) {
        this.sendTo(server, { type: 'round:role_assigned', role: joined.role })
      }
      await this.sendCurrentRound(server)
      if (joined?.role === 'seer' || joined?.role === 'solo') {
        await this.sendSeerClue(server)
      }
    }

    server.addEventListener('message', async (msg: MessageEvent) => {
      try {
        const event = JSON.parse(msg.data as string)
        await this.handleClientEvent(event, userId, server)
      } catch {
        this.sendTo(server, { type: 'error', code: 'INVALID_MESSAGE', message: 'Invalid message format' })
      }
    })

    server.addEventListener('close', () => {
      if (this.sockets.get(userId) === server) {
        this.sockets.delete(userId)
        this.handleDisconnect(userId)
      }
    })

    return new Response(null, { status: 101, webSocket: client })
  }

  async handleClientEvent(event: any, userId: string, server: WebSocket) {
    switch (event.type) {
      case 'player:ready': {
        const player = this.storage.players.find((p) => p.userId === userId)
        if (player) {
          player.ready = !player.ready
          this.broadcast({ type: 'player:ready_state', userId, ready: player.ready })
        }
        break
      }

      case 'host:start_game': {
        if (userId !== this.storage.hostUserId) {
          this.sendTo(server, { type: 'error', code: 'FORBIDDEN', message: 'Only host can start the game' })
          return
        }
        const connectedPlayers = this.storage.players.filter((p) => p.connected)
        const count = connectedPlayers.length
        const mode = this.storage.mode

        if (mode === 'solo') {
          if (count < 1) {
            this.sendTo(server, { type: 'error', code: 'NOT_ENOUGH_PLAYERS', message: 'Need at least 1 connected player for Solo mode' })
            return
          }
        } else if (mode === 'seer_skeptic') {
          if (count !== 2) {
            this.sendTo(server, { type: 'error', code: 'WRONG_PLAYER_COUNT', message: 'Seer & Skeptic mode requires exactly 2 players' })
            return
          }
        } else if (mode === 'multiplayer_seer') {
          if (count < 3 || count > 6) {
            this.sendTo(server, { type: 'error', code: 'WRONG_PLAYER_COUNT', message: 'Multiplayer Seer mode requires between 3 and 6 players' })
            return
          }
        }

        const nonHostReady = connectedPlayers.filter((p) => p.userId !== this.storage.hostUserId).every((p) => p.ready)
        if (mode !== 'solo' && !nonHostReady) {
          this.sendTo(server, { type: 'error', code: 'NOT_READY', message: 'All players must be ready to start' })
          return
        }
        await this.startGame()
        break
      }

      case 'host:add_bot': {
        if (userId !== this.storage.hostUserId) return
        if (this.storage.phase !== 'lobby') return
        if (this.storage.players.length >= 6) return
        const used = new Set(this.storage.players.map((p) => p.displayName))
        const name =
          BOT_NAMES.find((n) => !used.has(n)) ||
          `Bot ${this.storage.players.filter((p) => p.isBot).length + 1}`
        const bot: PlayerState = {
          userId: `bot-${crypto.randomUUID()}`,
          displayName: name,
          connected: true,
          ready: true,
          locked: false,
          tokens: 0,
          isBot: true,
        }
        this.storage.players.push(bot)
        this.broadcast({ type: 'player:joined', userId: bot.userId, displayName: bot.displayName, ready: bot.ready })
        this.broadcast({ type: 'room:state', state: this.getSanitizedState() })
        break
      }

      case 'host:set_timer': {
        if (userId !== this.storage.hostUserId) return
        const secs = Math.max(10, Math.min(120, event.seconds || 45))
        this.storage.timerSeconds = secs
        this.broadcast({ type: 'phase:changed', phase: this.storage.phase, seconds: secs })
        break
      }

      case 'host:set_max_rounds': {
        if (userId !== this.storage.hostUserId) return
        const cap = Math.max(1, this.storage.cardIds.length)
        const rounds = Math.max(1, Math.min(parseInt(event.rounds, 10) || cap, cap))
        this.storage.maxRounds = rounds
        this.broadcast({ type: 'phase:changed', phase: this.storage.phase, maxRounds: rounds })
        break
      }

      case 'host:advance_round': {
        if (userId !== this.storage.hostUserId) return
        if (this.storage.phase === 'reveal') await this.goToLeaderboard()
        else if (this.storage.phase === 'leaderboard') await this.startNextRound()
        break
      }

      case 'host:force_reveal': {
        if (userId !== this.storage.hostUserId) return
        if (this.storage.phase !== 'statement_revealed') return
        this.ctx.storage.deleteAlarm()
        for (const p of this.storage.players) {
          if (!p.locked && p.connected) {
            // Lock what they actually have. Never invent an answer: an empty
            // pick is scored as a miss, which is what a timeout means.
            p.locked = true
            p.decision = p.decision || (p.role === 'seer' ? undefined : 'solo')
          }
        }
        await this.doReveal()
        break
      }

      case 'host:end_game': {
        if (userId !== this.storage.hostUserId) return
        this.storage.phase = 'game_ended'
        const standings = this.getStandings()
        this.broadcast({ type: 'game:ended', finalStandings: standings })
        await this.flushToD1()
        break
      }

      case 'player:lock_answer': {
        const player = this.storage.players.find((p) => p.userId === userId)
        if (!player || player.locked) return
        // Single answering phase: everyone locks here (seer and followers alike)
        if (this.storage.phase !== 'statement_revealed') return
        player.locked = true
        player.pick = event.category_id
        player.decision = event.decision || undefined
        player.trustedSeerId = event.trusted_seer_id || undefined

        // A "follow" lock must mirror the seer's actual pick so the score and
        // the revealed answer stay consistent with the seer's choice.
        if (player.role === 'seer') {
          this.broadcast({ type: 'seer:pick_revealed', userId, pick: event.category_id })
        } else if (player.decision === 'follow') {
          const seers = this.storage.players.filter((p) => p.role === 'seer' && p.pick)
          const seer = this.storage.players.find(
            (p) => p.userId === player.trustedSeerId && p.role === 'seer'
          ) || seers[0]
          if (seer?.pick) {
            player.pick = seer.pick
            player.trustedSeerId = seer.userId
          }
        }
        // Only the Seer's pick is public during the round — everyone else keeps
        // their answer private until the reveal.
        this.broadcast({
          type: 'player:locked',
          userId,
          pick: player.role === 'seer' ? player.pick : undefined,
        })

        const connected = this.storage.players.filter((p) => p.connected)
        const allLocked = connected.length === 0 || connected.every((p) => p.locked)
        if (allLocked) await this.doReveal()
        break
      }
    }

    await this.persist()
  }

  async startGame() {
    if (this.storage.cardIds.length === 0) {
      this.broadcast({ type: 'error', code: 'NO_CARDS', message: 'Deck has no cards' })
      return
    }

    // Never deal a question to someone who has already seen its answer. Each
    // player's past answers live in D1, so a fresh room still remembers what
    // that player has learned. If every card is spent, play the full deck again
    // rather than leaving the table with nothing to answer.
    const humans = this.storage.players
      .filter((p) => p.connected && !p.isBot)
      .map((p) => p.userId)
    if (humans.length > 0) {
      try {
        const marks = humans.map(() => '?').join(',')
        const seenRows = await this.env.DB.prepare(
          `SELECT DISTINCT r.statement_card_id AS card_id
           FROM round_answers ra
           JOIN rounds r ON r.id = ra.round_id
           WHERE ra.user_id IN (${marks})`
        )
          .bind(...humans)
          .all()
        const seen = new Set((seenRows.results || []).map((row: any) => row.card_id))
        const unseen = this.storage.cardIds.filter((id) => !seen.has(id))
        if (unseen.length > 0) {
          for (let i = unseen.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1))
            ;[unseen[i], unseen[j]] = [unseen[j], unseen[i]]
          }
          this.storage.cardIds = unseen
          this.storage.maxRounds = Math.max(1, Math.min(this.storage.maxRounds, unseen.length))
        }
      } catch (e) {
        console.error('Could not filter seen cards:', e)
      }
    }

    this.storage.roundIndex = 0
    await this.startNextRound()
  }

  private static HOUSEKEEPING_MS = 15000

  /** How long a disconnected host keeps the room before it is handed over. */
  private static HOST_GRACE_MS = 60000

  private transferHostIfNeeded() {
    if (this.storage.phase === 'game_ended') return

    const host = this.storage.players.find((p) => p.userId === this.storage.hostUserId)
    if (host?.connected) return

    // A refresh or a dropped tunnel must not cost the host the room. Only hand
    // over once they have been gone for the full grace window.
    if (host?.disconnectedAt && Date.now() - host.disconnectedAt < RoomState.HOST_GRACE_MS) return

    const replacement = this.storage.players.find((p) => p.connected && !p.isBot)
    if (replacement) {
      this.storage.hostUserId = replacement.userId
      this.broadcast({ type: 'host:changed', hostUserId: replacement.userId })
      this.env.DB.prepare('UPDATE rooms SET host_user_id = ? WHERE id = ?')
        .bind(replacement.userId, this.storage.roomId).run().catch(() => {})
    }
  }

  async startNextRound() {
    if (this.storage.roundIndex >= this.storage.maxRounds) {
      this.storage.phase = 'game_ended'
      const standings = this.getStandings()
      this.broadcast({ type: 'game:ended', finalStandings: standings })
      await this.flushToD1()
      return
    }

    const cardId = this.storage.cardIds[this.storage.roundIndex]
    this.storage.currentCardId = cardId

    const db = this.env.DB
    const card = await db.prepare(
      'SELECT * FROM statement_cards WHERE id = ?'
    ).bind(cardId).first() as CardData | null

    if (!card) return

    this.storage.statementText = card.statement_text
    this.storage.statementImageUrl = card.statement_image_url || ''
    this.storage.statementVideoUrl = card.statement_video_url || ''
    this.storage.correctCategoryId = card.correct_category_id
    this.storage.frictionExplanation = card.friction_explanation || ''
    this.storage.currentRoundNumber = this.storage.roundIndex + 1

    for (const player of this.storage.players) {
      player.locked = false
      player.pick = undefined
      player.decision = undefined
      player.trustedSeerId = undefined
      player.role = undefined
    }

    this.storage.phase = 'role_assignment'
    this.assignRoles()

    for (const player of this.storage.players) {
      if (!player.connected) continue
      const ws = this.sockets.get(player.userId)
      if (ws && player.role) {
        this.sendTo(ws, { type: 'round:role_assigned', role: player.role })
      }
    }

    this.storage.phase = 'statement_revealed'
    this.storage.roundStartTime = Date.now()
    this.storage.timerEnd = Date.now() + this.storage.timerSeconds * 1000
    await this.env.DB.prepare("UPDATE rooms SET status = 'in_progress' WHERE id = ? AND status = 'lobby'")
      .bind(this.storage.roomId).run().catch(() => {})

    this.broadcast({
      type: 'round:started',
      roundNumber: this.storage.roundIndex + 1,
      statementText: card.statement_text,
      statementImageUrl: card.statement_image_url || '',
      statementVideoUrl: card.statement_video_url || '',
      categoryOptions: this.storage.categoryOptions,
      timerSeconds: this.storage.timerSeconds,
      timerEnd: this.storage.timerEnd,
      maxRounds: this.storage.maxRounds,
      roles: Object.fromEntries(
        this.storage.players
          .filter((p) => p.role !== undefined)
          .map((p) => [p.userId, p.role as 'seer' | 'skeptic' | 'solo'])
      ),
    })

    for (const player of this.storage.players) {
      // The Seer sees a clue in Seer modes. In Solo the player is both Seer and
      // Skeptic, so the clue goes to them too when the card has one.
      if ((player.role === 'seer' || player.role === 'solo') && player.connected) {
        const ws = this.sockets.get(player.userId)
        if (ws) {
          this.sendTo(ws, {
            type: 'seer:clue',
            clueVariant: card.clue_variant,
            cluePayload: card.clue_payload,
            clueType: card.clue_type,
            clueContent: card.clue_content,
          })
        }
      }
    }

    this.ctx.storage.setAlarm(this.storage.timerEnd)
    this.storage.roundIndex++
    this.scheduleBotAnswers()
    await this.persist()
  }

  /** Send the running round to one socket (used when a player joins late). */
  private async sendCurrentRound(ws: WebSocket) {
    const db = this.env.DB
    const card = this.storage.currentCardId
      ? ((await db.prepare('SELECT * FROM statement_cards WHERE id = ?').bind(this.storage.currentCardId).first()) as CardData | null)
      : null
    this.sendTo(ws, {
      type: 'round:started',
      roundNumber: this.storage.currentRoundNumber || this.storage.roundIndex,
      statementText: card?.statement_text ?? this.storage.statementText ?? '',
      statementImageUrl: card?.statement_image_url || this.storage.statementImageUrl || '',
      statementVideoUrl: (card as any)?.statement_video_url || '',
      categoryOptions: this.storage.categoryOptions,
      timerSeconds: this.storage.timerSeconds,
      timerEnd: this.storage.timerEnd,
      maxRounds: this.storage.maxRounds,
      roles: Object.fromEntries(
        this.storage.players
          .filter((p) => p.role !== undefined)
          .map((p) => [p.userId, p.role as 'seer' | 'skeptic' | 'solo'])
      ),
      // The Seer's mapping is public the moment they lock in, and locked
      // players stay locked. Send both so a late joiner sees what the table sees.
      seerPicks: Object.fromEntries(
        this.storage.players
          .filter((p) => p.role === 'seer' && p.pick)
          .map((p) => [p.userId, p.pick as string])
      ),
      locked: Object.fromEntries(
        this.storage.players
          .filter((p) => p.locked)
          .map((p) => [p.userId, { pick: p.role === 'seer' ? p.pick : undefined }])
      ),
    } as any)
  }

  /**
   * Bots answer on their own, a beat after the statement appears. They read
   * the seer's public pick when there is one, the same as a human can.
   */
  private scheduleBotAnswers() {
    const bots = this.storage.players.filter((p) => p.isBot && p.connected)
    bots.forEach((bot, i) => {
      const delay = 1400 + Math.random() * 1800 + i * 400
      setTimeout(() => {
        this.botLockIn(bot.userId).catch(() => {})
      }, delay)
    })
  }

  private async botLockIn(botId: string) {
    const bot = this.storage.players.find((p) => p.userId === botId)
    if (!bot || !bot.isBot || bot.locked) return
    if (this.storage.phase !== 'statement_revealed') return
    const options = this.storage.categoryOptions
    if (!options.length) return

    const correct = this.storage.correctCategoryId
    const seer = this.storage.players.find((p) => p.role === 'seer' && p.pick)
    let pick: string
    let decision: Decision = 'solo'

    if (bot.role === 'seer') {
      pick = correct && Math.random() < 0.85 ? correct : options[Math.floor(Math.random() * options.length)].id
    } else if (seer?.pick && seer.userId !== bot.userId && Math.random() < 0.55) {
      pick = seer.pick
      decision = 'follow'
      bot.trustedSeerId = seer.userId
    } else {
      pick = correct && Math.random() < 0.45 ? correct : options[Math.floor(Math.random() * options.length)].id
    }

    bot.locked = true
    bot.pick = pick
    bot.decision = decision

    if (bot.role === 'seer') {
      this.broadcast({ type: 'seer:pick_revealed', userId: bot.userId, pick })
    }
    this.broadcast({ type: 'player:locked', userId: bot.userId })

    const connected = this.storage.players.filter((p) => p.connected)
    if (connected.length > 0 && connected.every((p) => p.locked)) {
      await this.doReveal()
      return
    }
    await this.persist()
  }

  assignRoles() {
    const connectedPlayers = this.storage.players.filter((p) => p.connected)
    if (connectedPlayers.length === 0) return

    if (this.storage.mode === 'solo') {
      for (const p of connectedPlayers) p.role = 'solo'
      return
    }

    // Seer modes: exactly ONE seer per round (rotates round-robin); everyone
    // else is a skeptic who can follow the seer or go solo.
    const seerIdx = this.storage.seerIndex % connectedPlayers.length
    this.storage.seerIndex++
    for (let i = 0; i < connectedPlayers.length; i++) {
      connectedPlayers[i].role = i === seerIdx ? 'seer' : 'skeptic'
    }
  }

  async doReveal() {
    this.storage.phase = 'reveal'
    const correctCategoryId = this.storage.correctCategoryId!
    const tokensAwarded: Record<string, number> = {}
    const isCorrectMap: Record<string, boolean> = {}
    const decisions: Record<string, Decision> = {}
    const picks: Record<string, string | undefined> = {}
    let seerId: string | undefined

    const activePlayers = this.storage.players.filter((p) =>
      p.connected || p.pick !== undefined || p.tokens > 0
    )

    for (const p of activePlayers) {
      isCorrectMap[p.userId] = p.pick === correctCategoryId
      picks[p.userId] = p.pick
      if (p.decision) decisions[p.userId] = p.decision
      if (p.role === 'seer') seerId = p.userId
    }

    const result = computeScores({
      mode: this.storage.mode,
      isCorrect: isCorrectMap,
      decisions,
      picks,
      seerId,
      allPlayerIds: activePlayers.map((p) => p.userId),
    })

    for (const p of activePlayers) {
      const earned = result.tokens[p.userId] || 0
      p.tokens += earned
      tokensAwarded[p.userId] = earned
    }

    const perPlayerAnswers = activePlayers
      .map((p) => ({
        userId: p.userId,
        displayName: p.displayName,
        role: p.role,
        pick: p.pick,
        isCorrect: p.pick === correctCategoryId,
        tokensAwarded: tokensAwarded[p.userId] || 0,
        decision: p.decision,
        trustedSeerId: p.trustedSeerId,
      }))

    this.storage.lastReveal = {
      correctCategoryId,
      correctCategoryName: this.storage.categoryOptions.find((c) => c.id === correctCategoryId)?.name,
      perPlayerAnswers,
      frictionExplanation: this.storage.frictionExplanation || '',
      tokensAwarded,
    }

    this.broadcast({ type: 'round:reveal', ...this.storage.lastReveal })

    await this.saveRoundToD1(correctCategoryId, tokensAwarded)
    // No timed advance: the answer and the why stay up until the host presses
    // continue, so nobody loses the explanation mid read.
    this.storage.timerEnd = 0
    this.ctx.storage.setAlarm(Date.now() + RoomState.HOUSEKEEPING_MS)
    await this.persist()
  }

  async goToLeaderboard() {
    this.storage.phase = 'leaderboard'
    this.broadcast({ type: 'leaderboard:update', standings: this.getStandings() })
    // Standings also wait for the host, so no one is pulled into the next
    // question while still reading.
    this.storage.timerEnd = 0
    this.ctx.storage.setAlarm(Date.now() + RoomState.HOUSEKEEPING_MS)
    await this.persist()
  }

  getStandings() {
    return [...this.storage.players]
      .filter((p) => p.connected || p.tokens > 0 || p.pick !== undefined)
      .sort((a, b) => b.tokens - a.tokens)
      .map((p) => ({ userId: p.userId, displayName: p.displayName, tokens: p.tokens, role: p.role }))
  }

  async saveRoundToD1(correctCategoryId: string, tokensAwarded: Record<string, number>) {
    try {
      const db = this.env.DB
      const roundId = crypto.randomUUID()
      const timestamp = Math.floor(Date.now() / 1000)
      const seer = this.storage.players.find((p) => p.role === 'seer')
      const skeptic = this.storage.players.find((p) => p.role === 'skeptic')

      await db.prepare(
        `INSERT INTO rounds (id, room_id, statement_card_id, round_number, seer_user_id, skeptic_user_id, started_at, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(roundId, this.storage.roomId, this.storage.currentCardId, this.storage.currentRoundNumber || this.storage.roundIndex + 1,
        seer?.userId || null, skeptic?.userId || null,
        Math.floor((this.storage.roundStartTime || Date.now()) / 1000), timestamp
      ).run()

      // Guests never keep history or tokens: skip them when saving the round.
      const humanIds = this.storage.players.filter((p) => !p.isBot).map((p) => p.userId)
      const guestIds = new Set<string>()
      if (humanIds.length > 0) {
        try {
          const marks = humanIds.map(() => '?').join(',')
          const rows = await db.prepare(`SELECT id FROM users WHERE is_guest = 1 AND id IN (${marks})`)
            .bind(...humanIds).all()
          for (const row of (rows.results || []) as any[]) guestIds.add(row.id)
        } catch {}
      }

      for (const p of this.storage.players) {
        if (p.isBot || guestIds.has(p.userId)) continue
        if (!p.connected && p.pick === undefined && tokensAwarded[p.userId] === undefined) continue
        const decisionMap: Record<string, string> = { follow: 'followed_seer', solo: 'went_solo' }
        await db.prepare(
          `INSERT INTO round_answers (round_id, user_id, chosen_category_id, decision_type, trusted_seer_id, is_correct, tokens_awarded, locked_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(roundId, p.userId, p.pick || null, p.decision ? (decisionMap[p.decision] || p.decision) : null, p.trustedSeerId || null,
          p.pick === correctCategoryId ? 1 : 0, tokensAwarded[p.userId] || 0, timestamp
        ).run()
      }

      for (const p of this.storage.players) {
        if (p.isBot) continue
        if (guestIds.has(p.userId)) {
          await db.prepare('UPDATE room_players SET total_tokens = 0 WHERE room_id = ? AND user_id = ?')
            .bind(this.storage.roomId, p.userId).run()
          continue
        }
        if (!p.connected && p.tokens === 0 && p.pick === undefined) continue
        await db.prepare('UPDATE room_players SET total_tokens = ? WHERE room_id = ? AND user_id = ?')
          .bind(p.tokens, this.storage.roomId, p.userId).run()
      }
    } catch (e) {
      console.error('Failed to save round to D1:', e)
    }
  }

  async flushToD1() {
    try {
      await this.env.DB.prepare('UPDATE rooms SET status = ?, ended_at = ? WHERE id = ?')
        .bind('completed', Math.floor(Date.now() / 1000), this.storage.roomId).run()
    } catch (e) {
      console.error('Failed to flush room to D1:', e)
    }
  }

  handleDisconnect(userId: string) {
    const player = this.storage.players.find((p) => p.userId === userId)
    if (player) {
      player.connected = false
      player.disconnectedAt = Date.now()
      this.broadcast({ type: 'player:connection', userId, status: 'disconnected' })
    }
    this.transferHostIfNeeded()
    this.persist()
  }

  async alarm() {
    if (this.storage.phase === 'statement_revealed') {
      if (this.storage.timerEnd && Date.now() >= this.storage.timerEnd) {
        for (const p of this.storage.players) {
          if (!p.locked && p.connected) {
            p.locked = true
            p.decision = p.decision || (p.role === 'seer' ? undefined : 'solo')
          }
        }
        await this.doReveal()
      }
    } else if (this.storage.phase === 'reveal' || this.storage.phase === 'leaderboard') {
      // The host moves the room on. Keep the alarm ticking so dropouts and
      // host handover still run while everyone reads.
      this.ctx.storage.setAlarm(Date.now() + RoomState.HOUSEKEEPING_MS)
    }

    for (const p of [...this.storage.players]) {
      if (!p.connected && p.disconnectedAt && (Date.now() - p.disconnectedAt) > 60000) {
        this.broadcast({ type: 'player:left', userId: p.userId })
        this.storage.players = this.storage.players.filter((pl) => pl.userId !== p.userId)
        this.env.DB.prepare(
          'UPDATE room_players SET left_at = ? WHERE room_id = ? AND user_id = ? AND left_at IS NULL'
        ).bind(Math.floor(Date.now() / 1000), this.storage.roomId, p.userId).run().catch(() => {})
      }
    }
    this.transferHostIfNeeded()

    await this.persist()
  }

  private sendTo(ws: WebSocket, event: ServerEvent) {
    try { ws.send(JSON.stringify(event)) } catch {}
  }

  private broadcast(event: ServerEvent) {
    if (event.type === 'seer:clue' || event.type === 'round:role_assigned') return
    for (const [userId, ws] of this.sockets.entries()) {
      const player = this.storage.players.find((p) => p.userId === userId)
      if (player?.connected) this.sendTo(ws, event)
    }
    for (const ws of this.spectatorSockets) {
      this.sendTo(ws, this.stripSecrets(event))
    }
  }

  private stripSecrets(event: ServerEvent): ServerEvent {
    if (event.type === 'round:reveal') {
      return { ...event, perPlayerAnswers: event.perPlayerAnswers.map((a: any) => ({ ...a, trustedSeerId: undefined })) }
    }
    return event
  }

  private async sendSeerClue(ws: WebSocket) {
    if (this.storage.currentCardId) {
      const card = await this.env.DB.prepare(
        'SELECT clue_variant, clue_payload, clue_type, clue_content FROM statement_cards WHERE id = ?'
      ).bind(this.storage.currentCardId).first() as any
      if (card) {
        this.sendTo(ws, {
          type: 'seer:clue',
          clueVariant: card.clue_variant || 'none',
          cluePayload: card.clue_payload || undefined,
          clueType: card.clue_type || 'none',
          clueContent: card.clue_content || undefined,
        })
        return
      }
    }
    this.sendTo(ws, { type: 'seer:clue', clueVariant: 'none', clueType: 'none' })
  }

  private async fetchAndSetUserInfo(userId: string) {
    try {
      const user = await this.env.DB.prepare(
        'SELECT display_name, avatar_url FROM users WHERE id = ?'
      ).bind(userId).first() as { display_name: string; avatar_url?: string } | null
      return user ? { displayName: user.display_name, avatarUrl: user.avatar_url } : null
    } catch { return null }
  }

  private getSanitizedState() {
    const afterReveal = this.storage.phase === 'reveal' || this.storage.phase === 'leaderboard' || this.storage.phase === 'game_ended'
    // The seer's pick is public once locked so others can choose to follow.
    const pickVisibleFor = (p: PlayerState) =>
      afterReveal || (p.role === 'seer' && this.storage.phase === 'statement_revealed')
    return {
      roomId: this.storage.roomId,
      code: this.storage.code,
      phase: this.storage.phase,
      mode: this.storage.mode,
      hostUserId: this.storage.hostUserId,
      statementVideoUrl: (this.storage as any).statementVideoUrl || '',
      players: this.storage.players.map((p) => ({
        userId: p.userId,
        displayName: p.displayName,
        avatarUrl: p.avatarUrl,
        connected: p.connected,
        ready: p.ready,
        role: p.role,
        locked: p.locked,
        tokens: p.tokens,
        isBot: !!p.isBot,
        pick: pickVisibleFor(p) ? p.pick : undefined,
        decision: afterReveal ? p.decision : undefined,
        trustedSeerId: afterReveal ? p.trustedSeerId : undefined,
      })),
      roundIndex: this.storage.roundIndex,
      currentCardId: this.storage.currentCardId,
      statementText: this.storage.statementText,
      statementImageUrl: this.storage.statementImageUrl || '',
      categoryOptions: this.storage.categoryOptions,
      deckId: this.storage.deckId,
      timerSeconds: this.storage.timerSeconds,
      timerEnd: this.storage.timerEnd,
      maxRounds: this.storage.maxRounds,
    }
  }

  private getSpectatorState() {
    const s = this.getSanitizedState()
    return {
      ...s,
      isSpectator: true,
      players: s.players.map((p: any) => ({
        ...p,
        ready: false,
        decision: s.phase === 'reveal' || s.phase === 'leaderboard' || s.phase === 'game_ended' ? p.decision : undefined,
      })),
    }
  }
}
