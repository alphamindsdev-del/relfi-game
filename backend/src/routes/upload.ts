import { Hono } from 'hono'
import { AuthMiddleware } from '../middleware/auth'
import { AdminOnly } from '../middleware/admin-only'
import { uploadImage, uploadVideo, MAX_VIDEO_SIZE } from '../lib/uploads'
import type { Env } from '../index'
import { storeGet, storePut } from '../lib/store'

export const uploadRoutes = new Hono<{ Bindings: Env }>()

uploadRoutes.post('/upload/clue-image', AuthMiddleware, AdminOnly, async (c) => {
  const formData = await c.req.formData()
  const file = formData.get('file')
  if (!file || typeof file === 'string') {
    return c.json({ error: 'Image file required', code: 'INVALID_REQUEST' }, 400)
  }

  try {
    const { url, key } = await uploadImage(c.env, 'clues', file)
    return c.json({ url, key })
  } catch (e: any) {
    return c.json({ error: e.message, code: 'INVALID_REQUEST' }, 400)
  }
})

uploadRoutes.post('/upload/statement-image', AuthMiddleware, AdminOnly, async (c) => {
  const formData = await c.req.formData()
  const file = formData.get('file')
  if (!file || typeof file === 'string') {
    return c.json({ error: 'Image file required', code: 'INVALID_REQUEST' }, 400)
  }

  try {
    const { url, key } = await uploadImage(c.env, 'statements', file)
    return c.json({ url, key })
  } catch (e: any) {
    return c.json({ error: e.message, code: 'INVALID_REQUEST' }, 400)
  }
})

uploadRoutes.post('/upload/statement-video', AuthMiddleware, AdminOnly, async (c) => {
  const formData = await c.req.formData()
  const file = formData.get('file')
  if (!file || typeof file === 'string') {
    return c.json({ error: 'Video file required', code: 'INVALID_REQUEST' }, 400)
  }
  if (file.size > MAX_VIDEO_SIZE) {
    return c.json({ error: 'Video file too large. Max 95MB. Compress it and try again.', code: 'FILE_TOO_LARGE' }, 400)
  }

  try {
    const { url, key } = await uploadVideo(c.env, 'statements', file)
    return c.json({ url, key })
  } catch (e: any) {
    return c.json({ error: e.message, code: 'INVALID_REQUEST' }, 400)
  }
})

uploadRoutes.post('/upload/clue-video', AuthMiddleware, AdminOnly, async (c) => {
  const formData = await c.req.formData()
  const file = formData.get('file')
  if (!file || typeof file === 'string') {
    return c.json({ error: 'Video file required', code: 'INVALID_REQUEST' }, 400)
  }
  if (file.size > MAX_VIDEO_SIZE) {
    return c.json({ error: 'Video file too large. Max 95MB. Compress it and try again.', code: 'FILE_TOO_LARGE' }, 400)
  }

  try {
    const { url, key } = await uploadVideo(c.env, 'clues', file)
    return c.json({ url, key })
  } catch (e: any) {
    return c.json({ error: e.message, code: 'INVALID_REQUEST' }, 400)
  }
})

uploadRoutes.post('/upload/tutorial', AuthMiddleware, AdminOnly, async (c) => {
  const formData = await c.req.formData()
  const file = formData.get('file')
  if (!file || typeof file === 'string') {
    return c.json({ error: 'Video file required', code: 'INVALID_REQUEST' }, 400)
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'mp4'
  const allowed = ['mp4', 'm4v', 'webm', 'mov', 'ogv']
  if (!allowed.includes(ext)) {
    return c.json({ error: `Invalid file type. Allowed: ${allowed.join(', ')}`, code: 'INVALID_FILE' }, 400)
  }

  if (file.size > MAX_VIDEO_SIZE) {
    return c.json({ error: 'File too large. Max 95MB', code: 'FILE_TOO_LARGE' }, 400)
  }

  const key = `tutorial/latest.${ext}`
  const contentType = file.type || 'video/mp4'

  const buffer = await file.arrayBuffer()
  await c.env.ASSETS.put(key, buffer, {
    httpMetadata: { contentType },
  })

  // verify
  const head = await c.env.ASSETS.head(key)
  if (!head) {
    return c.json({ error: 'R2 put succeeded but object not found after write', code: 'R2_VERIFY_FAILED' }, 500)
  }

  const url = `https://relfi-games.alphamindsdev.workers.dev/api/tutorial/video`
  await storePut(c.env.DB, 'tutorial_meta', JSON.stringify({
    url,
    r2key: key,
    filename: file.name,
    uploadedAt: Date.now(),
    size: buffer.byteLength,
  }))

  return c.json({ url, uploadedAt: Date.now(), size: buffer.byteLength })
})

function parseRange(rangeHeader: string | null, size: number): { offset: number; length: number } | null {
  if (!rangeHeader) return null
  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim())
  if (!match) return null
  const [, startRaw, endRaw] = match
  let start = startRaw ? parseInt(startRaw, 10) : NaN
  let end = endRaw ? parseInt(endRaw, 10) : NaN
  if (Number.isNaN(start) && Number.isNaN(end)) return null
  if (Number.isNaN(start)) {
    // bytes=-500 means the last 500 bytes
    start = Math.max(0, size - end)
    end = size - 1
  } else if (Number.isNaN(end) || end >= size) {
    end = size - 1
  }
  if (start > end || start >= size) return null
  return { offset: start, length: end - start + 1 }
}

async function serveAsset(c: any, key: string, cacheSeconds: number): Promise<Response> {
  const head = await c.env.ASSETS.head(key)
  if (!head) return c.json({ error: 'Asset not found', code: 'NOT_FOUND' }, 404)

  const headers = new Headers()
  head.writeHttpMetadata(headers)
  headers.set('Accept-Ranges', 'bytes')
  headers.set('Cache-Control', `public, max-age=${cacheSeconds}`)
  headers.set('Access-Control-Allow-Origin', '*')
  headers.set('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS')

  const size = head.size
  const range = parseRange(c.req.header('range') || null, size)
  if (range) {
    const object = await c.env.ASSETS.get(key, { range: { offset: range.offset, length: range.length } })
    if (!object) return c.json({ error: 'Asset not found', code: 'NOT_FOUND' }, 404)
    headers.set('Content-Range', `bytes ${range.offset}-${range.offset + range.length - 1}/${size}`)
    headers.set('Content-Length', String(range.length))
    return new Response(object.body, { status: 206, headers })
  }

  const object = await c.env.ASSETS.get(key)
  if (!object) return c.json({ error: 'Asset not found', code: 'NOT_FOUND' }, 404)
  headers.set('Content-Length', String(size))
  return new Response(object.body, { headers })
}

uploadRoutes.on('GET', '/tutorial/video', async (c) => {
  let key = 'tutorial/latest.mp4'
  try {
    const meta = await storeGet(c.env.DB, 'tutorial_meta')
    if (meta) {
      const parsed = JSON.parse(meta) as { r2key?: string }
      if (parsed.r2key) key = parsed.r2key
    }
  } catch {}
  return serveAsset(c, key, 31536000)
})

uploadRoutes.get('/assets/:key{.+}', async (c) => {
  const key = c.req.param('key')
  if (!key) return c.json({ error: 'Asset not found', code: 'NOT_FOUND' }, 404)
  return serveAsset(c, key, 31536000)
})

uploadRoutes.get('/tutorial/info', async (c) => {
  try {
    const meta = await storeGet(c.env.DB, 'tutorial_meta')
    if (!meta) {
      return c.json({ exists: false })
    }
    return c.json({ exists: true, ...JSON.parse(meta) })
  } catch {
    return c.json({ exists: false })
  }
})
