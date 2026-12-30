import { DurableObject } from 'cloudflare:workers'
import { computeScores, type Mode, type Decision } from './scoring'
import { createVoiceMeeting } from '../lib/realtimekit'
import { storeGet, storeDelete } from '../lib/store'
import { FACTS_PRINCIPLES, flipPrincipleForCategory, normalizeFlipPrinciple, type FlipCode } from '../lib/facts'

export type Phase = 'lobby' | 'role_assignment' | 'statement_revealed' | 'reveal' | 'leaderboard' | 'game_ended'
export type ChallengeType = 'map' | 'flip'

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
  flip_principle?: string | null
  flip_explanation?: string | null
  audience?: string | null
  challenge_type?: string | null
}

/** Someone who asked to join a game that is already running, waiting for the host. */
interface PendingJoiner {
  userId: string
  displayName: string
  avatarUrl?: string
  socket: WebSocket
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
  /** MAP or FLIP for the round on screen. Auto cards alternate. */
  challengeType?: ChallengeType
  correctFlip?: FlipCode
  flipExplanation?: string
  /** Kept so a player who reloads on the reveal still sees the answer. */
  lastReveal?: {
    correctCategoryId: string
    correctCategoryName?: string
    perPlayerAnswers: any[]
    frictionExplanation?: string
    tokensAwarded: Record<string, number>
    challengeType?: ChallengeType
    correctFlip?: FlipCode
    correctFlipName?: string
    flipExplanation?: string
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
  | { type: 'round:started'; roundNumber: number; statementText: string; statementImageUrl?: string; statementVideoUrl?: string; categoryOptions: any[]; timerSeconds: number; timerEnd?: number; maxRounds?: number; roles?: Record<string, 'seer' | 'skeptic' | 'solo'>; challengeType?: ChallengeType; flipOptions?: any[] }
  | { type: 'seer:clue'; clueVariant: string; cluePayload?: string; clueType?: string; clueContent?: string }
  | { type: 'round:timer_tick'; secondsRemaining: number }
  | { type: 'player:locked'; userId: string; pick?: string }
  | { type: 'seer:pick_revealed'; userId: string; pick: string }
  | { type: 'round:reveal'; correctCategoryId: string; correctCategoryName?: string; perPlayerAnswers: any[]; frictionExplanation?: string; tokensAwarded: Record<string, number>; challengeType?: ChallengeType; correctFlip?: FlipCode; correctFlipName?: string; flipExplanation?: string }
  | { type: 'leaderboard:update'; standings: any[] }
  | { type: 'game:ended'; finalStandings: any[] }
  | { type: 'lobby:countdown'; seconds: number }
  | { type: 'host:changed'; hostUserId: string }
  | { type: 'phase:changed'; phase: Phase; seconds?: number; timerEnd?: number; maxRounds?: number }
  | { type: 'join:request'; userId: string; displayName: string; avatarUrl?: string }
  | { type: 'join:resolved'; userId: string }
  | { type: 'join:pending' }
  | { type: 'join:rejected'; message?: string }
  | { type: 'error'; code: string; message: string }

const BOT_NAMES = ['Milo', 'Nora', 'Theo', 'Ivy', 'Remy']

/** Most rounds a room can play. Cards repeat in a loop when rounds exceed the deck. */
export const MAX_ROUNDS = 50

export class RoomState extends DurableObject {
  storage: RoomStorage
  env: any
  private sockets: Map<string, WebSocket> = new Map()
  private spectatorSockets: Set<WebSocket> = new Set()
  /** Requests from players who want to enter a game that has already started. */
  private pending: Map<string, PendingJoiner> = new Map()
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
      challengeType: 'map',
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

    // Solo rooms use the solo and shared questions; group rooms use the group
    // and shared questions. This keeps solo answers out of group games.
    const audience = room.mode === 'solo' ? 'solo' : 'group'
    const deckCards = await db.prepare(
      `SELECT id FROM statement_cards
       WHERE deck_id = ? AND is_active = 1 AND (audience = 'both' OR audience = ?)
       ORDER BY sort_order ASC`
    ).bind(room.deck_id, audience).all()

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

    this.storage.maxRounds = Math.min(Math.max(this.storage.cardIds.length, 1), 10)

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
    let pendingTicket = false

    if (ticket) {
      const ticketData = await storeGet(this.env.DB, `ticket:${ticket}`)
      if (ticketData) {
        const parsed = JSON.parse(ticketData)
        userId = parsed.user_id
        roomId = parsed.room_id
        pendingTicket = parsed.pending === true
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

    // A player who asks to join after the game has started waits in the
    // waiting room until the host admits them. Seated players skip this.
    const seated = this.storage.players.find((p) => p.userId === userId)
    if (pendingTicket && !seated) {
      if (this.storage.phase === 'game_ended') {
        this.sendTo(server, {
          type: 'join:rejected',
          message: 'This game has ended. Start a new room to play again.',
        })
        server.close(4003, 'Game ended')
        return new Response(null, { status: 101, webSocket: client })
      }
      const info = await this.fetchAndSetUserInfo(userId)
      const displayName = info?.displayName || `Player ${userId.slice(0, 4)}`
      const previous = this.pending.get(userId)
      if (previous && previous.socket !== server) {
        try { previous.socket.close(4002, 'Replaced by new connection') } catch {}
      }
      this.pending.set(userId, { userId, displayName, avatarUrl: info?.avatarUrl, socket: server })
      server.addEventListener('close', () => {
        if (this.pending.get(userId)?.socket === server) {
          this.pending.delete(userId)
          this.sendToHost({ type: 'join:resolved', userId })
        }
      })
      this.sendTo(server, { type: 'join:pending' })
      // Only the host sees and answers waiting players.
      this.sendToHost({ type: 'join:request', userId, displayName, avatarUrl: info?.avatarUrl })
      return new Response(null, { status: 101, webSocket: client })
    }

    // A direct ticket replaces any old waiting request from the same player.
    if (this.pending.has(userId)) {
      this.pending.delete(userId)
      this.sendToHost({ type: 'join:resolved', userId })
    }

    let seerNeedsClue = false
    let isNewPlayer = false

    this.ctx.storage.transactionSync(() => {
      const existing = this.storage.players.find((p) => p.userId === userId)

      if (existing) {
        existing.connected = true
        existing.disconnectedAt = undefined
        this.broadcast({ type: 'player:connection', userId, status: 'reconnecting' })

        if (this.storage.challengeType !== 'flip' && (existing.role === 'seer' || existing.role === 'solo') && this.storage.phase === 'statement_revealed') {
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
    this.attachPlayerSocket(userId, server)

    this.sendTo(server, { type: 'room:state', state: this.getSanitizedState(userId) })

    // A reload on the reveal must not leave the player on "Revealing the answer...".
    if (this.storage.phase === 'reveal' && this.storage.lastReveal) {
      this.sendTo(server, { type: 'round:reveal', ...this.storage.lastReveal })
    }

    // A late joiner who lands mid-round gets the full round package so they
    // can play the rest of the round, not sit on a blank screen.
    if (isNewPlayer && this.storage.phase === 'statement_revealed') {
      await this.sendRoundToLateJoiner(server, userId)
    }

    return new Response(null, { status: 101, webSocket: client })
  }

  /** Hook a player's socket to the game and to disconnect cleanup. */
  private attachPlayerSocket(userId: string, server: WebSocket) {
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
  }

  /** Send the live round, role and private clue to one player who joined late. */
  private async sendRoundToLateJoiner(ws: WebSocket, userId: string) {
    const joined = this.storage.players.find((p) => p.userId === userId)
    if (joined?.role) {
      this.sendTo(ws, { type: 'round:role_assigned', role: joined.role })
    }
    await this.sendCurrentRound(ws)
    if (this.storage.challengeType !== 'flip' && (joined?.role === 'seer' || joined?.role === 'solo')) {
      await this.sendSeerClue(ws)
    }
  }

  /** The host said yes: seat the waiting player and send them the live round. */
  private async admitPending(joiner: PendingJoiner) {
    const userId = joiner.userId
    let tokens = 0
    try {
      const prior = (await this.env.DB.prepare(
        'SELECT total_tokens FROM room_players WHERE room_id = ? AND user_id = ?'
      ).bind(this.storage.roomId, userId).first()) as { total_tokens?: number } | null
      if (prior) {
        tokens = prior.total_tokens || 0
        await this.env.DB.prepare(
          'UPDATE room_players SET left_at = NULL WHERE room_id = ? AND user_id = ?'
        ).bind(this.storage.roomId, userId).run()
      } else {
        await this.env.DB.prepare(
          'INSERT INTO room_players (room_id, user_id, total_tokens, joined_at) VALUES (?, ?, 0, ?)'
        ).bind(this.storage.roomId, userId, Math.floor(Date.now() / 1000)).run()
      }
    } catch (e) {
      console.error('Failed to save admitted player:', e)
    }

    const existing = this.storage.players.find((p) => p.userId === userId)
    if (existing) {
      existing.connected = true
      existing.disconnectedAt = undefined
    } else {
      const player: PlayerState = {
        userId,
        displayName: joiner.displayName,
        avatarUrl: joiner.avatarUrl,
        connected: true,
        ready: true,
        locked: false,
        tokens,
      }
      // In a running round the player joins as a skeptic (or solo in solo mode),
      // the same as any late joiner.
      if (this.storage.phase === 'statement_revealed') {
        player.role = this.storage.mode === 'solo' ? 'solo' : 'skeptic'
      }
      this.storage.players.push(player)
    }

    const oldSocket = this.sockets.get(userId)
    if (oldSocket && oldSocket.readyState !== WebSocket.CLOSED && oldSocket.readyState !== WebSocket.CLOSING) {
      try { oldSocket.close(1000, 'Replaced by new connection') } catch {}
    }

    this.sendToHost({ type: 'join:resolved', userId })
    this.broadcast({
      type: 'player:joined',
      userId,
      displayName: joiner.displayName,
      avatarUrl: joiner.avatarUrl,
      ready: true,
    })

    this.sockets.set(userId, joiner.socket)
    this.attachPlayerSocket(userId, joiner.socket)

    this.sendTo(joiner.socket, { type: 'room:state', state: this.getSanitizedState(userId) })

    if (this.storage.phase === 'reveal' && this.storage.lastReveal) {
      this.sendTo(joiner.socket, { type: 'round:reveal', ...this.storage.lastReveal })
    } else if (this.storage.phase === 'statement_revealed') {
      await this.sendRoundToLateJoiner(joiner.socket, userId)
    }

    await this.persist()
  }

  /** Tell one waiting player the host said no, and close their socket. */
  private rejectJoiner(joiner: PendingJoiner, message: string) {
    this.sendTo(joiner.socket, { type: 'join:rejected', message })
    try { joiner.socket.close(4003, 'Not admitted') } catch {}
  }

  /** Reject every waiting player (used when the game ends). */
  private clearPending(message: string) {
    for (const [userId, joiner] of [...this.pending.entries()]) {
      this.pending.delete(userId)
      this.sendToHost({ type: 'join:resolved', userId })
      this.rejectJoiner(joiner, message)
    }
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
        const mode = this.storage.mode

        // No fixed table size: any number of players can start once everyone
        // at the table is ready. Solo still needs its one player.
        if (connectedPlayers.length < 1) {
          this.sendTo(server, { type: 'error', code: 'NOT_ENOUGH_PLAYERS', message: 'Need at least 1 connected player to start' })
          return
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
        this.sendStateToAll()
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
        // Any count up to MAX_ROUNDS works. When it is larger than the deck,
        // the cards come round again in the same order.
        const rounds = Math.max(1, Math.min(parseInt(event.rounds, 10) || this.storage.maxRounds, MAX_ROUNDS))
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
        this.clearPending('This game has ended. Start a new room to play again.')
        const standings = this.getStandings()
        this.broadcast({ type: 'game:ended', finalStandings: standings })
        await this.flushToD1()
        break
      }

      case 'host:respond_join': {
        if (userId !== this.storage.hostUserId) {
          this.sendTo(server, { type: 'error', code: 'FORBIDDEN', message: 'Only the host can admit players' })
          return
        }
        const joiner = this.pending.get(event.userId)
        if (!joiner) return
        this.pending.delete(event.userId)
        if (!event.admit) {
          this.sendToHost({ type: 'join:resolved', userId: joiner.userId })
          this.rejectJoiner(joiner, 'The host did not let you into the room.')
          break
        }
        if (this.storage.phase === 'game_ended') {
          this.sendToHost({ type: 'join:resolved', userId: joiner.userId })
          this.rejectJoiner(joiner, 'This game has ended. Start a new room to play again.')
          break
        }
        await this.admitPending(joiner)
        break
      }

      case 'player:lock_answer': {
        const player = this.storage.players.find((p) => p.userId === userId)
        if (!player || player.locked) return
        // Single answering phase: everyone locks here (seer and followers alike)
        if (this.storage.phase !== 'statement_revealed') return

        if (this.storage.challengeType === 'flip') {
          // FLIP rounds: the pick is one Facts Today principle code (A/R/O/P/E).
          const code = normalizeFlipPrinciple(event.category_id)
          if (!code) return
          player.locked = true
          player.pick = code
          player.decision = 'solo'
          player.trustedSeerId = undefined
          this.broadcast({ type: 'player:locked', userId })
          const connected = this.storage.players.filter((p) => p.connected)
          if (connected.length === 0 || connected.every((p) => p.locked)) await this.doReveal()
          break
        }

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
      this.broadcast({
        type: 'error',
        code: 'NO_CARDS',
        message: 'This deck has no questions for this play mode. Add questions for solo or group play in the admin panel.',
      })
      return
    }

    // Never deal a question to someone who has already seen its answer. Each
    // player's past answers live in D1, so a fresh room still remembers what
    // that player has learned. Unseen questions go first, then the rest of the
    // deck follows so long games (20, 30 or more rounds) can repeat cards.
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
        const spent = this.storage.cardIds.filter((id) => seen.has(id))
        const shuffle = (list: string[]) => {
          for (let i = list.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1))
            ;[list[i], list[j]] = [list[j], list[i]]
          }
          return list
        }
        // Keep the full deck: unseen first, then seen cards, so a 30-round game
        // on a 19-card deck cycles through the questions instead of stopping.
        if (unseen.length > 0) {
          this.storage.cardIds = [...shuffle(unseen), ...shuffle(spent)]
        }
      } catch (e) {
        console.error('Could not filter seen cards:', e)
      }
    }

    this.storage.maxRounds = Math.max(1, Math.min(this.storage.maxRounds, MAX_ROUNDS))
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
      this.clearPending('This game has ended. Start a new room to play again.')
      const standings = this.getStandings()
      this.broadcast({ type: 'game:ended', finalStandings: standings })
      await this.flushToD1()
      return
    }

    // Cards repeat in a loop once the deck runs out, so 20 or 30 rounds work
    // even on a short deck.
    const cardId = this.storage.cardIds[this.storage.roundIndex % this.storage.cardIds.length]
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

    // Pick the challenge type for this round. A card can force MAP or FLIP;
    // otherwise the game alternates MAP, FLIP, MAP, FLIP...
    const forced = card.challenge_type === 'map' || card.challenge_type === 'flip' ? card.challenge_type : null
    const challengeType: ChallengeType = forced || (this.storage.roundIndex % 2 === 0 ? 'map' : 'flip')
    this.storage.challengeType = challengeType
    const category = this.storage.categoryOptions.find((c) => c.id === card.correct_category_id)
    this.storage.correctFlip = normalizeFlipPrinciple(card.flip_principle)
      || flipPrincipleForCategory(category?.short_code, category?.name)
    this.storage.flipExplanation = card.flip_explanation || ''

    for (const player of this.storage.players) {
      player.locked = false
      player.pick = undefined
      player.decision = undefined
      player.trustedSeerId = undefined
      player.role = undefined
    }

    this.storage.phase = 'role_assignment'
    this.assignRoles(challengeType)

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
      challengeType,
      flipOptions: FACTS_PRINCIPLES,
      roles: Object.fromEntries(
        this.storage.players
          .filter((p) => p.role !== undefined)
          .map((p) => [p.userId, p.role as 'seer' | 'skeptic' | 'solo'])
      ),
    })

    for (const player of this.storage.players) {
      // The Seer sees a clue in MAP rounds only. FLIP rounds are answered
      // directly by every player, with no Seer step.
      if (challengeType === 'map' && (player.role === 'seer' || player.role === 'solo') && player.connected) {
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
      challengeType: this.storage.challengeType || 'map',
      flipOptions: FACTS_PRINCIPLES,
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

    if (this.storage.challengeType === 'flip') {
      const correctFlip = this.storage.correctFlip
      const codes = FACTS_PRINCIPLES.map((p) => p.code as string)
      pick = correctFlip && Math.random() < 0.5 ? correctFlip : codes[Math.floor(Math.random() * codes.length)]
      decision = 'solo'
    }

    bot.locked = true
    bot.pick = pick
    bot.decision = decision

    if (bot.role === 'seer' && this.storage.challengeType !== 'flip') {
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

  assignRoles(challengeType: ChallengeType = this.storage.challengeType || 'map') {
    const connectedPlayers = this.storage.players.filter((p) => p.connected)
    if (connectedPlayers.length === 0) return

    if (this.storage.mode === 'solo') {
      for (const p of connectedPlayers) p.role = 'solo'
      return
    }

    // FLIP rounds ask every player directly, so there is no Seer to follow.
    if (challengeType === 'flip') {
      for (const p of connectedPlayers) p.role = 'skeptic'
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
    const challengeType: ChallengeType = this.storage.challengeType || 'map'
    const isFlip = challengeType === 'flip'
    const correctFlip = this.storage.correctFlip
    const correctAnswer = isFlip ? correctFlip : correctCategoryId
    const tokensAwarded: Record<string, number> = {}
    const isCorrectMap: Record<string, boolean> = {}
    const decisions: Record<string, Decision> = {}
    const picks: Record<string, string | undefined> = {}
    let seerId: string | undefined

    const activePlayers = this.storage.players.filter((p) =>
      p.connected || p.pick !== undefined || p.tokens > 0
    )

    for (const p of activePlayers) {
      isCorrectMap[p.userId] = p.pick === correctAnswer
      picks[p.userId] = p.pick
      if (p.decision) decisions[p.userId] = p.decision
      if (p.role === 'seer' && !isFlip) seerId = p.userId
    }

    if (isFlip) {
      // FLIP TO FACT: one answer per round. Correct = 2 tokens, wrong = 0.
      for (const p of activePlayers) {
        const earned = p.pick === correctAnswer ? 2 : 0
        p.tokens += earned
        tokensAwarded[p.userId] = earned
      }
    } else {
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
    }

    const perPlayerAnswers = activePlayers
      .map((p) => ({
        userId: p.userId,
        displayName: p.displayName,
        role: p.role,
        pick: p.pick,
        isCorrect: p.pick === correctAnswer,
        tokensAwarded: tokensAwarded[p.userId] || 0,
        decision: p.decision,
        trustedSeerId: p.trustedSeerId,
      }))

    const correctFlipName = isFlip
      ? FACTS_PRINCIPLES.find((x) => x.code === correctFlip)?.name
      : undefined

    this.storage.lastReveal = {
      correctCategoryId: isFlip ? '' : correctCategoryId,
      correctCategoryName: isFlip
        ? undefined
        : this.storage.categoryOptions.find((c) => c.id === correctCategoryId)?.name,
      perPlayerAnswers,
      frictionExplanation: isFlip
        ? (this.storage.flipExplanation || '')
        : (this.storage.frictionExplanation || ''),
      tokensAwarded,
      challengeType,
      correctFlip: isFlip ? correctFlip : undefined,
      correctFlipName,
      flipExplanation: isFlip ? (this.storage.flipExplanation || '') : undefined,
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
    // Snapshot the round before any await. A fast host can advance to the next
    // round while the D1 writes are in flight. The snapshot keeps the picks,
    // roles and answer key tied to the round that was just revealed.
    const snapshot = {
      roomId: this.storage.roomId,
      cardId: this.storage.currentCardId,
      roundNumber: this.storage.currentRoundNumber || this.storage.roundIndex + 1,
      startedAt: this.storage.roundStartTime,
      challengeType: this.storage.challengeType || 'map',
      correctFlip: this.storage.correctFlip,
      players: this.storage.players.map((p) => ({
        userId: p.userId,
        isBot: !!p.isBot,
        connected: p.connected,
        pick: p.pick,
        decision: p.decision,
        trustedSeerId: p.trustedSeerId,
        tokens: p.tokens,
        role: p.role,
      })),
    }
    try {
      const db = this.env.DB
      const roundId = crypto.randomUUID()
      const timestamp = Math.floor(Date.now() / 1000)
      const isFlip = snapshot.challengeType === 'flip'
      const correctAnswer = isFlip ? snapshot.correctFlip : correctCategoryId
      const seer = isFlip ? undefined : snapshot.players.find((p) => p.role === 'seer')
      const skeptic = snapshot.players.find((p) => p.role === 'skeptic')

      await db.prepare(
        `INSERT INTO rounds (id, room_id, statement_card_id, round_number, seer_user_id, skeptic_user_id, started_at, completed_at, challenge_type)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(roundId, snapshot.roomId, snapshot.cardId, snapshot.roundNumber,
        seer?.userId || null, skeptic?.userId || null,
        Math.floor((snapshot.startedAt || Date.now()) / 1000), timestamp,
        snapshot.challengeType
      ).run()

      // Guests never keep history or tokens: skip them when saving the round.
      const humanIds = snapshot.players.filter((p) => !p.isBot).map((p) => p.userId)
      const guestIds = new Set<string>()
      if (humanIds.length > 0) {
        try {
          const marks = humanIds.map(() => '?').join(',')
          const rows = await db.prepare(`SELECT id FROM users WHERE is_guest = 1 AND id IN (${marks})`)
            .bind(...humanIds).all()
          for (const row of (rows.results || []) as any[]) guestIds.add(row.id)
        } catch {}
      }

      for (const p of snapshot.players) {
        if (p.isBot || guestIds.has(p.userId)) continue
        if (!p.connected && p.pick === undefined && tokensAwarded[p.userId] === undefined) continue
        const decisionMap: Record<string, string> = { follow: 'followed_seer', solo: 'went_solo' }
        // MAP answers go in chosen_category_id; FLIP answers go in chosen_principle.
        await db.prepare(
          `INSERT INTO round_answers (round_id, user_id, chosen_category_id, chosen_principle, decision_type, trusted_seer_id, is_correct, tokens_awarded, locked_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(roundId, p.userId,
          isFlip ? null : (p.pick || null),
          isFlip ? (p.pick || null) : null,
          !isFlip && p.decision ? (decisionMap[p.decision] || p.decision) : null, p.trustedSeerId || null,
          p.pick === correctAnswer ? 1 : 0, tokensAwarded[p.userId] || 0, timestamp
        ).run()
      }

      for (const p of snapshot.players) {
        if (p.isBot) continue
        if (guestIds.has(p.userId)) {
          await db.prepare('UPDATE room_players SET total_tokens = 0 WHERE room_id = ? AND user_id = ?')
            .bind(snapshot.roomId, p.userId).run()
          continue
        }
        if (!p.connected && p.tokens === 0 && p.pick === undefined) continue
        await db.prepare('UPDATE room_players SET total_tokens = ? WHERE room_id = ? AND user_id = ?')
          .bind(p.tokens, snapshot.roomId, p.userId).run()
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

  /** Send an event only to the host socket (waiting-join requests). */
  private sendToHost(event: ServerEvent) {
    const ws = this.sockets.get(this.storage.hostUserId)
    if (ws) this.sendTo(ws, event)
  }

  /** Each player gets a room state built for them, so only the host sees waiting joiners. */
  private sendStateToAll() {
    for (const [userId, ws] of this.sockets.entries()) {
      const player = this.storage.players.find((p) => p.userId === userId)
      if (player?.connected) {
        this.sendTo(ws, { type: 'room:state', state: this.getSanitizedState(userId) })
      }
    }
    for (const ws of this.spectatorSockets) {
      this.sendTo(ws, { type: 'room:state', state: this.getSpectatorState() })
    }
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

  private getSanitizedState(requesterId?: string) {
    const afterReveal = this.storage.phase === 'reveal' || this.storage.phase === 'leaderboard' || this.storage.phase === 'game_ended'
    const isHost = !!requesterId && requesterId === this.storage.hostUserId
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
      roundsCap: MAX_ROUNDS,
      cardCount: this.storage.cardIds.length,
      challengeType: this.storage.challengeType || 'map',
      flipOptions: FACTS_PRINCIPLES,
      // The waiting-joiner list is private to the host.
      ...(isHost
        ? {
            joinRequests: [...this.pending.values()].map((p) => ({
              userId: p.userId,
              displayName: p.displayName,
              avatarUrl: p.avatarUrl,
            })),
          }
        : {}),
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
