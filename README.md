# Rawan Luxury — site e-commerce sur Cloudflare

Site + page gestion + API, kolchi f Cloudflare (gratuit):
- **Workers** : l-site (HTML) w l-API (`src/worker.js`)
- **D1** : database dyal les produits w compte dyal l-propriétaire
- **R2** : tsawer dyal les produits

Les commandes kaymchiw l WhatsApp (0779441476), ma kaytkhznouch f database.

## Contenu

| Fichier | Dor dyalo |
|---|---|
| `public/index.html` | Site: collection, page produit, panier → WhatsApp, mes commandes / annulation |
| `public/gestion.html` | Espace propriétaire: zid / bddel / mssa7 produits, 7ta 8 tsawer l kol produit |
| `public/config.js` | Numéro WhatsApp w prix dyal livraison |
| `src/worker.js` | API: produits, login, upload tsawer |
| `schema.sql` | Tables D1 + les 10 produits l-lowlin |
| `wrangler.jsonc` | Configuration Cloudflare |

## Mise en ligne (~20 dqi9a, mra wa7da)

Khassk **Node.js 20+** f PC dyalk.

```bash
# 0. Installation
npm install

# 1. Connexion l compte Cloudflare (kat7ell navigateur)
npx wrangler login

# 2. Database D1 — nsakh "database_id" li ghaytla3 w 7tto f wrangler.jsonc
npx wrangler d1 create rawan-luxury-db

# 3. Tables + produits l-lowlin
npm run db:init

# 4. Bucket R2 l tsawer
#    (l-merra l-lowla Cloudflare kaytlb tactivi R2 f dashboard: R2 → Get started, free)
npx wrangler r2 bucket create rawan-luxury-media

# 5. Code d'installation (sirr) — ktb code twil (20+ 7orf), ma t3tih l 7ta wa7ed ghir Rawan
npx wrangler secret put SETUP_CODE

# 6. Mise en ligne
npm run deploy
```

Mn b3d step 6, l-site kayban 3la `https://rawan-luxury.<compte-dyalk>.workers.dev`.

### Première connexion (Rawan)
1. Y7ell `https://.../gestion` → katban page **"Première connexion"**.
2. Yktb **code d'installation** (dyal step 5), l-email dyalo, w mot de passe jdid (10+ 7orf, 7orouf w ar9am).
3. Mn b3d had l-merra, page kat-wlli login 3adi. Ma y9der 7ta wa7ed akhor ysawb compte.

### Rbt domaine (ex: rawanluxury.com)
1. Chri domaine f Cloudflare: **Domain Registration → Register Domains**.
2. **Workers & Pages → rawan-luxury → Settings → Domains & Routes → Add → Custom domain** → `rawanluxury.com` (w `www.rawanluxury.com`).
3. SSL kayt-activa automatiquement.

## Tbdil chi 7aja mn b3d
- Numéro WhatsApp / livraison: `public/config.js`, mn b3d `npm run deploy`.
- Design / textes: `public/index.html`, mn b3d `npm run deploy`.
- **Les produits: ma t7tajch deploy**, Rawan kaydirhom mn `/gestion`.

## Développement local
```bash
echo 'SETUP_CODE="code-local-123456"' > .dev.vars
npm run db:init:local
npm run dev        # http://localhost:8787
```

## Sécurité
- Mot de passe haché (PBKDF2-SHA256, 100 000 itérations), jamais stocké en clair.
- Session: cookie HttpOnly, Secure, SameSite=Strict, 30 jours.
- Blocage après 8 tentatives ratées f 15 dqi9a.
- Ga3 les routes admin kay-vérifiw session; requêtes mn site akhor kayt-refusaw.
- Upload: JPG/PNG/WEBP ghir, 5 Mo max, 8 tsawer max l produit.

## Mot de passe nsah?
F terminal:
```bash
npx wrangler d1 execute rawan-luxury-db --remote --command "DELETE FROM admins; DELETE FROM sessions;"
```
Mn b3d Rawan y3awd "Première connexion" b nefs `SETUP_CODE` (les produits ma kaytmss7ouch).

## Limites gratuites (Cloudflare Free)
- 100 000 requêtes API / nhar, D1: 5 GB w 5 M lectures / nhar, R2: 10 GB tsawer.
- Kafi l ~20 000 visite f nhar. Ila wsel l-business l had l-ra9m: plan Workers Paid (5$/chhar).
