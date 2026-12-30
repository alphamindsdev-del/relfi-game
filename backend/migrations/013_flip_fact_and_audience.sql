-- Season One: each statement carries both answer keys (MAP fiction pattern and
-- FLIP Facts Today principle), can be marked for solo or group play, and rounds
-- record which challenge type (MAP or FLIP) was played.

ALTER TABLE statement_cards ADD COLUMN flip_principle TEXT;
ALTER TABLE statement_cards ADD COLUMN flip_explanation TEXT;
ALTER TABLE statement_cards ADD COLUMN audience TEXT NOT NULL DEFAULT 'both';
ALTER TABLE statement_cards ADD COLUMN challenge_type TEXT NOT NULL DEFAULT 'auto';

-- Fill the FLIP answer key for the existing AROPE cards from their pattern.
UPDATE statement_cards SET flip_principle = CASE correct_category_id
  WHEN 'cat_f1' THEN 'A'
  WHEN 'cat_f2' THEN 'R'
  WHEN 'cat_f3' THEN 'O'
  WHEN 'cat_f4' THEN 'P'
  WHEN 'cat_f5' THEN 'E'
  ELSE 'A'
END WHERE flip_principle IS NULL;

ALTER TABLE rounds ADD COLUMN challenge_type TEXT NOT NULL DEFAULT 'map';
ALTER TABLE round_answers ADD COLUMN chosen_principle TEXT;
