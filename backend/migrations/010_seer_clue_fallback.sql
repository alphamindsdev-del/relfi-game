-- Give every card a written clue so the Seer always has something to review.
-- Cards without an uploaded image and without clue text get the definition of
-- their own pattern as the partial clue.

UPDATE statement_cards
SET clue_type = 'text',
    clue_variant = 'partial_text',
    clue_content = (SELECT definition FROM categories WHERE categories.id = statement_cards.correct_category_id),
    clue_payload = json_object(
      'text',
      (SELECT definition FROM categories WHERE categories.id = statement_cards.correct_category_id)
    )
WHERE (clue_type IS NULL OR clue_type = 'none' OR clue_type = '')
  AND (clue_content IS NULL OR clue_content = '')
  AND EXISTS (
    SELECT 1 FROM categories WHERE categories.id = statement_cards.correct_category_id
  );
