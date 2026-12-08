-- Tailles par produit : JSON ["36","37","38"] ou ["S","M","L"]
ALTER TABLE products ADD COLUMN sizes TEXT NOT NULL DEFAULT '[]';
