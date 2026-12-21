/* ============================================================================
   قاعدة البيانات — Postgres (Supabase)
   ----------------------------------------------------------------------------
   Same job as the old db.js, but Postgres instead of a local SQLite file, so
   the data survives a restart/redeploy of a free Render service.

   • createPgDb()  → the production connection (DATABASE_URL)
   • createDb(exec) → the query layer on its own, so it can be tested against
                      any Postgres-speaking driver.
   ========================================================================== */
const fs = require("fs");
const path = require("path");
const config = require("./config");
const { hashPassword, verifyPassword } = require("./lib/auth");

const SCHEMA = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");

/* Postgres numeric comes back as a string; the shop works in numbers. */
const num = (v) => (v === null || v === undefined ? null : Number(v));

/* صور المنتج: عمود photos (jsonb) فيه الصور بالترتيب، وأول صورة هي الغلاف في
   عمود image. صف قديم مالوش photos بيتعامل كإنه صورة واحدة من image. */
function photoList(row) {
  let raw = row && row.photos;
  if (typeof raw === "string") {
    try { raw = JSON.parse(raw); } catch (e) { raw = []; }
  }
  const list = Array.isArray(raw) ? raw.filter((u) => typeof u === "string" && u.trim()) : [];
  if (!list.length && row && row.image) list.push(row.image);
  return list;
}

/* حالة التوفر: متوفر / محجوز / اتباع — أي قيمة قديمة أو فاضية بتبقى «متوفر». */
const STOCK = config.stock;
const stockOf = (v) => {
  const s = String(v == null ? "" : v).trim();
  return STOCK.includes(s) ? s : "متوفر";
};

function normalizeProduct(row) {
  if (!row) return row;
  return {
    ...row,
    price: num(row.price),
    old_price: num(row.old_price),
    visible: !!row.visible,
    model: row.model || "",
    status: stockOf(row.status),
    photos: photoList(row)
  };
}

function createDb(exec) {
  const q = (sql, params = []) => exec(sql, params);
  const all = async (sql, params = []) => (await q(sql, params)).rows || [];
  const get = async (sql, params = []) => (await all(sql, params))[0] || null;

  async function init() {
    await q(SCHEMA);

    /* ---------- ترحيل الحالات ----------
       «جديد» بقت «فرز أول» (تعريف حسن: جديد بالكرتونة من الشركة ما اتفتحش قبل كده).
       أي منتج قديم لسه شايل الحالة القديمة بيتنقل مرة واحدة، والكود بيعرضها
       «فرز أول» كمان لو حصل وظهرت تاني. */
    /* أي صف مالوش حالة توفر معروفة (صفوف أقدم من العمود) بيبقى «متوفر» */
    await q(
      "UPDATE products SET status = $1 WHERE status IS NULL OR btrim(status) = '' OR status <> ALL($2::text[])",
      ["متوفر", STOCK]
    );

    const migrated = await q("UPDATE products SET condition = $1 WHERE btrim(condition) = $2", ["فرز أول", "جديد"]);
    if (migrated && migrated.rowCount) {
      console.log(`[db] اتنقل ${migrated.rowCount} منتج من «جديد» لـ «فرز أول»`);
    }

    /* ---------- حساب الأدمن: من متغيرات البيئة ----------
       On a serverless host two cold instances can boot at the same moment, so
       the insert is ON CONFLICT: one wins, the other does nothing. The password
       is only re-hashed and written when it actually changed. */
    const username = config.admin.username;
    let admin = await get("SELECT id, password_hash FROM admins WHERE username = $1", [username]);
    if (!admin) {
      await q(
        "INSERT INTO admins (username, password_hash) VALUES ($1, $2) ON CONFLICT (username) DO NOTHING",
        [username, hashPassword(config.admin.password)]
      );
      admin = await get("SELECT id, password_hash FROM admins WHERE username = $1", [username]);
      if (admin) console.log("[db] تم إنشاء حساب الأدمن:", username);
    }
    if (admin && !verifyPassword(config.admin.password, admin.password_hash)) {
      await q("UPDATE admins SET password_hash = $2 WHERE username = $1",
        [username, hashPassword(config.admin.password)]);
      console.log("[db] تم ضبط كلمة سر الأدمن من متغيرات البيئة:", username);
    }

    /* ---------- أول تشغيل: 3 منتجات تجريبية ----------
       app_meta is the one-time marker: the INSERT below is atomic, so exactly
       one boot in the whole life of the database gets the row back and seeds. */
    const claimed = await get(
      "INSERT INTO app_meta (key) VALUES ('demo_seed') ON CONFLICT (key) DO NOTHING RETURNING key"
    );
    const row = await get("SELECT count(*)::int AS c FROM products");
    if (claimed && row && row.c === 0) {
      const seed = [
        { name: "تلاجة 14 قدم نوفروست بابين", category: "fridges", brand: "توشيبا",
          price: 18900, old_price: 22500, condition: "فرز أول", image: "/img/fridge-14.svg",
          description: "تلاجة نوفروست بابين، مفحوصة كهربائياً قبل العرض.",
          specs: "السعة: 14 قدم\nالنوع: نوفروست\nالأبواب: 2 باب\nاللون: سيلفر" },
        { name: "غسالة أوتوماتيك 8 كيلو", category: "washers", brand: "إل جي",
          price: 15750, old_price: 18400, condition: "فرز أول", image: "/img/washer-8.svg",
          description: "غسالة أوتوماتيك كاملة، متجربة على البرامج قبل العرض.",
          specs: "الحمولة: 8 كيلو\nالنوع: أوتوماتيك\nالدوران: 1200 لفة" },
        { name: "تكييف سبليت 1.5 حصان بارد", category: "ac", brand: "كاريير",
          price: 24500, old_price: 27900, condition: "فرز أول", image: "/img/ac-15.svg",
          description: "تكييف سبليت بارد، شامل الوحدة الخارجية والريموت.",
          specs: "القدرة: 1.5 حصان\nالتبريد: بارد\nالغاز: R410" }
      ];
      for (const p of seed) {
        await q(
          `INSERT INTO products (name, category, brand, price, old_price, condition, description, specs, image, visible)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true)`,
          [p.name, p.category, p.brand, p.price, p.old_price, p.condition, p.description, p.specs, p.image]
        );
      }
      console.log("[db] تم إدخال 3 منتجات تجريبية");
    }
  }

  return { q, all, get, init };
}

/* ---------- الاتصال الحقيقي (pg) ---------- */
function createPgDb(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL مش موجود. انسخ Connection string من Supabase (Connect → Session pooler) وحطه في البيئة."
    );
  }
  const { Pool, types } = require("pg");
  // numeric(12,2) → number (otherwise prices arrive as strings and comparisons break)
  types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));

  // Vercel: one connection per instance, closed when the instance goes idle.
  // Every extra pooled connection would hold a Supabase pooler slot for as long
  // as the instance stays warm, and Vercel can run many instances at once.
  const serverless = !!process.env.VERCEL;

  const pool = new Pool({
    connectionString,
    // Supabase requires TLS on every connection. The shared pooler's chain
    // isn't in Node's trust store, so verify encryption without pinning the CA.
    ssl: process.env.PGSSLMODE === "disable" ? false : { rejectUnauthorized: false },
    max: Number(process.env.PG_POOL_MAX || (serverless ? 1 : 3)),
    idleTimeoutMillis: serverless ? 5_000 : 10_000,
    connectionTimeoutMillis: 15_000,
    // Lets a serverless instance freeze/exit cleanly between requests.
    allowExitOnIdle: true,
    application_name: "alamin-showroom"
  });
  pool.on("error", (err) => console.error("[db] اتصال اتقطع:", err.message));

  const db = createDb((sql, params) => pool.query(sql, params));
  db.pool = pool;
  db.normalizeProduct = normalizeProduct;
  return db;
}

module.exports = { createDb, createPgDb, normalizeProduct, photoList };
