// Rawan Luxury — API Cloudflare Worker
// Public  : GET /api/products, GET /media/<clé>
// Auth    : GET /api/setup, POST /api/setup, POST /api/login, POST /api/logout, GET /api/me
// Commandes: POST /api/orders, POST /api/orders/<id>/cancel · admin : GET /api/admin/orders, PATCH/DELETE /api/admin/orders/<id>
// Admin   : GET/POST /api/admin/products, PATCH/DELETE /api/admin/products/<id>, POST /api/admin/upload

const SESSION_DAYS = 30;
const MAX_PHOTOS = 8;
const MAX_COLORS = 20;
const MAX_SIZES = 20;
const MAX_UPLOAD = 5 * 1024 * 1024;
const LOGIN_WINDOW = 15 * 60 * 1000;
const LOGIN_MAX_FAILS = 8;
const PBKDF2_ITER = 100000;
const DELIVERY = 35;
const ORDER_WINDOW = 10 * 60 * 1000;
const ORDER_MAX = 6;            // commandes max par IP / 10 min
const ORDER_STATUSES = ["nouvelle", "confirmee", "livree", "annulee"];
const IMG_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;
    try {
      if (p.startsWith("/media/")) return media(req, env, p.slice(7));
      if (!p.startsWith("/api/")) return env.ASSETS.fetch(req);
      if (req.method !== "GET" && !sameOrigin(req, url)) return json({ error: "origine refusée" }, 403);

      if (p === "/api/products" && req.method === "GET") return publicProducts(env, url);
      if (p === "/api/collections" && req.method === "GET") return listCollections(env, false);
      if (p === "/api/setup" && req.method === "GET") return json({ needed: !(await hasAdmin(env)) });
      if (p === "/api/setup" && req.method === "POST") return setup(req, env);
      if (p === "/api/login" && req.method === "POST") return login(req, env);
      if (p === "/api/logout" && req.method === "POST") return logout(req, env);
      if (p === "/api/orders" && req.method === "POST") return createOrder(req, env);
      const oc = p.match(/^\/api\/orders\/(RL-[A-Z0-9]{4,16})\/cancel$/);
      if (oc && req.method === "POST") return clientCancel(req, env, oc[1]);
      if (p === "/api/me" && req.method === "GET") {
        const s = await session(req, env);
        return s ? json({ email: s.email }) : json({ error: "non connecté" }, 401);
      }

      if (p.startsWith("/api/admin/")) {
        const s = await session(req, env);
        if (!s) return json({ error: "non connecté" }, 401);
        const rest = p.slice("/api/admin/".length);
        if (rest === "products" && req.method === "GET") return adminList(env, url);
        if (rest === "products" && req.method === "POST") return createProduct(req, env, url);
        if (rest === "upload" && req.method === "POST") return upload(req, env, url);
        if (rest === "collections" && req.method === "GET") return listCollections(env, true);
        if (rest === "collections" && req.method === "POST") return createCollection(req, env, url);
        const c = rest.match(/^collections\/([\w-]{1,64})$/);
        if (c && req.method === "PATCH") return updateCollection(req, env, url, c[1]);
        if (c && req.method === "DELETE") return deleteCollection(env, url, c[1]);
        if (rest === "orders" && req.method === "GET") return adminOrders(env);
        const o = rest.match(/^orders\/(RL-[A-Z0-9]{4,16})$/);
        if (o && req.method === "PATCH") return updateOrder(req, env, o[1]);
        if (o && req.method === "DELETE") return deleteOrder(env, o[1]);
        const m = rest.match(/^products\/([\w-]{1,64})$/);
        if (m && req.method === "PATCH") return updateProduct(req, env, url, m[1]);
        if (m && req.method === "DELETE") return deleteProduct(env, url, m[1]);
      }
      return json({ error: "introuvable" }, 404);
    } catch (e) {
      console.error(e);
      return json({ error: "erreur serveur" }, 500);
    }
  },
};

/* ---------------- helpers ---------------- */
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}
function sameOrigin(req, url) {
  const o = req.headers.get("origin");
  return !o || o === url.origin;
}
async function body(req) {
  try { return await req.json(); } catch { return null; }
}
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const randomB64 = (n) => b64(crypto.getRandomValues(new Uint8Array(n))).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" }[c]));
async function sha256(s) {
  return b64(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
}
async function pbkdf2(password, saltB64) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITER }, key, 256);
  return b64(bits);
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
const cleanEmail = (e) => String(e || "").trim().toLowerCase();
const validEmail = (e) => /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/.test(e);
function cookie(req, name) {
  const c = req.headers.get("cookie") || "";
  const m = c.match(new RegExp("(?:^|;\\s*)" + name + "=([^;]+)"));
  return m ? m[1] : null;
}
function sessionCookie(url, token, maxAge) {
  const secure = url.protocol === "https:" ? " Secure;" : "";
  return `rl_session=${token}; Path=/; HttpOnly;${secure} SameSite=Strict; Max-Age=${maxAge}`;
}
function mediaBase(env, url) {
  const b = String(env.MEDIA_BASE || "").trim();
  return b ? b.replace(/\/?$/, "/") : "/media/";
}

/* ---------------- products ---------------- */
function rowOut(r) {
  let images = [];
  try { images = JSON.parse(r.images || "[]"); } catch {}
  let colors = [];
  try { colors = JSON.parse(r.colors || "[]"); } catch {}
  if (!Array.isArray(colors)) colors = [];
  let sizes = [];
  try { sizes = JSON.parse(r.sizes || "[]"); } catch {}
  if (!Array.isArray(sizes)) sizes = [];
  return {
    id: r.id, name: r.name, category: r.category, description: r.description,
    price: r.price, stock: r.stock, images, image_url: images[0] || null, colors, sizes,
    online: !!r.online, sort: r.sort, created_at: r.created_at, updated_at: r.updated_at,
  };
}
async function publicProducts(env) {
  const { results } = await env.DB.prepare(
    "SELECT * FROM products WHERE online = 1 ORDER BY sort ASC, created_at DESC"
  ).all();
  return json(results.map(rowOut), 200, { "cache-control": "public, max-age=30" });
}
async function adminList(env) {
  const { results } = await env.DB.prepare("SELECT * FROM products ORDER BY sort ASC, created_at DESC").all();
  return json(results.map(rowOut));
}
function validImageUrl(u, env, url) {
  if (typeof u !== "string" || u.length > 500) return false;
  if (/^img\/(products\/)?[\w.-]+$/.test(u)) return true;
  return u.startsWith(mediaBase(env, url)) && /^[\w.-]+$/.test(u.slice(mediaBase(env, url).length));
}
function readProduct(b, env, url, partial) {
  const out = {};
  const err = (m) => { throw Object.assign(new Error(m), { user: true }); };
  if (!b || typeof b !== "object") err("données invalides");
  if (!partial || "name" in b) {
    const v = String(b.name ?? "").trim();
    if (!v || v.length > 120) err("Nom obligatoire (120 caractères max).");
    out.name = v;
  }
  if (!partial || "category" in b) {
    const v = String(b.category ?? "Sacs à main").trim() || "Sacs à main";
    if (v.length > 60) err("Catégorie trop longue.");
    out.category = v;
  }
  if (!partial || "description" in b) {
    const v = String(b.description ?? "").trim();
    if (v.length > 1000) err("Description trop longue (1000 caractères max).");
    out.description = v;
  }
  for (const k of ["price", "stock", "sort"]) {
    if (!partial || k in b) {
      const n = Math.floor(Number(b[k] ?? 0));
      if (!Number.isFinite(n) || (k !== "sort" && n < 0) || Math.abs(n) > 1e9) err(`Valeur invalide : ${k}.`);
      out[k] = n;
    }
  }
  if (!partial || "online" in b) out.online = b.online === false ? 0 : 1;
  if (!partial || "images" in b) {
    const imgs = Array.isArray(b.images) ? b.images : [];
    if (!imgs.length) err("Ajoutez au moins une photo.");
    if (imgs.length > MAX_PHOTOS) err(`Maximum ${MAX_PHOTOS} photos.`);
    if (!imgs.every((u) => validImageUrl(u, env, url))) err("Photo invalide.");
    out.images = JSON.stringify(imgs);
  }
  if (!partial || "colors" in b) {
    const cs = Array.isArray(b.colors) ? b.colors : [];
    if (cs.length > MAX_COLORS) err(`Maximum ${MAX_COLORS} couleurs.`);
    const clean = cs.map((c) => ({
      n: String(c?.n ?? "").trim().slice(0, 30),
      h: String(c?.h ?? "").trim().toLowerCase(),
    }));
    if (!clean.every((c) => c.n && /^#[0-9a-f]{6}$/.test(c.h))) err("Couleur invalide (nom + code couleur).");
    out.colors = JSON.stringify(clean);
  }
  if (!partial || "sizes" in b) {
    const ss = Array.isArray(b.sizes) ? b.sizes : [];
    if (ss.length > MAX_SIZES) err(`Maximum ${MAX_SIZES} tailles.`);
    const clean = [...new Set(ss.map((x) => String(x ?? "").trim().slice(0, 20)).filter(Boolean))];
    out.sizes = JSON.stringify(clean);
  }
  return out;
}
async function createProduct(req, env, url) {
  let d;
  try { d = readProduct(await body(req), env, url, false); }
  catch (e) { if (e.user) return json({ error: e.message }, 400); throw e; }
  await ensureCollection(env, d.category);
  const id = randomB64(9);
  await env.DB.prepare(
    "INSERT INTO products (id,name,category,description,price,stock,images,colors,sizes,online,sort) VALUES (?,?,?,?,?,?,?,?,?,?,?)"
  ).bind(id, d.name, d.category, d.description, d.price, d.stock, d.images, d.colors, d.sizes, d.online, d.sort).run();
  const r = await env.DB.prepare("SELECT * FROM products WHERE id = ?").bind(id).first();
  return json(rowOut(r), 201);
}
async function updateProduct(req, env, url, id) {
  const before = await env.DB.prepare("SELECT * FROM products WHERE id = ?").bind(id).first();
  if (!before) return json({ error: "produit introuvable" }, 404);
  let d;
  try { d = readProduct(await body(req), env, url, true); }
  catch (e) { if (e.user) return json({ error: e.message }, 400); throw e; }
  if (d.category) await ensureCollection(env, d.category);
  const keys = Object.keys(d);
  if (keys.length) {
    await env.DB.prepare(
      `UPDATE products SET ${keys.map((k) => k + " = ?").join(", ")}, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`
    ).bind(...keys.map((k) => d[k]), id).run();
  }
  if (d.images) {
    const now = JSON.parse(d.images);
    await removeMedia(env, url, JSON.parse(before.images || "[]").filter((u) => !now.includes(u)));
  }
  const r = await env.DB.prepare("SELECT * FROM products WHERE id = ?").bind(id).first();
  return json(rowOut(r));
}
async function deleteProduct(env, url, id) {
  const r = await env.DB.prepare("SELECT images FROM products WHERE id = ?").bind(id).first();
  if (!r) return json({ ok: true });
  await env.DB.prepare("DELETE FROM products WHERE id = ?").bind(id).run();
  await removeMedia(env, url, JSON.parse(r.images || "[]"));
  return json({ ok: true });
}

/* ---------------- media (R2) ---------------- */
async function upload(req, env, url) {
  const type = (req.headers.get("content-type") || "").split(";")[0].trim();
  const ext = IMG_TYPES[type];
  if (!ext) return json({ error: "Format accepté : JPG, PNG ou WEBP." }, 415);
  const len = Number(req.headers.get("content-length") || 0);
  if (len > MAX_UPLOAD) return json({ error: "Photo trop lourde (5 Mo max)." }, 413);
  const buf = await req.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > MAX_UPLOAD) return json({ error: "Photo vide ou trop lourde." }, 413);
  const key = `${Date.now().toString(36)}-${randomB64(9)}.${ext}`;
  await env.MEDIA.put(key, buf, { httpMetadata: { contentType: type, cacheControl: "public, max-age=31536000, immutable" } });
  return json({ url: mediaBase(env, url) + key }, 201);
}
async function removeMedia(env, url, urls) {
  const base = mediaBase(env, url);
  const keys = urls.filter((u) => typeof u === "string" && u.startsWith(base)).map((u) => u.slice(base.length)).filter((k) => /^[\w.-]+$/.test(k));
  if (!keys.length) return;
  await env.MEDIA.delete(keys);
  const host = url.hostname.replace(/^www\./, "");
  const origins = [url.origin, `${url.protocol}//${host}`, `${url.protocol}//www.${host}`];
  await Promise.all(keys.flatMap((k) => origins.map((o) => caches.default.delete(new Request(o + "/media/" + k)).catch(() => false))));
}
async function media(req, env, key) {
  if (!/^[\w.-]{1,120}$/.test(key) || req.method !== "GET") return new Response("introuvable", { status: 404 });
  const cache = caches.default;
  const hit = await cache.match(req);
  if (hit) return hit;
  const obj = await env.MEDIA.get(key);
  if (!obj) return new Response("introuvable", { status: 404 });
  const h = new Headers();
  obj.writeHttpMetadata(h);
  h.set("cache-control", "public, max-age=31536000, immutable");
  h.set("etag", obj.httpEtag);
  h.set("x-content-type-options", "nosniff");
  const res = new Response(obj.body, { headers: h });
  try { await cache.put(req, res.clone()); } catch {}
  return res;
}

/* ---------------- auth ---------------- */
async function hasAdmin(env) {
  return !!(await env.DB.prepare("SELECT 1 FROM admins LIMIT 1").first());
}
function checkPassword(pw) {
  if (typeof pw !== "string" || pw.length < 10 || pw.length > 200) return "Le mot de passe doit faire au moins 10 caractères.";
  if (!/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) return "Le mot de passe doit contenir des lettres et des chiffres.";
  return null;
}
async function setup(req, env) {
  if (await hasAdmin(env)) return json({ error: "Le compte existe déjà." }, 409);
  const ip = req.headers.get("cf-connecting-ip") || "local";
  if (await tooManyFails(env, ip)) return json({ error: "Trop de tentatives. Réessayez dans 15 minutes." }, 429);
  const b = await body(req);
  const code = String(b?.code || "");
  if (!env.SETUP_CODE || env.SETUP_CODE.length < 12) return json({ error: "SETUP_CODE n'est pas configuré sur le serveur." }, 503);
  if (!safeEqual(await sha256(code), await sha256(env.SETUP_CODE))) {
    await recordFail(env, ip);
    return json({ error: "Code d'installation incorrect." }, 403);
  }
  const email = cleanEmail(b?.email);
  if (!validEmail(email)) return json({ error: "Email invalide." }, 400);
  const bad = checkPassword(b?.password);
  if (bad) return json({ error: bad }, 400);
  const saltStd = b64(crypto.getRandomValues(new Uint8Array(16)));
  await env.DB.prepare("INSERT INTO admins (email, pass_hash, salt) VALUES (?,?,?)").bind(email, await pbkdf2(b.password, saltStd), saltStd).run();
  return startSession(env, new URL(req.url), email);
}
async function tooManyFails(env, ip) {
  const since = Date.now() - LOGIN_WINDOW;
  await env.DB.prepare("DELETE FROM login_attempts WHERE at < ?").bind(since).run();
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND at >= ?").bind(ip, since).first();
  return (r?.n || 0) >= LOGIN_MAX_FAILS;
}
async function recordFail(env, ip) {
  await env.DB.prepare("INSERT INTO login_attempts (ip, at) VALUES (?, ?)").bind(ip, Date.now()).run();
}
async function login(req, env) {
  const ip = req.headers.get("cf-connecting-ip") || "local";
  if (await tooManyFails(env, ip)) return json({ error: "Trop de tentatives. Réessayez dans 15 minutes." }, 429);
  const b = await body(req);
  const email = cleanEmail(b?.email);
  const pw = String(b?.password || "");
  const a = await env.DB.prepare("SELECT * FROM admins WHERE email = ?").bind(email).first();
  const ok = a && safeEqual(await pbkdf2(pw, a.salt), a.pass_hash);
  if (!ok) {
    await recordFail(env, ip);
    return json({ error: "Email ou mot de passe incorrect." }, 401);
  }
  return startSession(env, new URL(req.url), email);
}
async function startSession(env, url, email) {
  const token = randomB64(32);
  const exp = Date.now() + SESSION_DAYS * 864e5;
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(Date.now()).run();
  await env.DB.prepare("INSERT INTO sessions (token_hash, email, expires_at) VALUES (?,?,?)").bind(await sha256(token), email, exp).run();
  return json({ email }, 200, { "set-cookie": sessionCookie(url, token, SESSION_DAYS * 86400) });
}
async function session(req, env) {
  const t = cookie(req, "rl_session");
  if (!t || !/^[\w-]{20,80}$/.test(t)) return null;
  const s = await env.DB.prepare("SELECT email, expires_at FROM sessions WHERE token_hash = ?").bind(await sha256(t)).first();
  if (!s || s.expires_at < Date.now()) return null;
  return s;
}
async function logout(req, env) {
  const t = cookie(req, "rl_session");
  if (t) await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(t)).run();
  return json({ ok: true }, 200, { "set-cookie": sessionCookie(new URL(req.url), "x", 0) });
}

/* ---------------- collections ---------------- */
function slugify(name) {
  return String(name).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 48) || "collection";
}
async function ensureCollection(env, name) {
  const ex = await env.DB.prepare("SELECT id FROM collections WHERE name = ?").bind(name).first();
  if (ex) return ex.id;
  let id = slugify(name);
  if (await env.DB.prepare("SELECT 1 FROM collections WHERE id = ?").bind(id).first()) id = id.slice(0, 40) + "-" + randomB64(4).toLowerCase().replace(/[^a-z0-9]/g, "x");
  const r = await env.DB.prepare("SELECT COALESCE(MAX(sort),0)+1 AS n FROM collections").first();
  await env.DB.prepare("INSERT OR IGNORE INTO collections (id, name, sort) VALUES (?,?,?)").bind(id, name, r.n).run();
  return id;
}
async function listCollections(env, admin) {
  const { results: cols } = await env.DB.prepare("SELECT * FROM collections ORDER BY sort ASC, name ASC").all();
  const { results: prods } = await env.DB.prepare(
    `SELECT category, images, online FROM products ${admin ? "" : "WHERE online = 1"} ORDER BY sort ASC, created_at DESC`
  ).all();
  const info = {};
  for (const p of prods) {
    const i = (info[p.category] ||= { count: 0, cover: null });
    i.count++;
    if (!i.cover) { try { i.cover = JSON.parse(p.images || "[]")[0] || null; } catch {} }
  }
  const out = cols.map((c) => ({
    id: c.id, name: c.name, sort: c.sort, image: c.image || null,
    cover: c.image || info[c.name]?.cover || null, count: info[c.name]?.count || 0,
  }));
  return admin ? json(out) : json(out.filter((c) => c.count > 0), 200, { "cache-control": "public, max-age=30" });
}
function readCollection(b, env, url, partial) {
  const out = {};
  if (!b || typeof b !== "object") throw Object.assign(new Error("données invalides"), { user: true });
  if (!partial || "name" in b) {
    const v = String(b.name ?? "").trim();
    if (!v || v.length > 60) throw Object.assign(new Error("Nom de collection obligatoire (60 caractères max)."), { user: true });
    out.name = v;
  }
  if ("image" in b) {
    if (b.image === null || b.image === "") out.image = null;
    else if (validImageUrl(b.image, env, url)) out.image = b.image;
    else throw Object.assign(new Error("Photo invalide."), { user: true });
  }
  if ("sort" in b) {
    const n = Math.floor(Number(b.sort));
    if (!Number.isFinite(n) || Math.abs(n) > 1e6) throw Object.assign(new Error("Ordre invalide."), { user: true });
    out.sort = n;
  }
  return out;
}
async function createCollection(req, env, url) {
  let d;
  try { d = readCollection(await body(req), env, url, false); }
  catch (e) { if (e.user) return json({ error: e.message }, 400); throw e; }
  if (await env.DB.prepare("SELECT 1 FROM collections WHERE name = ?").bind(d.name).first()) return json({ error: "Cette collection existe déjà." }, 409);
  const id = await ensureCollection(env, d.name);
  if (d.image) await env.DB.prepare("UPDATE collections SET image = ? WHERE id = ?").bind(d.image, id).run();
  return json({ id }, 201);
}
async function coverInUse(env, u) {
  const r = await env.DB.prepare("SELECT 1 FROM products WHERE images LIKE ? LIMIT 1").bind('%"' + u + '"%').first();
  return !!r;
}
async function updateCollection(req, env, url, id) {
  const before = await env.DB.prepare("SELECT * FROM collections WHERE id = ?").bind(id).first();
  if (!before) return json({ error: "collection introuvable" }, 404);
  let d;
  try { d = readCollection(await body(req), env, url, true); }
  catch (e) { if (e.user) return json({ error: e.message }, 400); throw e; }
  if (d.name && d.name !== before.name) {
    if (await env.DB.prepare("SELECT 1 FROM collections WHERE name = ? AND id <> ?").bind(d.name, id).first()) return json({ error: "Une autre collection porte déjà ce nom." }, 409);
    await env.DB.batch([
      env.DB.prepare("UPDATE collections SET name = ? WHERE id = ?").bind(d.name, id),
      env.DB.prepare("UPDATE products SET category = ? WHERE category = ?").bind(d.name, before.name),
    ]);
  }
  if ("image" in d) {
    await env.DB.prepare("UPDATE collections SET image = ? WHERE id = ?").bind(d.image, id).run();
    if (before.image && before.image !== d.image && !(await coverInUse(env, before.image))) await removeMedia(env, url, [before.image]);
  }
  if ("sort" in d) await env.DB.prepare("UPDATE collections SET sort = ? WHERE id = ?").bind(d.sort, id).run();
  return json({ ok: true });
}
async function deleteCollection(env, url, id) {
  const c = await env.DB.prepare("SELECT * FROM collections WHERE id = ?").bind(id).first();
  if (!c) return json({ ok: true });
  const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM products WHERE category = ?").bind(c.name).first();
  if (n.n > 0) return json({ error: `Cette collection contient ${n.n} produit(s). Déplacez-les ou supprimez-les d'abord.` }, 409);
  await env.DB.prepare("DELETE FROM collections WHERE id = ?").bind(id).run();
  if (c.image && !(await coverInUse(env, c.image))) await removeMedia(env, url, [c.image]);
  return json({ ok: true });
}

/* ---------------- commandes ---------------- */
const txt = (v, max) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
function orderOut(r) {
  let items = [];
  try { items = JSON.parse(r.items || "[]"); } catch {}
  return {
    id: r.id, created_at: r.created_at, updated_at: r.updated_at, status: r.status,
    name: r.name, phone: r.phone, city: r.city, addr: r.addr, note: r.note, mode: r.mode,
    items, sub: r.sub, del: r.del, total: r.total, admin_note: r.admin_note,
    cancelled_by: r.cancelled_by, stock_applied: !!r.stock_applied,
  };
}
async function createOrder(req, env) {
  const ip = await sha256("o:" + (req.headers.get("cf-connecting-ip") || "local"));
  const now = Date.now();
  await env.DB.prepare("DELETE FROM order_hits WHERE at < ?").bind(now - ORDER_WINDOW).run();
  const hit = await env.DB.prepare("SELECT COUNT(*) AS n FROM order_hits WHERE ip = ?").bind(ip).first();
  if ((hit?.n || 0) >= ORDER_MAX) return json({ error: "Trop de commandes. Réessayez plus tard." }, 429);

  const b = await body(req);
  if (!b) return json({ error: "données invalides" }, 400);
  const id = txt(b.id, 20);
  const token = txt(b.token, 80);
  const name = txt(b.name, 80), phone = txt(b.phone, 30), city = txt(b.city, 80);
  const addr = txt(b.addr, 300), note = txt(b.note, 500);
  const mode = b.mode === "ret" ? "ret" : "liv";
  if (!/^RL-[A-Z0-9]{4,16}$/.test(id)) return json({ error: "numéro invalide" }, 400);
  if (token.length < 16) return json({ error: "jeton invalide" }, 400);
  if (name.length < 2 || !/^[+\d\s().-]{8,30}$/.test(phone)) return json({ error: "nom ou téléphone invalide" }, 400);
  const raw = Array.isArray(b.items) ? b.items.slice(0, 30) : [];
  if (!raw.length) return json({ error: "panier vide" }, 400);

  const ids = [...new Set(raw.map((x) => txt(x?.id, 64)).filter(Boolean))];
  const ph = ids.map(() => "?").join(",");
  const rows = ids.length ? (await env.DB.prepare(`SELECT id, name, price, images, colors, sizes, online FROM products WHERE id IN (${ph})`).bind(...ids).all()).results : [];
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  const items = [];
  for (const x of raw) {
    const r = byId[txt(x?.id, 64)];
    const q = Math.floor(+x?.q || 0);
    if (!r || !r.online || !(r.price > 0) || q < 1 || q > 99) return json({ error: "article indisponible" }, 400);
    let img = "", pc = [], ps = [];
    try { img = JSON.parse(r.images || "[]")[0] || ""; } catch {}
    try { pc = JSON.parse(r.colors || "[]"); } catch {}
    try { ps = JSON.parse(r.sizes || "[]"); } catch {}
    const cn = txt(x?.c, 30), sz = txt(x?.s, 20);
    const col = Array.isArray(pc) && pc.length ? pc.find((c) => c.n === cn) : null;
    if (Array.isArray(pc) && pc.length && !col) return json({ error: `Choisissez une couleur pour « ${r.name} ».` }, 400);
    if (Array.isArray(ps) && ps.length && !ps.includes(sz)) return json({ error: `Choisissez une taille pour « ${r.name} ».` }, 400);
    const c = col ? col.n : "", ch = col ? col.h : "", s = Array.isArray(ps) && ps.length ? sz : "";
    const f = items.find((i) => i.id === r.id && i.c === c && i.s === s);
    if (f) f.q = Math.min(99, f.q + q); else items.push({ id: r.id, name: r.name, price: r.price, q, img, c, ch, s });
  }
  const sub = items.reduce((t, i) => t + i.price * i.q, 0);
  const del = mode === "ret" ? 0 : DELIVERY;
  try {
    await env.DB.prepare(
      "INSERT INTO orders (id,created_at,updated_at,status,name,phone,city,addr,note,mode,items,sub,del,total,token_hash) VALUES (?,?,?,'nouvelle',?,?,?,?,?,?,?,?,?,?,?)"
    ).bind(id, now, now, name, phone, city, addr, note, mode, JSON.stringify(items), sub, del, sub + del, await sha256(token)).run();
  } catch (e) {
    if (String(e).includes("UNIQUE")) return json({ error: "commande déjà enregistrée" }, 409);
    throw e;
  }
  await env.DB.prepare("INSERT INTO order_hits (ip, at) VALUES (?, ?)").bind(ip, now).run();
  return json({ ok: true, id, total: sub + del }, 201);
}
async function applyStock(env, items, sign) {
  const st = items.map((i) => env.DB.prepare("UPDATE products SET stock = MAX(0, stock + ?) WHERE id = ?").bind(sign * i.q, i.id));
  if (st.length) await env.DB.batch(st);
}
async function setStatus(env, row, status, extra = {}) {
  const items = orderOut(row).items;
  let applied = row.stock_applied;
  // stock retiré à la confirmation (ou livraison), remis si la commande est annulée
  if ((status === "confirmee" || status === "livree") && !applied) { await applyStock(env, items, -1); applied = 1; }
  if (status === "annulee" && applied) { await applyStock(env, items, +1); applied = 0; }
  const cb = status !== "annulee" ? "" : row.status === "annulee" ? (row.cancelled_by || "boutique") : (extra.cancelled_by || "boutique");
  const note = extra.admin_note ?? row.admin_note;
  await env.DB.prepare("UPDATE orders SET status=?, stock_applied=?, cancelled_by=?, admin_note=?, updated_at=? WHERE id=?")
    .bind(status, applied, cb, note, Date.now(), row.id).run();
  return env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(row.id).first();
}
async function clientCancel(req, env, id) {
  const b = await body(req);
  const row = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(id).first();
  if (!row || !safeEqual(row.token_hash, await sha256(txt(b?.token, 80)))) return json({ error: "introuvable" }, 404);
  if (row.status === "annulee") return json({ ok: true });
  if (row.status === "livree") return json({ error: "Commande déjà livrée." }, 409);
  await setStatus(env, row, "annulee", { cancelled_by: "client" });
  return json({ ok: true });
}
async function adminOrders(env) {
  const { results } = await env.DB.prepare("SELECT * FROM orders ORDER BY created_at DESC LIMIT 2000").all();
  return json(results.map(orderOut));
}
async function updateOrder(req, env, id) {
  const b = await body(req);
  const row = await env.DB.prepare("SELECT * FROM orders WHERE id = ?").bind(id).first();
  if (!row) return json({ error: "introuvable" }, 404);
  const status = b?.status ?? row.status;
  if (!ORDER_STATUSES.includes(status)) return json({ error: "statut invalide" }, 400);
  const extra = { cancelled_by: "boutique" };
  if (b && "admin_note" in b) extra.admin_note = txt(b.admin_note, 500);
  const r = await setStatus(env, row, status, extra);
  return json(orderOut(r));
}
async function deleteOrder(env, id) {
  await env.DB.prepare("DELETE FROM orders WHERE id = ?").bind(id).run();
  return json({ ok: true });
}
