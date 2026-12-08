-- Couleurs par produit : JSON [{"n":"Noir","h":"#1c1c1c"}, ...]
ALTER TABLE products ADD COLUMN colors TEXT NOT NULL DEFAULT '[]';
