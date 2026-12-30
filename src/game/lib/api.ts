import type {
  ApiCategory,
  ApiDeck,
  ApiDeckDetail,
  ApiStatementCard,
  ApiPendingCard,
  ApiGeneratedCard,
  ApiLeaderboard,
  ApiUser,
  ApiRoom,
  ApiRoomHistory,
  ApiUserStats,
  ApiUserProfile,
} from './types'

const DEFAULT_API_BASE = 'https://relfi-games.alphamindsdev.workers.dev/api'

/** Override with VITE_RELFI_API_URL to point the client at a local worker. */
export const API_BASE = (
  (import.meta as any).env?.VITE_RELFI_API_URL || DEFAULT_API_BASE
).replace(/\/$/, '')

function getToken(): string | null {
  if (typeof window === 'undefined') return null
  const match = document.cookie.match(/(?:^|;\s*)token=([^;]+)/)
  if (match) return match[1]
  return localStorage.getItem('relfi_token')
}

function setToken(token: string) {
  localStorage.setItem('relfi_token', token)
  document.cookie = `token=${token}; path=/; max-age=86400; SameSite=Lax; Secure`
}

function clearToken() {
  localStorage.removeItem('relfi_token')
  document.cookie = 'token=; path=/; max-age=0'
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`
  }

  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, { ...options, headers })
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the game server. Check your internet connection and try again.')
  }

  if (!res.ok) {
    const raw = await res.text().catch(() => '')
    let body: any = {}
    try {
      body = raw ? JSON.parse(raw) : {}
    } catch {
      body = {}
    }
    const fallback = body.error || body.message || raw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160)
    throw new ApiError(
      res.status,
      body.code || `HTTP_${res.status}`,
      errorText(fallback, res.status, options.method || 'GET', path)
    )
  }

  return res.json()
}

/** Validation errors arrive as objects; never render "[object Object]" or "Unknown error". */
function errorText(error: unknown, status: number, method = 'GET', path = ''): string {
  if (typeof error === 'string' && error && error.toLowerCase() !== 'unknown error') return error
  if (error && typeof error === 'object') {
    const e = error as any
    const issue = e.issues?.[0]?.message || (e.fieldErrors && Object.values(e.fieldErrors)[0])
    const first = Array.isArray(issue) ? issue[0] : issue
    if (typeof first === 'string' && first) return first
  }
  if (status === 0) return 'Could not reach the game server. Check your internet connection and try again.'
  if (status === 400) return `The request was not accepted (${method} ${path}). Check the fields and try again.`
  if (status === 401) return 'Please sign in again.'
  if (status === 403) return 'Your account is not allowed to do that.'
  if (status === 404) return 'That room, account or item was not found.'
  if (status === 409) return 'That name or action clashes with something that already exists.'
  if (status === 413) return 'That file is too large. Choose a smaller file.'
  if (status === 429) return 'Too many requests. Wait a moment and try again.'
  if (status >= 500) return `The game server had a problem (${status}). Please try again in a moment.`
  return `Request failed (${status}): ${method} ${path}`
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

// ===== Auth =====

export async function signup(email: string, password: string, displayName: string) {
  const data = await request<{ token: string; user: ApiUser }>('/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ email, password, display_name: displayName }),
  })
  setToken(data.token)
  return data
}

/** Play without an account. Tokens and history are not kept for guests. */
export async function guestSignIn(displayName: string) {
  const data = await request<{ token: string; user: ApiUser; notice?: string }>('/auth/guest', {
    method: 'POST',
    body: JSON.stringify({ display_name: displayName }),
  })
  setToken(data.token)
  return data
}

export async function login(email: string, password: string) {
  const data = await request<{ token: string; user: ApiUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  })
  setToken(data.token)
  return data
}

export async function requestMagicLink(email: string) {
  return request<{ message: string }>('/auth/magic-link', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

export async function exchangeMagicLink(token: string) {
  const data = await request<{ token: string }>(`/auth/magic-link/verify?token=${encodeURIComponent(token)}`)
  setToken(data.token)
  return data
}

export async function requestPasswordReset(email: string) {
  return request<{ message: string }>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

export async function resetPassword(token: string, password: string) {
  const data = await request<{ token: string; user: ApiUser }>('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, password }),
  })
  setToken(data.token)
  return data
}

export function logout() {
  clearToken()
}

export function isAuthenticated(): boolean {
  return !!getToken()
}

// ===== Categories =====

export async function getCategories(): Promise<ApiCategory[]> {
  return request('/categories')
}

export async function getCategory(id: string): Promise<ApiCategory> {
  return request(`/categories/${id}`)
}

export async function createCategory(data: Partial<ApiCategory>): Promise<ApiCategory> {
  return request('/categories', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export async function updateCategory(id: string, data: Partial<ApiCategory>): Promise<ApiCategory> {
  return request(`/categories/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}

export async function deleteCategory(id: string): Promise<void> {
  await request(`/categories/${id}`, { method: 'DELETE' })
}

// ===== Decks =====

export async function getDecks(published?: boolean): Promise<ApiDeck[]> {
  const qs = published ? '?published=true' : ''
  return request(`/decks${qs}`)
}

export async function getDeck(id: string): Promise<ApiDeckDetail> {
  return request(`/decks/${id}`)
}

export async function createDeck(data: { title: string; description?: string; category_ids?: string[] }): Promise<ApiDeck> {
  return request('/decks', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export async function updateDeck(id: string, data: Partial<ApiDeck> & { category_ids?: string[] }): Promise<ApiDeck> {
  return request(`/decks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}

export async function deleteDeck(id: string): Promise<void> {
  await request(`/decks/${id}`, { method: 'DELETE' })
}

export async function publishDeck(id: string): Promise<void> {
  await request(`/decks/${id}/publish`, { method: 'POST' })
}

// ===== Statement Cards =====

export async function createCard(deckId: string, data: {
  statement_text?: string
  statement_image_url?: string
  statement_video_url?: string
  correct_category_id: string
  friction_explanation?: string
  clue_variant?: string
  clue_payload?: string
  clue_type?: string
  clue_content?: string
  difficulty?: string
  flip_principle?: string
  flip_explanation?: string
  audience?: string
  challenge_type?: string
}): Promise<ApiStatementCard> {
  return request(`/decks/${deckId}/cards`, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export async function updateCard(deckId: string, cardId: string, data: Partial<ApiStatementCard>): Promise<ApiStatementCard> {
  return request(`/decks/${deckId}/cards/${cardId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}

async function uploadFile(path: string, file: File): Promise<{ url: string; key: string }> {
  const formData = new FormData()
  formData.append('file', file)
  const token = getToken()
  let res: Response
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    })
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Upload failed: no connection to the server. Check your internet and try again.')
  }
  if (!res.ok) {
    const raw = await res.text().catch(() => '')
    let body: any = {}
    try { body = raw ? JSON.parse(raw) : {} } catch { body = {} }
    const msg = body.error || (res.status === 413 ? 'File too large for upload. Choose a smaller file.' : `Upload failed (${res.status}).`)
    throw new ApiError(res.status, body.code || 'UPLOAD_FAILED', msg)
  }
  return res.json()
}

export async function uploadClueImage(file: File): Promise<{ url: string; key: string }> {
  return uploadFile('/upload/clue-image', file)
}

export async function uploadClueVideo(file: File): Promise<{ url: string; key: string }> {
  return uploadFile('/upload/clue-video', file)
}

export async function uploadStatementVideo(file: File): Promise<{ url: string; key: string }> {
  return uploadFile('/upload/statement-video', file)
}

export async function uploadTutorial(file: File): Promise<{ url: string; uploadedAt: number }> {
  const formData = new FormData()
  formData.append('file', file)
  const token = getToken()
  const res = await fetch(`${API_BASE}/upload/tutorial`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: 'Upload failed' }))
    throw new ApiError(res.status, 'UPLOAD_FAILED', body.error || 'Upload failed')
  }
  return res.json()
}

export async function getTutorialInfo(): Promise<{ exists: boolean; url?: string; filename?: string; uploadedAt?: number }> {
  const res = await fetch(`${API_BASE}/tutorial/info`)
  if (!res.ok) return { exists: false }
  const data = await res.json()
  if (data.exists) {
    data.url = `${API_BASE}/tutorial/video`
  }
  return data
}

export const TUTORIAL_VIDEO_URL = `${API_BASE.replace('/api', '')}/api/tutorial/video`

export async function deleteCard(deckId: string, cardId: string): Promise<void> {
  await request(`/decks/${deckId}/cards/${cardId}`, { method: 'DELETE' })
}

// ===== AI statement drafts =====

export async function generateCards(deckId: string, data: {
  count: number
  difficulty: 'easy' | 'medium' | 'hard' | 'mixed'
  category_ids?: string[]
  topic?: string
  audience?: 'both' | 'solo' | 'group'
}): Promise<ApiGeneratedCard[]> {
  const res = await request<{ success: boolean; cards: ApiGeneratedCard[] }>('/admin/generate-cards', {
    method: 'POST',
    body: JSON.stringify({ deck_id: deckId, ...data }),
  })
  return res.cards
}

export async function bulkCreateCards(deckId: string, cards: ApiGeneratedCard[]): Promise<ApiStatementCard[]> {
  const res = await request<{ success: boolean; imported: number; cards: ApiStatementCard[] }>(`/decks/${deckId}/cards/bulk-create`, {
    method: 'POST',
    body: JSON.stringify({ cards: cards.map((c) => ({ ...c, clue_type: c.clue_content ? 'text' : 'none' })) }),
  })
  return res.cards
}

// ===== Statement image uploads & pending cards =====

export async function uploadStatementImage(file: File): Promise<{ url: string; key: string }> {
  return uploadFile('/upload/statement-image', file)
}

export async function uploadBulkStatementImages(deckId: string, files: File[]): Promise<{ success: boolean; imported: number; cards: ApiPendingCard[] }> {
  const formData = new FormData()
  files.forEach((f) => formData.append('files', f))
  const token = getToken()
  const res = await fetch(`${API_BASE}/decks/${deckId}/cards/bulk-images`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: 'Upload failed' }))
    throw new ApiError(res.status, 'IMPORT_FAILED', body.error || 'Upload failed')
  }
  return res.json()
}

export async function getPendingCards(deckId: string): Promise<ApiPendingCard[]> {
  return request(`/decks/${deckId}/cards/pending`)
}

export async function convertPendingCard(deckId: string, pendingId: string, data: Partial<ApiStatementCard>): Promise<ApiStatementCard> {
  return request(`/decks/${deckId}/cards/pending/${pendingId}/convert`, {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export async function deletePendingCard(deckId: string, pendingId: string): Promise<void> {
  await request(`/decks/${deckId}/cards/pending/${pendingId}`, { method: 'DELETE' })
}

export async function bulkImportCards(deckId: string, file: File): Promise<{ success: boolean; imported: number }> {
  const formData = new FormData()
  formData.append('file', file)
  const token = getToken()
  const res = await fetch(`${API_BASE}/decks/${deckId}/cards/bulk-import`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  })
  if (!res.ok) throw new ApiError(res.status, 'IMPORT_FAILED', 'Import failed')
  return res.json()
}

// ===== Leaderboard =====

export async function getLeaderboard(period: 'all' | 'week' = 'all'): Promise<ApiLeaderboard> {
  return request(`/leaderboard?period=${period}`)
}

// ===== Rooms =====

export async function createRoom(deckId: string, mode: string): Promise<{ room_id: string; room_code: string }> {
  return request('/rooms', {
    method: 'POST',
    body: JSON.stringify({ deck_id: deckId, mode }),
  })
}

export async function getRoom(code: string): Promise<ApiRoom> {
  return request(`/rooms/${code}`)
}

export async function joinRoom(code: string): Promise<{ room_id: string; ticket: string; pending?: boolean }> {
  return request(`/rooms/${code}/join`, { method: 'POST' })
}

export async function getRoomHistory(roomId: string): Promise<ApiRoomHistory[]> {
  return request(`/rooms/${roomId}/history`)
}

/** Ask the Worker for a short-lived Cloudflare RealtimeKit token for this room's voice table. */
export async function getVoiceToken(
  code: string
): Promise<{ token: string; meeting_id: string; preset: string }> {
  return request(`/rooms/${encodeURIComponent(code.toUpperCase())}/voice`, { method: 'POST' })
}

// ===== Users =====

export async function getMe(): Promise<ApiUser> {
  return request('/users/me')
}

export async function updateMe(data: { display_name?: string; avatar_url?: string }): Promise<ApiUser> {
  return request('/users/me', {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}

export async function getMyStats(): Promise<ApiUserStats> {
  return request('/users/me/stats')
}

export async function getMyProfile(): Promise<ApiUserProfile> {
  return request('/users/me/profile')
}

// ===== Admin: accounts =====

export async function getAdminUsers(query?: string): Promise<ApiUser[]> {
  const qs = query ? `?q=${encodeURIComponent(query)}` : ''
  return request(`/admin/users${qs}`)
}

export async function setUserRole(id: string, role: 'player' | 'admin'): Promise<ApiUser> {
  return request(`/admin/users/${id}/role`, {
    method: 'PATCH',
    body: JSON.stringify({ role }),
  })
}
