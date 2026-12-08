-- Rawan Luxury — base de données Cloudflare D1
-- npm run db:init   (en ligne)   |   npm run db:init:local   (en local)

CREATE TABLE IF NOT EXISTS products (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 120),
  category    TEXT NOT NULL DEFAULT 'Sacs à main' CHECK (length(category) BETWEEN 1 AND 60),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 1000),
  price       INTEGER NOT NULL DEFAULT 0 CHECK (price >= 0),
  stock       INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  images      TEXT NOT NULL DEFAULT '[]',          -- JSON : liste d'URLs, la 1re = principale
  colors      TEXT NOT NULL DEFAULT '[]',          -- JSON : [{"n":"Noir","h":"#1c1c1c"}]
  sizes       TEXT NOT NULL DEFAULT '[]',          -- JSON : ["S","M","L"]
  online      INTEGER NOT NULL DEFAULT 1,
  sort        INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS products_online_sort ON products (online, sort, created_at);

-- Compte du propriétaire (un seul) : mot de passe haché PBKDF2
CREATE TABLE IF NOT EXISTS admins (
  email       TEXT PRIMARY KEY,
  pass_hash   TEXT NOT NULL,
  salt        TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,
  email       TEXT NOT NULL,
  expires_at  INTEGER NOT NULL
);

-- Anti force brute : tentatives de connexion échouées
CREATE TABLE IF NOT EXISTS login_attempts (
  ip          TEXT NOT NULL,
  at          INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS login_attempts_ip ON login_attempts (ip, at);

-- Collections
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


-- Catalogue de départ (photos dans public/img/products/).
-- Prix 0 = « Prix sur demande » : Rawan met les vrais prix depuis /gestion.
INSERT OR IGNORE INTO products (id, name, category, description, price, stock, images, sort) VALUES
 ('mini-sac-polochon-monogramme','Mini sac polochon monogramme','Sacs à main','Petit sac polochon en toile enduite imprimée monogramme, finitions en cuir naturel, double poignée, cadenas et porte-clé. Se porte à la main ou à l''épaule avec sa bandoulière amovible.',0,10,'["img/products/rl00.jpg", "img/products/rl01.jpg", "img/products/rl02.jpg", "img/products/rl03.jpg", "img/products/rl04.jpg"]',1),
 ('pochette-vanity-cuir-graine-cognac','Pochette vanity cuir grainé — Cognac','Pochettes vanity','Pochette vanity structurée en cuir grainé cognac, poignée ronde surpiquée et zip à tirette métallique. Assez grande pour le téléphone, le portefeuille et la trousse de maquillage.',0,10,'["img/products/rl07.jpg", "img/products/rl09.jpg", "img/products/rl32.jpg", "img/products/rl40.jpg"]',2),
 ('pochette-vanity-cuir-graine-bordeaux','Pochette vanity cuir grainé — Bordeaux','Pochettes vanity','Vanity en cuir grainé bordeaux profond, poignée sur le dessus et fermeture éclair dorée. Une teinte élégante qui se porte toute l''année.',0,10,'["img/products/rl12.jpg", "img/products/rl13.jpg", "img/products/rl18.jpg", "img/products/rl20.jpg"]',3),
 ('pochette-vanity-cuir-graine-noir','Pochette vanity cuir grainé — Noir','Pochettes vanity','L''indispensable : vanity en cuir grainé noir, lignes nettes, poignée fine et zip doré. S''accorde avec toutes les tenues, du jour au soir.',0,10,'["img/products/rl14.jpg", "img/products/rl15.jpg", "img/products/rl19.jpg", "img/products/rl24.jpg", "img/products/rl33.jpg"]',4),
 ('pochette-vanity-cuir-graine-bleu-nuit','Pochette vanity cuir grainé — Bleu nuit','Pochettes vanity','Vanity en cuir grainé bleu nuit, poignée assortie et fermeture éclair dorée. Une alternative raffinée au noir.',0,10,'["img/products/rl08.jpg", "img/products/rl22.jpg", "img/products/rl25.jpg"]',5),
 ('pochette-vanity-cuir-graine-chocolat','Pochette vanity cuir grainé — Chocolat','Pochettes vanity','Vanity en cuir grainé chocolat, finitions soignées et zip à tirette. Une couleur chaude et intemporelle.',0,10,'["img/products/rl10.jpg", "img/products/rl11.jpg", "img/products/rl29.jpg", "img/products/rl39.jpg"]',6),
 ('pochette-vanity-cuir-graine-beige-sable','Pochette vanity cuir grainé — Beige sable','Pochettes vanity','Vanity en cuir grainé beige sable, poignée ton sur ton et zip métallique. La teinte neutre qui illumine les tenues d''été comme d''hiver.',0,10,'["img/products/rl05.jpg", "img/products/rl21.jpg", "img/products/rl23.jpg", "img/products/rl27.jpg", "img/products/rl28.jpg", "img/products/rl30.jpg"]',7),
 ('pochette-vanity-cuir-graine-creme','Pochette vanity cuir grainé — Crème','Pochettes vanity','Vanity en cuir grainé crème très doux, poignée assortie et fermeture éclair. Lumineuse et chic, idéale pour les occasions.',0,10,'["img/products/rl06.jpg", "img/products/rl16.jpg", "img/products/rl17.jpg", "img/products/rl26.jpg"]',8),
 ('pochette-vanity-cuir-graine-gris-taupe','Pochette vanity cuir grainé — Gris taupe','Pochettes vanity','Vanity en cuir grainé gris taupe avec zip argenté. Une nuance discrète et moderne.',0,10,'["img/products/rl31.jpg", "img/products/rl47.jpg"]',9),
 ('pochette-vanity-effet-autruche-noir','Pochette vanity effet autruche — Noir','Effet autruche','Vanity en cuir effet autruche noir, poignée sur le dessus et zip doré. Le relief de la peau donne une allure précieuse.',0,10,'["img/products/rl34.jpg", "img/products/rl35.jpg"]',10),
 ('pochette-vanity-effet-autruche-camel','Pochette vanity effet autruche — Camel','Effet autruche','Vanity en cuir effet autruche camel, zip à tirette et poignée assortie. Une texture luxueuse dans une teinte facile à porter.',0,10,'["img/products/rl36.jpg", "img/products/rl37.jpg", "img/products/rl45.jpg", "img/products/rl46.jpg"]',11),
 ('pochette-vanity-effet-autruche-bordeaux','Pochette vanity effet autruche — Bordeaux','Effet autruche','Vanity en cuir effet autruche bordeaux, finitions dorées. Une pièce forte qui twiste une tenue simple.',0,10,'["img/products/rl38.jpg", "img/products/rl51.jpg", "img/products/rl52.jpg"]',12),
 ('pochette-vanity-effet-autruche-bleu-jean','Pochette vanity effet autruche — Bleu jean','Effet autruche','Vanity en cuir effet autruche bleu jean, zip doré et poignée assortie. Une couleur rare et lumineuse.',0,10,'["img/products/rl41.jpg", "img/products/rl42.jpg", "img/products/rl49.jpg", "img/products/rl50.jpg"]',13),
 ('pochette-vanity-effet-autruche-creme','Pochette vanity effet autruche — Crème','Effet autruche','Vanity en cuir effet autruche crème, zip argenté. Douce, claire et très élégante.',0,10,'["img/products/rl43.jpg", "img/products/rl44.jpg"]',14),
 ('pochette-vanity-effet-autruche-rose-poudre','Pochette vanity effet autruche — Rose poudré','Effet autruche','Vanity en cuir effet autruche rose poudré, zip doré. Une touche féminine et raffinée.',0,10,'["img/products/rl53.jpg", "img/products/rl54.jpg"]',15),
 ('pochette-vanity-effet-autruche-chocolat','Pochette vanity effet autruche — Chocolat','Effet autruche','Vanity en cuir effet autruche chocolat, poignée assortie. Chaleureuse et sophistiquée.',0,10,'["img/products/rl48.jpg", "img/products/rl55.jpg"]',16),
 ('sac-seau-a-cadenas-camel','Sac seau à cadenas — Camel','Sacs à main','Sac seau en cuir grainé camel, fermeture à lanière et petit cadenas, clochette porte-clé. Spacieux et pratique au quotidien.',0,10,'["img/products/rl56.jpg", "img/products/rl73.jpg"]',17),
 ('sac-seau-a-cadenas-taupe','Sac seau à cadenas — Taupe','Sacs à main','Sac seau en cuir grainé taupe, fermeture à lanière et cadenas argenté. Une teinte neutre qui va avec tout.',0,10,'["img/products/rl57.jpg", "img/products/rl73.jpg"]',18),
 ('sac-seau-a-cadenas-noir','Sac seau à cadenas — Noir','Sacs à main','Sac seau en cuir grainé noir, fermeture à lanière et cadenas argenté. Classique, robuste et chic.',0,10,'["img/products/rl58.jpg", "img/products/rl73.jpg"]',19),
 ('sac-a-anse-rigide-bordeaux','Sac à anse rigide — Bordeaux','Sacs à anse rigide','Sac trapèze à anse rigide en cuir lisse bordeaux, fermoir doré à rabat et sangles latérales. L''élégance structurée pour les grandes occasions.',0,10,'["img/products/rl61.jpg", "img/products/rl60.jpg", "img/products/rl71.jpg"]',20),
 ('sac-a-anse-rigide-camel','Sac à anse rigide — Camel','Sacs à anse rigide','Sac trapèze à anse rigide en cuir lisse camel, fermoir doré. Une couleur lumineuse qui sublime les tenues.',0,10,'["img/products/rl62.jpg", "img/products/rl71.jpg"]',21),
 ('sac-a-anse-rigide-chocolat','Sac à anse rigide — Chocolat','Sacs à anse rigide','Sac trapèze à anse rigide en cuir lisse chocolat, fermoir doré à rabat. Intemporel et raffiné.',0,10,'["img/products/rl64.jpg", "img/products/rl63.jpg", "img/products/rl71.jpg"]',22),
 ('sac-a-anse-rigide-bleu-nuit','Sac à anse rigide — Bleu nuit','Sacs à anse rigide','Sac trapèze à anse rigide en cuir lisse bleu nuit, fermoir doré. Chic et discret, du bureau au dîner.',0,10,'["img/products/rl66.jpg", "img/products/rl65.jpg", "img/products/rl71.jpg"]',23),
 ('sac-seau-monogramme-a-cordon','Sac seau monogramme à cordon','Sacs à main','Sac seau en toile enduite imprimée monogramme, fermeture à cordon coulissant, anse rouge et finitions en cuir naturel.',0,10,'["img/products/rl68.jpg"]',24),
 ('sac-hobo-monogramme','Sac hobo monogramme','Sacs à main','Grand sac porté épaule en toile enduite monogramme, bandoulière en cuir naturel réglable, porte-nom et pochette intérieure assortie.',0,10,'["img/products/rl59.jpg", "img/products/rl67.jpg"]',25),
 ('mini-sac-polochon-en-daim-chocolat','Mini sac polochon en daim — Chocolat','Sacs à main','Petit sac polochon en daim chocolat, poignées en cuir noir et bandoulière. Une texture douce et tendance.',0,10,'["img/products/rl69.jpg"]',26),
 ('cabas-zippe-pochette-noir','Cabas zippé + pochette — Noir','Cabas','Grand cabas noir zippé, anses longues pour l''épaule, livré avec sa pochette assortie (plusieurs couleurs de pochette disponibles). Idéal pour le travail et les cours.',0,10,'["img/products/rl70.jpg", "img/products/rl74.jpg", "img/products/rl76.jpg"]',27),
 ('cabas-zippe-pochette-rose','Cabas zippé + pochette — Rose','Cabas','Grand cabas rose zippé, anses longues pour l''épaule, livré avec sa pochette bordeaux. Léger, pratique et coloré.',0,10,'["img/products/rl72.jpg"]',28),
 ('sac-seau-bandouliere-imprime','Sac seau bandoulière imprimé','Sacs à main','Sac seau porté épaule en toile imprimée avec finitions cuir, bandoulière réglable. Existe aussi en noir uni.',0,10,'["img/products/rl75.jpg"]',29);
CREATE TABLE IF NOT EXISTS orders (
  id            TEXT PRIMARY KEY,                 -- ex : RL-AB12CD (même numéro que sur WhatsApp)
  created_at    INTEGER NOT NULL,
  updated_at    INTEGER NOT NULL,
  status        TEXT NOT NULL DEFAULT 'nouvelle', -- nouvelle | confirmee | livree | annulee
  name          TEXT NOT NULL,
  phone         TEXT NOT NULL,
  city          TEXT NOT NULL DEFAULT '',
  addr          TEXT NOT NULL DEFAULT '',
  note          TEXT NOT NULL DEFAULT '',
  mode          TEXT NOT NULL DEFAULT 'liv',      -- liv (livraison) | ret (retrait en boutique)
  items         TEXT NOT NULL DEFAULT '[]',       -- JSON : [{id,name,price,q,img}]
  sub           INTEGER NOT NULL DEFAULT 0,
  del           INTEGER NOT NULL DEFAULT 0,
  total         INTEGER NOT NULL DEFAULT 0,
  admin_note    TEXT NOT NULL DEFAULT '',
  cancelled_by  TEXT NOT NULL DEFAULT '',         -- '' | client | boutique
  stock_applied INTEGER NOT NULL DEFAULT 0,       -- 1 = stock déjà retiré
  token_hash    TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS orders_created ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS orders_status ON orders (status);
CREATE TABLE IF NOT EXISTS order_hits (ip TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS order_hits_ip ON order_hits (ip, at);
