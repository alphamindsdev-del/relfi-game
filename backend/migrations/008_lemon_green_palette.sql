-- Recolor theme-accent categories from the old mint to the darker lemon green.
UPDATE categories SET color_hex = '#A2C22E' WHERE color_hex IN ('#4ECDC4', '#4ecdc4');
