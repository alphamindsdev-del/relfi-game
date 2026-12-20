-- Short lived values (room codes, WebSocket tickets, sign-in tokens, tutorial
-- metadata). These used to live in Cloudflare KV, but the free KV plan allows
-- only 1,000 writes a day and that broke sign-in emails and games.
CREATE TABLE IF NOT EXISTS kv_store (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  expires_at INTEGER
);

-- Fixed window counters for the email and guest rate limits.
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);
