/**
 * Cloudflare RealtimeKit helpers for the REL·FI voice table.
 *
 * One RealtimeKit meeting is shared by a game room. The meeting id lives in
 * the room's Durable Object so two players tapping "Join voice" at the same
 * time still land in the same call. The App Secret never reaches the browser:
 * the Worker adds each player as a short-lived participant and returns only
 * that participant's auth token.
 */

export const VOICE_PRESET_NAME = 'relfi-voice'

export type RealtimeKitEnv = {
  REALTIMEKIT_ACCOUNT_ID?: string
  REALTIMEKIT_APP_ID?: string
  REALTIMEKIT_API_TOKEN?: string
}

export function isVoiceConfigured(env: RealtimeKitEnv): boolean {
  return Boolean(env.REALTIMEKIT_ACCOUNT_ID && env.REALTIMEKIT_APP_ID && env.REALTIMEKIT_API_TOKEN)
}

export class RealtimeKitError extends Error {
  status: number
  detail?: unknown

  constructor(status: number, message: string, detail?: unknown) {
    super(message)
    this.name = 'RealtimeKitError'
    this.status = status
    this.detail = detail
  }
}

async function rkRequest<T = any>(
  env: RealtimeKitEnv,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const accountId = env.REALTIMEKIT_ACCOUNT_ID
  const appId = env.REALTIMEKIT_APP_ID
  const apiToken = env.REALTIMEKIT_API_TOKEN
  if (!accountId || !appId || !apiToken) {
    throw new RealtimeKitError(503, 'Voice table is not set up yet.')
  }

  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${accountId}/realtime/kit/${appId}${path}`,
    {
      ...init,
      headers: {
        Authorization: `Bearer ${apiToken}`,
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
    }
  )

  const body = (await res.json().catch(() => null)) as any
  if (!res.ok || body?.success === false) {
    const message =
      body?.errors?.[0]?.message ||
      (typeof body?.error === 'string' ? body.error : '') ||
      `RealtimeKit request failed (${res.status})`
    throw new RealtimeKitError(res.status, message, body)
  }
  return body as T
}

/**
 * Voice-only preset: every participant can publish microphone audio and hear
 * the room, with no camera, screen share, recording, chat, or waiting room.
 * Audio-only billing applies because view_type is AUDIO_ROOM.
 */
const VOICE_PRESET_BODY = {
  name: VOICE_PRESET_NAME,
  config: {
    max_screenshare_count: 0,
    max_video_streams: { desktop: 0, mobile: 0 },
    media: {
      audio: { enable_high_bitrate: true, enable_stereo: false },
      screenshare: { frame_rate: 0, quality: 'hd' },
      video: { frame_rate: 0, quality: 'hd' },
    },
    view_type: 'AUDIO_ROOM',
  },
  permissions: {
    accept_waiting_requests: false,
    can_accept_production_requests: false,
    can_change_participant_permissions: false,
    can_edit_display_name: false,
    can_livestream: false,
    can_record: false,
    can_spotlight: false,
    chat: {
      private: { can_receive: false, can_send: false, files: false, text: false },
      public: { can_send: false, files: false, text: false },
    },
    connected_meetings: {
      can_alter_connected_meetings: false,
      can_switch_connected_meetings: false,
      can_switch_to_parent_meeting: false,
    },
    disable_participant_audio: false,
    disable_participant_screensharing: false,
    disable_participant_video: false,
    hidden_participant: false,
    kick_participant: false,
    media: {
      audio: { can_produce: 'ALLOWED' },
      screenshare: { can_produce: 'NOT_ALLOWED' },
      video: { can_produce: 'NOT_ALLOWED' },
    },
    pin_participant: false,
    plugins: { can_close: false, can_edit_config: false, can_start: false, config: {} },
    polls: { can_create: false, can_view: false, can_vote: false },
    recorder_type: 'NONE',
    show_participant_list: false,
    waiting_room_type: 'SKIP',
  },
  ui: {
    design_tokens: {
      border_radius: 'rounded',
      border_width: 'thin',
      colors: {
        background: {
          600: '#fffbe8',
          700: '#fff4c2',
          800: '#ffe97a',
          900: '#ffd400',
          1000: '#fffdf5',
        },
        brand: {
          300: '#ff8f96',
          400: '#f25c66',
          500: '#e23b3b',
          600: '#c3202a',
          700: '#9d1820',
        },
        danger: '#b3141d',
        success: '#08717d',
        text: '#101012',
        text_on_brand: '#ffffff',
        video_bg: '#101012',
        warning: '#b36b00',
      },
      spacing_base: 4,
      theme: 'light',
    },
  },
}

async function findVoicePreset(env: RealtimeKitEnv): Promise<boolean> {
  const list = await rkRequest<any>(
    env,
    `/presets?search=${encodeURIComponent(VOICE_PRESET_NAME)}`
  )
  return (Array.isArray(list?.data) ? list.data : []).some(
    (preset: any) => preset?.name === VOICE_PRESET_NAME
  )
}

/** Create the voice preset once. Safe when two requests race each other. */
export async function ensureVoicePreset(env: RealtimeKitEnv): Promise<string> {
  if (await findVoicePreset(env)) return VOICE_PRESET_NAME

  try {
    await rkRequest(env, '/presets', {
      method: 'POST',
      body: JSON.stringify(VOICE_PRESET_BODY),
    })
  } catch (err) {
    // Another request may have created it between our list and create calls.
    if (await findVoicePreset(env).catch(() => false)) return VOICE_PRESET_NAME
    throw err
  }
  return VOICE_PRESET_NAME
}

export async function createVoiceMeeting(env: RealtimeKitEnv, title: string): Promise<string> {
  const result = await rkRequest<any>(env, '/meetings', {
    method: 'POST',
    body: JSON.stringify({
      title,
      record_on_start: false,
      summarize_on_end: false,
      transcribe_on_end: false,
      persist_chat: false,
      // Keep the room warm between rounds so a reconnect keeps the same call.
      session_keep_alive_time_in_secs: 300,
    }),
  })
  const id = result?.data?.id
  if (!id) throw new RealtimeKitError(502, 'RealtimeKit did not return a meeting id')
  return id
}

export async function addVoiceParticipant(
  env: RealtimeKitEnv,
  meetingId: string,
  input: { name: string; customId: string }
): Promise<string> {
  const result = await rkRequest<any>(env, `/meetings/${meetingId}/participants`, {
    method: 'POST',
    body: JSON.stringify({
      name: input.name.slice(0, 60),
      preset_name: VOICE_PRESET_NAME,
      custom_participant_id: input.customId,
      // A voice token only needs to outlast one game session.
      token: { expires_on: new Date(Date.now() + 6 * 60 * 60 * 1000).toISOString() },
    }),
  })
  const token = result?.data?.token
  if (!token) throw new RealtimeKitError(502, 'RealtimeKit did not return a participant token')
  return token
}
