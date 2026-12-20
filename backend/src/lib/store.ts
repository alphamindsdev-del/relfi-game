/**
 * D1 backed short lived key/value store.
 *
 * Room codes, WebSocket tickets, sign-in tokens and tutorial metadata used to
 * live in Cloudflare KV. The free KV plan allows only 1,000 writes per day,
 * and when that limit was hit every sign-in email and every new game failed.
 * D1 allows 100,000 writes per day, so these values now live in `kv_store`.
 */

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000)
}

export async function storeGet(db: D1Database, key: string): Promise<string | null> {
  try {
    const row = await db
      .prepare('SELECT value, expires_at FROM kv_store WHERE key = ?')
      .bind(key)
      .first<{ value: string; expires_at: number | null }>()
    if (!row) return null
    if (typeof row.expires_at === 'number' && row.expires_at <= nowSeconds()) {
      await storeDelete(db, key).catch(() => {})
      return null
    }
    return row.value
  } catch (e) {
    console.error('storeGet failed:', key, e)
    return null
  }
}

export async function storePut(
  db: D1Database,
  key: string,
  value: string,
  ttlSeconds?: number
): Promise<void> {
  const expiresAt = ttlSeconds ? nowSeconds() + ttlSeconds : null
  await db
    .prepare(
      `INSERT INTO kv_store (key, value, expires_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at`
    )
    .bind(key, value, expiresAt)
    .run()
}

export async function storeDelete(db: D1Database, key: string): Promise<void> {
  await db.prepare('DELETE FROM kv_store WHERE key = ?').bind(key).run()
}
