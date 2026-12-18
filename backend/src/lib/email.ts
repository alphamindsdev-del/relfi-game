import type { Env } from '../index'

export type EmailMessage = {
  to: string
  subject: string
  html: string
  text?: string
}

/** Resend is the transactional email provider. Nothing is sent without a key. */
export function isEmailConfigured(env: Env): boolean {
  return !!env.RESEND_API_KEY
}

export function emailFrom(env: Env): string {
  return env.RESEND_FROM || 'REL·FI <onboarding@resend.dev>'
}

export async function sendEmail(env: Env, message: EmailMessage): Promise<boolean> {
  if (!env.RESEND_API_KEY) return false

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: emailFrom(env),
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
    })
    if (!res.ok) {
      console.error('Resend email failed:', res.status, await res.text().catch(() => ''))
      return false
    }
    return true
  } catch (e) {
    console.error('Resend email error:', e)
    return false
  }
}

export function appUrl(env: Env): string {
  return (env.APP_URL || 'https://relfi-game.alphamindsdev.workers.dev').replace(/\/$/, '')
}
