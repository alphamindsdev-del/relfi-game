import { create } from 'zustand'
import { relfiSocket } from '../lib/ws'
import * as api from '../lib/api'
import { apiCategoryToCategory } from '../lib/types'
import { useAuth } from './auth-store'
import { DEFAULT_TRACK_ID, getTrack, setTrack as applyMusicTrack } from '../audio/music'
import { FLIP_PRINCIPLES } from '../lib/facts'
import type { Category, StatementCard, Player, PlayerRound, Phase, Role, WsPlayer, WsServerEvent, JoinRequest, ChallengeType, FlipOption } from '../lib/types'

type Store = {
  phase: Phase
  roomCode: string
  roomId: string
  hostUserId: string
  mode: 'solo' | 'seer_skeptic' | 'multiplayer_seer' | ''
  deckId: string
  statementText: string
  statementImageUrl: string
  statementVideoUrl: string
  categories: Category[]
  players: Player[]
  youId: string
  youRole: Role | null
  roundIndex: number
  cardId?: string
  round: Record<string, PlayerRound>
  soundOn: boolean
  musicOn: boolean
  musicTrack: string
  clue: { variant: string; payload?: string; clueType?: string; clueContent?: string } | null
  timerSeconds: number
  timerEnd: number
  maxRounds: number
  lobbyCountdown: number
  frictionExplanation: string
  revealData: any
  standings: any[]
  finalStandings: any[]
  seerPicks: Record<string, string>
  connected: boolean
  error: string | null
  /** How many house bots to seat once the room socket is live. */
  botFill: number
  /** Bots used by this game, so Play again restores the same table. */
  botCount: number
  /** People waiting for the host to admit them to a running game. */
  joinRequests: JoinRequest[]
  /** True while this player waits in the lobby for the host to admit them. */
  joinPending: boolean
  /** Set when the host rejects a request to join a running game. */
  joinRejected: string | null
  /** Most rounds a room can play (cards repeat past the deck size). */
  roundsCap: number
  /** How many active cards this room can draw from. */
  cardCount: number
  /** MAP or FLIP for the round on screen. */
  challengeType: ChallengeType
  /** Facts Today answer options for FLIP rounds. */
  flipOptions: FlipOption[]
  /** Host picks made on the landing screen, sent once the room socket is up. */
  desiredTimerSeconds: number | null
  desiredMaxRounds: number | null

  setPhase: (p: Phase) => void
  toggleSound: () => void
  toggleMusic: () => void
  selectMusicTrack: (id: string) => void
  playAgain: () => Promise<void>
  connect: (roomId: string, ticket: string, roomCode?: string, pending?: boolean) => void
  disconnect: () => void
  tryReconnect: () => Promise<boolean>
  createAndHost: (deckId: string, mode: string, bots?: number) => Promise<void>
  joinByCode: (code: string) => Promise<void>
  startLocalGame: () => void
  startGame: () => void
  setPick: (playerId: string, categoryId: string) => void
  lockIn: (playerId: string, categoryId: string, decision?: 'follow' | 'solo', trustedSeerId?: string) => void
  hostStartGame: () => void
  hostSetTimer: (seconds: number) => void
  hostSetMaxRounds: (rounds: number) => void
  hostAdvanceRound: () => void
  hostForceReveal: () => void
  hostEndGame: () => void
  hostRespondJoin: (userId: string, admit: boolean) => void
  playerReady: () => void
  setBotFill: (n: number) => void
  resetGame: () => void
  applyWsEvent: (event: WsServerEvent) => void
}

const initialTrack =
  typeof window !== 'undefined'
    ? getTrack(localStorage.getItem('relfi_music_track') || DEFAULT_TRACK_ID).id
    : DEFAULT_TRACK_ID

export const useGame = create<Store>((set, get) => ({
  phase: 'landing',
  roomCode: '',
  roomId: '',
  hostUserId: '',
  mode: '',
  deckId: '',
  statementText: '',
  statementImageUrl: '',
  statementVideoUrl: '',
  categories: [],
  players: [],
  youId: '',
  youRole: null,
  roundIndex: 0,
  cardId: undefined,
  round: {},
  soundOn: true,
  musicOn: true,
  musicTrack: initialTrack,
  clue: null,
  timerSeconds: 45,
  timerEnd: 0,
  maxRounds: 5,
  lobbyCountdown: 0,
  frictionExplanation: '',
  revealData: null,
  standings: [],
  finalStandings: [],
  seerPicks: {},
  connected: false,
  error: null,
  botFill: 0,
  botCount: 0,
  joinRequests: [],
  joinPending: false,
  joinRejected: null,
  roundsCap: 0,
  cardCount: 0,
  challengeType: 'map',
  flipOptions: [...FLIP_PRINCIPLES],
  desiredTimerSeconds: null,
  desiredMaxRounds: null,

  setPhase: (p) => set({ phase: p }),
  toggleSound: () => set((s) => ({ soundOn: !s.soundOn })),
  toggleMusic: () => set((s) => ({ musicOn: !s.musicOn })),
  selectMusicTrack: (id) => {
    const track = getTrack(id)
    if (typeof window !== 'undefined') localStorage.setItem('relfi_music_track', track.id)
    set({ musicTrack: track.id, musicOn: true })
    applyMusicTrack(track.id)
  },

  playAgain: async () => {
    const { deckId, mode, botCount } = get()
    if (deckId && mode) {
      await get().createAndHost(deckId, mode, botCount)
      return
    }
    get().resetGame()
  },

  connect: (roomId, ticket, roomCode?, pending = false) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('relfi_room_id', roomId)
      localStorage.setItem('relfi_ticket', ticket)
      if (roomCode) localStorage.setItem('relfi_room_code', roomCode)
      const user = useAuth.getState().user
      if (user) localStorage.setItem('relfi_you_id', user.id)
    }
    set({ roomId, connected: false, error: null, joinPending: pending, joinRejected: null })
    relfiSocket.setReconnectHandler(async (code) => {
      const { ticket } = await api.joinRoom(code)
      localStorage.setItem('relfi_ticket', ticket)
      return ticket
    })
    relfiSocket.connect(roomId, ticket, roomCode)
  },

  disconnect: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('relfi_room_id')
      localStorage.removeItem('relfi_ticket')
      localStorage.removeItem('relfi_room_code')
      localStorage.removeItem('relfi_you_id')
    }
    relfiSocket.disconnect()
    set({ connected: false, players: [], round: {}, phase: 'landing', roomCode: '', roomId: '', hostUserId: '', joinRequests: [], joinPending: false })
  },

  tryReconnect: async () => {
    if (typeof window === 'undefined') return false
    const roomId = localStorage.getItem('relfi_room_id') || ''
    const roomCode = localStorage.getItem('relfi_room_code') || ''
    const youId = localStorage.getItem('relfi_you_id') || ''
    const oldTicket = localStorage.getItem('relfi_ticket') || ''
    if ((!roomId || roomId.length === 0) && (!roomCode || roomCode.length === 0)) return false

    set({ youId, connected: false, error: null, phase: 'lobby' })

    try {
      if (roomCode && roomCode.length > 0) {
        const { room_id, ticket, pending } = await api.joinRoom(roomCode)
        get().connect(room_id, ticket, roomCode, !!pending)
        return true
      }
      if (oldTicket && oldTicket.length > 0) {
        get().connect(roomId, oldTicket)
        return true
      }
      set({ phase: 'landing' })
      return false
    } catch {
      localStorage.removeItem('relfi_room_id')
      localStorage.removeItem('relfi_ticket')
      localStorage.removeItem('relfi_room_code')
      localStorage.removeItem('relfi_you_id')
      // The old room is gone or closed. Never leave the player stranded in an
      // empty lobby: send them back to the landing screen.
      set({ phase: 'landing', connected: false, roomCode: '', roomId: '', players: [] })
    }
    return false
  },

  createAndHost: async (deckId, mode, bots = 0) => {
    const { room_id, room_code } = await api.createRoom(deckId, mode)
    const { ticket } = await api.joinRoom(room_code)
    const user = useAuth.getState().user
    const youId = user?.id || ''
    if (typeof window !== 'undefined') {
      localStorage.setItem('relfi_you_id', youId)
      localStorage.setItem('relfi_host_user_id', youId)
    }
    const { timerSeconds: timer, maxRounds: rounds } = get()
    set({
      roomCode: room_code, roomId: room_id, hostUserId: youId, deckId, mode: mode as any,
      phase: 'lobby', youId, botFill: bots, botCount: bots,
      joinRequests: [], joinPending: false, joinRejected: null,
      desiredTimerSeconds: timer, desiredMaxRounds: rounds,
    })
    get().connect(room_id, ticket, room_code)
  },

  joinByCode: async (code) => {
    const upper = code.toUpperCase()
    const room = await api.getRoom(upper)
    const { room_id, ticket, pending } = await api.joinRoom(upper)
    const user = useAuth.getState().user
    const youId = user?.id || ''
    if (typeof window !== 'undefined') {
      localStorage.setItem('relfi_you_id', youId)
    }
    set({
      roomCode: upper, roomId: room_id, mode: room.mode as any, phase: 'lobby', youId,
      joinRequests: [], joinPending: !!pending, joinRejected: null,
    })
    get().connect(room_id, ticket, upper, !!pending)
  },

  startLocalGame: () => set({ phase: 'lobby' }),
  startGame: () => set({ phase: 'lobby', roomCode: 'LOCAL' }),

  setPick: (playerId, categoryId) => {
    set((s) => ({ round: { ...s.round, [playerId]: { ...s.round[playerId], pick: categoryId } } }))
  },

  lockIn: (playerId, categoryId, decision?: 'follow' | 'solo', trustedSeerId?: string) => {
    set((s) => ({
      round: { ...s.round, [playerId]: { ...s.round[playerId], pick: categoryId, locked: true, decision, trustedSeerId } },
    }))
    relfiSocket.send({ type: 'player:lock_answer', category_id: categoryId, decision, trusted_seer_id: trustedSeerId })
  },

  hostStartGame: () => relfiSocket.send({ type: 'host:start_game' }),
  hostSetTimer: (seconds) => relfiSocket.send({ type: 'host:set_timer', seconds }),
  hostSetMaxRounds: (rounds) => relfiSocket.send({ type: 'host:set_max_rounds', rounds }),
  hostAdvanceRound: () => relfiSocket.send({ type: 'host:advance_round' }),
  hostForceReveal: () => relfiSocket.send({ type: 'host:force_reveal' }),
  hostEndGame: () => relfiSocket.send({ type: 'host:end_game' }),
  hostRespondJoin: (userId, admit) => relfiSocket.send({ type: 'host:respond_join', userId, admit }),

  playerReady: () => relfiSocket.send({ type: 'player:ready' }),
  setBotFill: (n) => set({ botFill: n }),

  resetGame: () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('relfi_room_id')
      localStorage.removeItem('relfi_ticket')
      localStorage.removeItem('relfi_room_code')
      localStorage.removeItem('relfi_you_id')
    }
    relfiSocket.disconnect()
    set({
      phase: 'landing', roomCode: '', roomId: '', hostUserId: '', connected: false,
      players: [], round: {}, categories: [], youRole: null, clue: null,
      roundIndex: 0, standings: [], finalStandings: [], seerPicks: {}, error: null,
      statementText: '', statementImageUrl: '', statementVideoUrl: '', maxRounds: 5, botFill: 0, botCount: 0,
      joinRequests: [], joinPending: false, joinRejected: null, roundsCap: 0, cardCount: 0,
      challengeType: 'map', flipOptions: [...FLIP_PRINCIPLES],
      desiredTimerSeconds: null, desiredMaxRounds: null,
    })
  },

  applyWsEvent: (event: WsServerEvent) => {
    switch (event.type) {
      case 'room:state': {
        const s = event.state
        const youId = localStorage.getItem('relfi_you_id') || ''
        const players: Player[] = (s.players || []).map((p: WsPlayer, i: number) => ({
          id: p.userId, name: p.displayName, avatarHue: (i * 60) % 360,
          tokens: p.tokens || 0, connected: p.connected, ready: p.ready,
        }))
        const me = s.players?.find((p: any) => p.userId === youId)
        const mappedPhase = mapPhase(s.phase)
        const round: Record<string, PlayerRound> = {}
        if (mappedPhase === 'statement' || mappedPhase === 'reveal' || mappedPhase === 'leaderboard') {
          players.forEach((p) => {
            const serverP = s.players?.find((sp: any) => sp.userId === p.id)
            round[p.id] = {
              playerId: p.id,
              role: serverP?.role || 'solo',
              locked: serverP?.locked || false,
              pick: serverP?.pick,
              awarded: 0,
              decision: serverP?.decision,
              trustedSeerId: serverP?.trustedSeerId,
            }
          })
        }
        set({
          roomCode: s.code, roomId: s.roomId, hostUserId: s.hostUserId || '',
          mode: s.mode, deckId: s.deckId,
          players, phase: mappedPhase, roundIndex: s.roundIndex || 0,
          categories: (s.categoryOptions || []).map(apiCategoryToCategory),
          connected: true, youId,
          youRole: me?.role || null,
          statementText: s.statementText || '',
          statementImageUrl: s.statementImageUrl || '',
          statementVideoUrl: s.statementVideoUrl || '',
          timerSeconds: s.timerSeconds || 45,
          timerEnd: s.timerEnd || 0,
          maxRounds: s.maxRounds || 0,
          roundsCap: s.roundsCap || get().roundsCap,
          cardCount: s.cardCount || 0,
          challengeType: s.challengeType === 'flip' ? 'flip' : 'map',
          flipOptions: s.flipOptions || [...FLIP_PRINCIPLES],
          joinRequests: s.joinRequests || [],
          joinPending: false,
          joinRejected: null,
          seerPicks: s.players?.reduce((acc: Record<string, string>, p: any) => {
            if (p.role === 'seer' && p.pick) acc[p.userId] = p.pick
            return acc
          }, {}),
          round,
        })
        localStorage.setItem('relfi_you_id', youId)
        if (s.hostUserId) localStorage.setItem('relfi_host_user_id', s.hostUserId)
        break
      }

      case 'player:joined': {
        const state = get()
        if (!state.players.find((p) => p.id === event.userId)) {
          set({ players: [...state.players, { id: event.userId, name: event.displayName, avatarHue: (state.players.length * 60) % 360, tokens: 0, connected: true, ready: event.ready ?? true }] })
        }
        break
      }

      case 'player:left':
        set((s) => ({ players: s.players.filter((p) => p.id !== event.userId) }))
        break

      case 'player:profile':
        set((s) => ({
          players: s.players.map((p) =>
            p.id === event.userId ? { ...p, name: event.displayName } : p
          ),
        }))
        break

      case 'player:connection':
        set((s) => ({ players: s.players.map((p) => p.id === event.userId ? { ...p, connected: event.status === 'connected' } : p) }))
        break

      case 'player:ready_state':
        set((s) => ({ players: s.players.map((p) => p.id === event.userId ? { ...p, ready: event.ready } : p) }))
        break

      case 'round:role_assigned':
        set({ youRole: event.role })
        break

      case 'round:started': {
        const cats = (event.categoryOptions || []).map(apiCategoryToCategory)
        const roles: Record<string, Role> = (event as any).roles || {}
        const seerPicks: Record<string, string> = (event as any).seerPicks || {}
        const lockedInfo: Record<string, { pick?: string }> = (event as any).locked || {}
        const round: Record<string, PlayerRound> = {}
        get().players.forEach((p) => {
          const role = roles[p.id] || 'solo'
          const l = lockedInfo[p.id]
          round[p.id] = { playerId: p.id, role, locked: !!l, pick: l?.pick, awarded: 0 }
        })
        const serverYouRole = roles[get().youId]
        const challengeType: ChallengeType = event.challengeType === 'flip' ? 'flip' : 'map'
        set({ phase: 'statement', cardId: undefined, statementText: event.statementText, statementImageUrl: event.statementImageUrl || '', statementVideoUrl: event.statementVideoUrl || '', roundIndex: event.roundNumber - 1, categories: cats, timerSeconds: event.timerSeconds, timerEnd: event.timerEnd || 0, maxRounds: event.maxRounds || get().maxRounds, round, clue: null, frictionExplanation: '', revealData: null, seerPicks, lobbyCountdown: 0, challengeType, flipOptions: event.flipOptions || [...FLIP_PRINCIPLES], youRole: serverYouRole || get().youRole })
        break
      }

      case 'seer:clue':
        set({
          clue: {
            variant: event.clueVariant,
            payload: event.cluePayload,
            clueType: (event as any).clueType,
            clueContent: (event as any).clueContent,
          }
        })
        break

      case 'player:locked': {
        // Everyone learns *that* a player locked; only the Seer's pick is public.
        // Keeping other players' picks out of the client is what makes bluffing real.
        const current = get().round[event.userId]
        const serverRole = get().seerPicks[event.userId] ? 'seer' : current?.role
        const revealPick =
          event.userId === get().youId || serverRole === 'seer' || !!(event as any).pick
        set((s) => ({
          round: {
            ...s.round,
            [event.userId]: {
              ...s.round[event.userId],
              playerId: event.userId,
              role: s.round[event.userId]?.role ?? (serverRole === 'seer' ? 'seer' : 'skeptic'),
              awarded: s.round[event.userId]?.awarded ?? 0,
              locked: true,
              pick: (revealPick ? (event as any).pick : undefined) || s.round[event.userId]?.pick,
            },
          },
        }))
        break
      }

      case 'seer:pick_revealed':
        set((s) => ({
          seerPicks: { ...s.seerPicks, [event.userId]: event.pick },
          // Mirror the pick on the round record too, so every view that reads
          // the Seer's mapping sees it even after a reconnect.
          round: {
            ...s.round,
            [event.userId]: {
              ...s.round[event.userId],
              playerId: event.userId,
              role: 'seer',
              awarded: s.round[event.userId]?.awarded ?? 0,
              pick: event.pick,
            },
          },
        }))
        break

      case 'round:timer_tick':
        set({ timerSeconds: event.secondsRemaining })
        break

      case 'round:reveal': {
        const round = { ...get().round }
        const existingPlayers = [...get().players]
        for (const a of event.perPlayerAnswers) {
          if (round[a.userId]) {
            round[a.userId] = { ...round[a.userId], role: a.role || round[a.userId].role || 'solo', pick: a.pick, awarded: a.tokensAwarded, locked: true, decision: a.decision, trustedSeerId: a.trustedSeerId }
          } else {
            round[a.userId] = { playerId: a.userId, role: a.role || 'solo', pick: a.pick, locked: true, awarded: a.tokensAwarded, decision: a.decision, trustedSeerId: a.trustedSeerId }
          }
          if (!existingPlayers.find((p) => p.id === a.userId)) {
            existingPlayers.push({
              id: a.userId, name: a.displayName, avatarHue: (existingPlayers.length * 60) % 360,
              tokens: 0, connected: true, ready: false,
            })
          }
        }
        set({
          phase: 'reveal', round, frictionExplanation: event.frictionExplanation || '', revealData: event,
          players: existingPlayers.map((p) => ({ ...p, tokens: p.tokens + (event.tokensAwarded[p.id] || 0) })),
        })
        break
      }

      case 'leaderboard:update': {
        const existing = get().players
        const merged = [...existing]
        for (const s of event.standings) {
          const idx = merged.findIndex((p) => p.id === s.userId)
          if (idx >= 0) {
            merged[idx] = { ...merged[idx], tokens: s.tokens }
          } else {
            merged.push({
              id: s.userId,
              name: s.displayName,
              avatarHue: (merged.length * 60) % 360,
              tokens: s.tokens,
              connected: true,
              ready: false,
            })
          }
        }
        set({ phase: 'leaderboard', standings: event.standings, players: merged })
        break
      }

      case 'game:ended':
        set({
          phase: 'final', finalStandings: event.finalStandings,
          players: event.finalStandings.map((s: any, i: number) => ({ id: s.userId, name: s.displayName, avatarHue: (i * 60) % 360, tokens: s.tokens, connected: true, ready: false })),
        })
        break

      case 'lobby:countdown':
        set({ lobbyCountdown: event.seconds })
        break

      case 'host:changed':
        set({ hostUserId: event.hostUserId })
        if (typeof window !== 'undefined') localStorage.setItem('relfi_host_user_id', event.hostUserId)
        break

      case 'join:pending':
        set({ joinPending: true })
        break

      case 'join:request':
        set((s) => ({
          joinRequests: s.joinRequests.some((r) => r.userId === event.userId)
            ? s.joinRequests
            : [...s.joinRequests, { userId: event.userId, displayName: event.displayName, avatarUrl: event.avatarUrl }],
        }))
        break

      case 'join:resolved':
        set((s) => ({ joinRequests: s.joinRequests.filter((r) => r.userId !== event.userId) }))
        break

      case 'join:rejected': {
        relfiSocket.disconnect()
        if (typeof window !== 'undefined') {
          localStorage.removeItem('relfi_room_id')
          localStorage.removeItem('relfi_ticket')
          localStorage.removeItem('relfi_room_code')
          localStorage.removeItem('relfi_you_id')
        }
        set({
          joinPending: false,
          joinRejected: event.message || 'The host did not let you into the room.',
          connected: false,
          players: [],
          joinRequests: [],
        })
        break
      }

      case 'phase:changed': {
        const mapped = mapPhase(event.phase)
        const update: Partial<Store> = { phase: mapped }
        if ((event as any).seconds) update.timerSeconds = (event as any).seconds
        if ((event as any).timerEnd) update.timerEnd = (event as any).timerEnd
        if ((event as any).maxRounds) update.maxRounds = (event as any).maxRounds
        set(update)
        break
      }

      case 'error':
        set({ error: event.message })
        break
    }
  },
}))

function mapPhase(backendPhase: string): Phase {
  const map: Record<string, Phase> = {
    lobby: 'lobby',
    role_assignment: 'statement',
    statement_revealed: 'statement',
    reveal: 'reveal',
    leaderboard: 'leaderboard',
    game_ended: 'final',
  }
  return map[backendPhase] || 'landing'
}

export function useYouRound() {
  const round = useGame((s) => s.round)
  const youId = useGame((s) => s.youId)
  return round[youId]
}

export function useCurrentCard(): StatementCard | undefined {
  return undefined
}
