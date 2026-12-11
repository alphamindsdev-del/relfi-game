-- Remove dashes and hyphens from deck, category and card copy.

UPDATE decks SET title = 'REL·FI Season 1' WHERE title = 'Rel-Fi Season 1';
UPDATE decks SET title = 'REL·FI Game 02' WHERE title = 'Rel-Fi Game 02';
UPDATE decks SET title = 'REL·FI Game 03' WHERE title = 'Rel -Fi Game 03';

UPDATE decks
SET description = 'Season 1 focuses on 5 fiction types called AROPE (F1 to F5).' || char(10) || char(10) ||
    'It is a starter deck covering all five fiction patterns from the REL·FI framework.' || char(10) || char(10) ||
    'Great for beginners.'
WHERE description LIKE '%AROPE%';

UPDATE categories SET name = 'REL·FI Game Season 1' WHERE name = 'Rel -Fi Game Season 1';

UPDATE statement_cards
SET friction_explanation = replace(friction_explanation, 'decision-making', 'decision making');
UPDATE statement_cards
SET friction_explanation = replace(friction_explanation, 'higher-ranking', 'higher ranking');
