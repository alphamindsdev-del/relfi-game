-- Statement cards can use a short-form video instead of an image or text.
ALTER TABLE statement_cards ADD COLUMN statement_video_url TEXT;

-- Guests play without an account. Their rows are removed after 24 hours and
-- they never appear on the token board or keep tokens.
ALTER TABLE users ADD COLUMN is_guest INTEGER NOT NULL DEFAULT 0;
