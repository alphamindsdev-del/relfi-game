import type { Env } from '../index'

const ALLOWED_IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg']
const MAX_IMAGE_SIZE = 5 * 1024 * 1024

const ALLOWED_VIDEO_EXT = ['mp4', 'm4v', 'webm', 'mov', 'ogv', 'ogg']
// Cloudflare accepts request bodies up to 100MB on a Worker. There is no
// duration limit: a long or short clip is fine as long as the file fits.
export const MAX_VIDEO_SIZE = 95 * 1024 * 1024

export async function uploadImage(env: Env, folder: string, file: File): Promise<{ url: string; key: string }> {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'png'
  if (!ALLOWED_IMAGE_EXT.includes(ext)) {
    throw new Error(`Invalid file type. Allowed: ${ALLOWED_IMAGE_EXT.join(', ')}`)
  }
  if (file.size > MAX_IMAGE_SIZE) {
    throw new Error('File too large. Max 5MB')
  }

  const key = `${folder}/${Date.now()}-${crypto.randomUUID()}.${ext}`
  await env.ASSETS.put(key, file.stream(), {
    httpMetadata: { contentType: file.type },
  })

  const url = `https://relfi-games.alphamindsdev.workers.dev/api/assets/${key}`
  return { url, key }
}

export async function uploadVideo(env: Env, folder: string, file: File): Promise<{ url: string; key: string }> {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'mp4'
  if (!ALLOWED_VIDEO_EXT.includes(ext)) {
    throw new Error(`Invalid video type. Allowed: ${ALLOWED_VIDEO_EXT.join(', ')}`)
  }
  if (file.size > MAX_VIDEO_SIZE) {
    throw new Error('Video file too large. Max 95MB. Compress it and try again.')
  }
  if (file.size === 0) {
    throw new Error('The video file is empty.')
  }

  const key = `${folder}/${Date.now()}-${crypto.randomUUID()}.${ext}`
  await env.ASSETS.put(key, file.stream(), {
    httpMetadata: { contentType: file.type || 'video/mp4' },
  })

  const url = `https://relfi-games.alphamindsdev.workers.dev/api/assets/${key}`
  return { url, key }
}
