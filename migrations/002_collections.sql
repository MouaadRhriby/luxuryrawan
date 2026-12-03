-- Collections (types de produits) — à exécuter une fois sur la base en ligne :
--   npm run db:migrate
CREATE TABLE IF NOT EXISTS collections (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE CHECK (length(name) BETWEEN 1 AND 60),
  image       TEXT,                 -- photo de couverture (vide = 1re photo d'un produit)
  sort        INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

INSERT OR IGNORE INTO collections (id, name, sort) VALUES
 ('sacs-a-main','Sacs à main',1),
 ('pochettes-vanity','Pochettes vanity',2),
 ('effet-autruche','Effet autruche',3),
 ('sacs-a-anse-rigide','Sacs à anse rigide',4),
 ('cabas','Cabas',5);

-- Toute autre catégorie déjà utilisée par un produit devient une collection
INSERT OR IGNORE INTO collections (id, name, sort)
SELECT lower(hex(randomblob(6))), category, 100 FROM products
WHERE category NOT IN (SELECT name FROM collections) GROUP BY category;
