-- Commandes reçues depuis le site (copie de ce qui part sur WhatsApp)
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
