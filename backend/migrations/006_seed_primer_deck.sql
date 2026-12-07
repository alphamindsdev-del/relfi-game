-- The AROPE Primer: a published starter deck so a new deployment is playable
-- immediately. Statements follow the Player's Guide priority rules (power,
-- hierarchy and rigidity are mapped before evidence).

INSERT INTO decks (id, title, description, is_published, created_by, created_at, updated_at)
VALUES (
  'deck_arope_primer',
  'The AROPE Primer',
  'Ten statements across the five fiction patterns. The deck to learn the game on.',
  1,
  NULL,
  1710000000,
  1710000000
);

INSERT INTO deck_categories (deck_id, category_id) VALUES
  ('deck_arope_primer', 'cat_f1'),
  ('deck_arope_primer', 'cat_f2'),
  ('deck_arope_primer', 'cat_f3'),
  ('deck_arope_primer', 'cat_f4'),
  ('deck_arope_primer', 'cat_f5');

INSERT INTO statement_cards
  (id, deck_id, statement_text, correct_category_id, friction_explanation, clue_variant, clue_payload, clue_type, clue_content, difficulty, sort_order, is_active, created_at)
VALUES
  (
    'card_primer_01', 'deck_arope_primer',
    'There is no need to ask why the rule exists. The rule exists because I am the father and I said so.',
    'cat_f1',
    'Obedience is asked for on the basis of the role itself, not on reasons a child could examine. The friction is duty versus independent thought.',
    'partial_text', '{"text":"The legitimacy comes from the position, not the argument."}', 'text',
    'The legitimacy comes from the position, not the argument.',
    'easy', 1, 1, 1710000000
  ),
  (
    'card_primer_02', 'deck_arope_primer',
    'This practice must never be questioned. Anyone who questions it is trying to destroy our way of life.',
    'cat_f2',
    'Doubt is treated as betrayal and the rule is framed as absolute. That is rigidity, not a defended position.',
    'narrowed_list', '{"narrowed_ids":["cat_f2","cat_f3"]}', 'none', NULL,
    'easy', 2, 1, 1710000000
  ),
  (
    'card_primer_03', 'deck_arope_primer',
    'Anyone who is struggling financially is simply bad with money.',
    'cat_f3',
    'A complex, structural reality is reduced to one personal cause. Neat explanations like this hide the factors that actually matter.',
    'partial_text', '{"text":"One cause is being made to explain an entire life situation."}', 'text',
    'One cause is being made to explain an entire life situation.',
    'medium', 3, 1, 1710000000
  ),
  (
    'card_primer_04', 'deck_arope_primer',
    'Two colleagues missed the same deadline. Only the junior one was formally disciplined, even though both report to the same manager.',
    'cat_f4',
    'Equals in responsibility are treated unequally, and the difference tracks status rather than the act. That is a power imbalance.',
    'exact_answer', '"cat_f4"', 'none', NULL,
    'medium', 4, 1, 1710000000
  ),
  (
    'card_primer_05', 'deck_arope_primer',
    'Studies prove that this crystal realigns your energy fields and cures chronic illness.',
    'cat_f5',
    'A factual and scientific register is used without any verifiable support. The tension is proof, not power or hierarchy.',
    'narrowed_list', '{"narrowed_ids":["cat_f5","cat_f2"]}', 'none', NULL,
    'medium', 5, 1, 1710000000
  ),
  (
    'card_primer_06', 'deck_arope_primer',
    'She has been teaching for thirty years, so whatever she says about this subject is correct.',
    'cat_f1',
    'Experience is being turned into unquestionable authority. The claim stands on the role, not on the reasoning.',
    'partial_text', '{"text":"Status is doing the work that evidence should be doing."}', 'text',
    'Status is doing the work that evidence should be doing.',
    'easy', 6, 1, 1710000000
  ),
  (
    'card_primer_07', 'deck_arope_primer',
    'There is only one correct way to raise a child. Every other approach is neglect.',
    'cat_f2',
    'Alternatives are not weighed, they are ruled out in advance. Rigidity shows up as an absolute with no room for nuance.',
    'exact_answer', '"cat_f2"', 'none', NULL,
    'easy', 7, 1, 1710000000
  ),
  (
    'card_primer_08', 'deck_arope_primer',
    'Cities are dangerous places, because crime happens in cities.',
    'cat_f3',
    'A single factor is made to carry a whole conclusion, and the reasoning runs in a circle. That is oversimplification.',
    'partial_text', '{"text":"The explanation is really just the claim restated."}', 'text',
    'The explanation is really just the claim restated.',
    'hard', 8, 1, 1710000000
  ),
  (
    'card_primer_09', 'deck_arope_primer',
    'The two roommates split the rent equally, but only one of them is allowed a say in who visits.',
    'cat_f4',
    'Shared cost, unequal voice. The tension comes from unequal control between people who should be equals.',
    'narrowed_list', '{"narrowed_ids":["cat_f4","cat_f1"]}', 'none', NULL,
    'medium', 9, 1, 1710000000
  ),
  (
    'card_primer_10', 'deck_arope_primer',
    'Everyone knows the new policy was scientifically proven to work. Nobody has actually seen the study.',
    'cat_f5',
    'Certainty is asserted while the support is explicitly absent. Evidence Strain applies because proof is the central issue.',
    'partial_text', '{"text":"The claim keeps the vocabulary of proof while removing the proof."}', 'text',
    'The claim keeps the vocabulary of proof while removing the proof.',
    'hard', 10, 1, 1710000000
  );
