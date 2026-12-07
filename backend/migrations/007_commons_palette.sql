-- Align stored category colours with the AlphaMinds Commons palette.
-- Only touches rows still carrying the old violet accent; admin-chosen
-- colours (including custom ones) are left untouched.
UPDATE categories
SET color_hex = '#4ECDC4'
WHERE UPPER(color_hex) = '#8B5CF6';
