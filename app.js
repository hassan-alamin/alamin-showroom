/* ============================================================================
   التطبيق — الكتالوج + لوحة التحكم
   ----------------------------------------------------------------------------
   The site is the catalog: /catalog, /catalog.pdf, a page per product and the
   admin panel. The old storefront (home, product listing, cart, about/faq/
   contact/returns) is gone and its addresses redirect to /catalog.

   • data comes from Postgres (db.js) and every query is awaited
   • product images go to Supabase Storage through lib/storage.js
   • the admin session lives in a signed cookie, so a restart doesn't log out
   ========================================================================== */
const path = require("path");
const express = require("express");
const session = require("cookie-session");
const multer = require("multer");

const config = require("./config");
const { verifyPassword, requireAdmin } = require("./lib/auth");
const pages = require("./views/pages");
const catalogPage = require("./views/catalog");
const { normalizeProduct } = require("./db");

/* async route handlers: pass rejections to the error middleware */
const ah = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/* Every redirect in this app follows a request, so it is a 303 See Other: the
   client must fetch the target with GET, whatever method it just used. A plain
   302 leaves that to the client, and an edge that hands it back as 307 (Vercel
   does) makes the browser repeat the POST at the new address — which is what
   used to land on the 404 page after every save in the admin. */
const seeOther = (res, url) => res.redirect(303, url);

/* /product/abc and /admin/products/abc/edit used to be a 404; keep it that way */
const idOf = (raw) => {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
};

function createApp({ db, storage }) {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.urlencoded({ extended: true }));
  app.use(express.static(path.join(__dirname, "public"), { maxAge: "1h" }));

  app.use(session({
    name: "alamin.sid",
    keys: [config.session.secret],
    maxAge: config.session.maxAgeHours * 3600 * 1000,
    httpOnly: true,
    sameSite: "lax",
    secure: config.session.secure
  }));

  /* ---------------- uploads (in memory → storage driver) ---------------- */
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.uploads.maxSizeMB * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
      if (config.uploads.allowed.includes(file.mimetype)) return cb(null, true);
      cb(new Error("نوع الصورة مش مدعوم. ارفع JPG أو PNG أو WEBP."));
    }
  });

  /* منتج واحد ممكن يكون معاه جاليري: لحد 12 صورة في الفورم.
     «image» لسه مقبول كحقل صورة واحدة، عشان أي فورم قديم يفضل شغال. */
  const PHOTO_FIELDS = [{ name: "photos", maxCount: 12 }, { name: "image", maxCount: 1 }];
  const uploadPhotos = (req, res) =>
    new Promise((resolve, reject) => {
      upload.fields(PHOTO_FIELDS)(req, res, (err) => (err ? reject(err) : resolve()));
    });
  const filesOf = (req) => {
    const f = (req && req.files) || {};
    return [...(f.photos || []), ...(f.image || [])];
  };

  /* ---------------- data helpers ---------------- */
  const CAT_IDS = config.categories.map((c) => c.id);

  async function listVisible({ cat = "", q = "", brand = "", min = "", max = "", sort = "", limit = 0 } = {}) {
    const where = ["visible = true"];
    const params = [];
    const add = (value, sql) => { params.push(value); where.push(sql(params.length)); };

    if (cat && CAT_IDS.includes(cat)) add(cat, (i) => `category = $${i}`);
    if (q) add(`%${q}%`, (i) => `(name ILIKE $${i} OR brand ILIKE $${i})`);
    if (brand) add(brand, (i) => `brand = $${i}`);
    if (min !== "" && Number.isFinite(Number(min))) add(Number(min), (i) => `price >= $${i}`);
    if (max !== "" && Number.isFinite(Number(max))) add(Number(max), (i) => `price <= $${i}`);

    /* الترتيب اللي المعرض بيختاره (sort_order)، وبعده الأحدث. كتالوج حسن
       بيرجع بترتيب المصدر جوه كل قسم.
       الجهاز اللي حالته «اتباع» بينزل آخر القسم — لسه ظاهر، بس بعد المتوفر
       والمحجوز، فمش بياخد مكان في أول الصف. */
    const soldLast = "(status = 'اتباع') ASC";
    let order = `ORDER BY ${soldLast}, sort_order ASC, id ASC`;
    if (sort === "asc") order = `ORDER BY ${soldLast}, price ASC`;
    else if (sort === "desc") order = `ORDER BY ${soldLast}, price DESC`;

    let sql = `SELECT * FROM products WHERE ${where.join(" AND ")} ${order}`;
    if (limit) sql += ` LIMIT ${Number(limit)}`;
    return (await db.all(sql, params)).map(normalizeProduct);
  }

  const getProduct = async (id) =>
    id ? normalizeProduct(await db.get("SELECT * FROM products WHERE id = $1", [id])) : null;

  /* ---------------- المتجر القديم اتشال ----------------
     The shop is the catalog now. The storefront's home page, its product
     listing (and with it the category pages), the cart and the about / faq /
     contact / returns pages are no longer part of the site. Their addresses
     stay alive as permanent redirects, so a link the shop printed on a card or
     sent to a customer never dead-ends: /products?cat=fridges lands on the same
     category inside the catalog. */
  const toCatalog = (req, res) => {
    const cat = String(req.query.cat || "");
    res.redirect(301, CAT_IDS.includes(cat) ? `/catalog?cat=${cat}` : "/catalog");
  };
  app.get("/", toCatalog);
  app.get("/products", toCatalog);
  app.get("/about", toCatalog);
  app.get("/faq", toCatalog);
  app.get("/contact", toCatalog);
  app.get("/returns", toCatalog);
  app.get("/cart", toCatalog);

  /* a product keeps a page of its own (the catalog card links to it), but it
     is a catalog page now: same dark shell, photos, price and WhatsApp order,
     no cart. */
  app.get("/product/:id", ah(async (req, res) => {
    const p = await getProduct(idOf(req.params.id));
    if (!p || !p.visible) return res.status(404).send(catalogPage.notFound());
    const related = (await db.all(
      "SELECT * FROM products WHERE visible = true AND category = $1 AND id <> $2 ORDER BY (status = 'اتباع') ASC, created_at DESC LIMIT 4",
      [p.category, p.id]
    )).map(normalizeProduct);
    res.send(catalogPage.product(p, related, { base: `${req.protocol}://${req.get("host")}` }));
  }));

  /* ---------------- الكتالوج ----------------
     The public catalog page and the PDF are both built from the products the
     admin manages, so neither can drift from what the shop is selling. */
  app.get("/catalog", ah(async (req, res) => {
    const products = await listVisible();
    /* /catalog is the shop window: the categories. /catalog?cat=fridges opens
       one category on its own, so a visitor who taps تلاجات sees the fridges. */
    const cat = String(req.query.cat || "").slice(0, 40);
    res.send(catalogPage.catalog(products, { base: `${req.protocol}://${req.get("host")}`, cat }));
  }));

  app.get("/catalog.pdf", ah(async (req, res) => {
    /* loaded here, not at the top of the file: a problem inside the PDF
       renderer must cost the PDF alone, never the whole shop. */
    const { buildCatalogPdf } = require("./lib/catalog-pdf");
    const products = await listVisible();
    const pdf = await buildCatalogPdf(products);
    const name = "كتالوج " + config.site.name + ".pdf";
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Length", pdf.length);
    res.setHeader(
      "Content-Disposition",
      `inline; filename="alamin-catalog.pdf"; filename*=UTF-8''${encodeURIComponent(name)}`
    );
    /* prices and photos change from the admin: never hand out a stale file */
    res.setHeader("Cache-Control", "no-store");
    res.end(pdf);
  }));

  /* Render pings this; it must not depend on the database. */
  app.get("/healthz", (req, res) => res.type("text/plain").send("ok"));

  /* ---------------- admin flash ----------------
     A one-shot confirmation for the admin panel. It rides in the signed session
     cookie instead of the URL, so the address bar stays clean, a refresh does
     not repeat it, and nothing depends on how a redirect is followed. */
  const setFlash = (req, message) => {
    req.session = { ...req.session, flash: message };
  };

  const takeFlash = (req) => {
    const message = req.session && typeof req.session.flash === "string" ? req.session.flash : "";
    if (message) req.session = { ...req.session, flash: "" };
    return message;
  };

  /* ---------------- admin auth ---------------- */
  const attempts = new Map();
  function tooManyAttempts(ip) {
    const rec = attempts.get(ip);
    if (!rec) return false;
    if (Date.now() - rec.first > 15 * 60 * 1000) { attempts.delete(ip); return false; }
    return rec.count >= 8;
  }
  function noteAttempt(ip) {
    const rec = attempts.get(ip) || { first: Date.now(), count: 0 };
    rec.count += 1;
    attempts.set(ip, rec);
  }

  app.get("/admin/login", (req, res) => {
    if (req.session && req.session.adminId) return seeOther(res, "/admin");
    res.send(pages.adminLogin({}));
  });

  app.post("/admin/login", ah(async (req, res) => {
    const ip = req.ip || "unknown";
    if (tooManyAttempts(ip)) {
      return res.status(429).send(pages.adminLogin({ error: "محاولات كتير. جرّب تاني بعد ربع ساعة.", username: req.body.username }));
    }
    const username = String(req.body.username || "").trim();
    const password = String(req.body.password || "");

    /* A POST with no credentials at all is not a login attempt: it is what a
       client sends here when a method-preserving redirect lands on this route
       (log out, or a save whose session had expired). Show the form instead of
       an error, and don't count it against the rate limit. */
    if (!username && !password) return res.send(pages.adminLogin({}));
    const admin = await db.get("SELECT * FROM admins WHERE username = $1", [username]);
    if (!admin || !verifyPassword(password, admin.password_hash)) {
      noteAttempt(ip);
      return res.status(401).send(pages.adminLogin({ error: "اسم المستخدم أو كلمة السر غلط.", username }));
    }
    attempts.delete(ip);
    req.session.adminId = admin.id;
    req.session.username = admin.username;
    seeOther(res, "/admin");
  }));

  app.post("/admin/logout", (req, res) => {
    req.session = null;
    seeOther(res, "/admin/login");
  });

  /* ---------------- admin: products ---------------- */
  const adminDashboard = ah(async (req, res) => {
    const products = (await db.all("SELECT * FROM products ORDER BY created_at DESC, id DESC")).map(normalizeProduct);
    res.send(pages.adminProducts(products, takeFlash(req)));
  });

  app.get("/admin", requireAdmin, adminDashboard);

  /* The panel also answers POST. A client that follows a method-preserving
     redirect (307/308) sends the form again to this address instead of a GET;
     rendering the panel here means that repeat lands on the panel rather than
     the 404 page. Nothing on this route changes state, so repeating it is
     harmless, and with a normal 303 the browser never gets here at all.

     The answer waits for the repeated body to finish arriving, so a repeated
     image upload isn't cut off by a response sent mid-upload. */
  const afterBody = (fn) => (req, res, next) => {
    if (req.complete || req.readableEnded) return fn(req, res, next);
    let done = false;
    const run = () => {
      if (done) return;
      done = true;
      req.removeListener("end", run);
      req.removeListener("close", run);
      req.removeListener("error", run);
      fn(req, res, next);
    };
    req.on("end", run);
    req.on("close", run);
    req.on("error", run);
    req.resume();
  };

  app.post("/admin", requireAdmin, afterBody(adminDashboard));

  app.get("/admin/products/new", requireAdmin, (req, res) => {
    res.send(pages.adminForm({ isNew: true }));
  });

  function readProductForm(req) {
    const errors = [];
    const name = String(req.body.name || "").trim();
    const category = String(req.body.category || "");
    const brand = String(req.body.brand || "").trim().slice(0, 60);
    /* السعر اختياري: فاضي = «اسأل على السعر» على الكارت */
    const priceRaw = String(req.body.price == null ? "" : req.body.price).trim();
    const price = priceRaw === "" ? 0 : Number(priceRaw);
    const oldPriceRaw = String(req.body.old_price || "").trim();
    const oldPrice = oldPriceRaw === "" ? null : Number(oldPriceRaw);
    const condition = String(req.body.condition || "");
    /* حالة التوفر: الفورم بيبعتها، ولو مش موجودة (فورم قديم) بتفضل زي ما هي */
    const statusRaw = String(req.body.status == null ? "" : req.body.status).trim();
    const status = statusRaw === "" ? "" : statusRaw;
    const description = String(req.body.description || "").trim().slice(0, 1200);
    const specs = String(req.body.specs || "").trim().slice(0, 1200);
    const model = String(req.body.model || "").trim().slice(0, 60);

    if (name.length < 2) errors.push("اسم المنتج مطلوب.");
    if (!CAT_IDS.includes(category)) errors.push("اختار قسم صحيح.");
    if (!Number.isFinite(price) || price < 0) errors.push("السعر لازم يكون رقم صفر أو أكبر، أو سيب المكان فاضي.");
    if (oldPrice !== null && (!Number.isFinite(oldPrice) || oldPrice < 0)) errors.push("السعر قبل الخصم غلط.");
    if (!config.conditions.includes(condition)) errors.push("اختار حالة المنتج.");
    if (status && !config.stock.includes(status)) errors.push("اختار حالة توفر صحيحة.");

    return { errors, data: { name, category, brand, price, old_price: oldPrice, condition, status, description, specs, model } };
  }

  app.post("/admin/products", requireAdmin, ah(async (req, res) => {
    try {
      await uploadPhotos(req, res);
    } catch (err) {
      return res.status(400).send(pages.adminForm({
        isNew: true,
        error: err.message,
        product: { ...req.body, price: req.body.price, old_price: req.body.old_price, visible: 1 }
      }));
    }

    const { errors, data } = readProductForm(req);
    const files = filesOf(req);
    if (!files.length) errors.push("لازم ترفع صورة واحدة على الأقل للمنتج.");
    if (errors.length) {
      return res.status(400).send(pages.adminForm({
        isNew: true, error: errors.join(" "),
        product: { ...req.body, visible: 1 }
      }));
    }

    /* كل صورة تترفع لوحدها، وترتيب الصور في الفورم هو ترتيب الجاليري،
       وأول صورة هي الغلاف اللي بيظهر في الكارت والكتالوج والـ PDF. */
    const photos = [];
    for (const file of files) photos.push(await storage.save(file));

    await db.get(
      `INSERT INTO products (name, category, brand, price, old_price, condition, status, description, specs, model, image, photos, visible, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13,
         (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM products)) RETURNING id`,
      [data.name, data.category, data.brand, data.price, data.old_price, data.condition,
       data.status || "متوفر",
       data.description, data.specs, data.model, photos[0] || "", JSON.stringify(photos), !!req.body.visible]
    );
    setFlash(req, "تمت إضافة المنتج");
    seeOther(res, "/admin");
  }));

  app.get("/admin/products/:id/edit", requireAdmin, ah(async (req, res) => {
    const p = await getProduct(idOf(req.params.id));
    if (!p) return res.status(404).send(catalogPage.notFound());
    res.send(pages.adminForm({ product: p, isNew: false }));
  }));

  app.post("/admin/products/:id", requireAdmin, ah(async (req, res) => {
    const id = idOf(req.params.id);
    const current = await getProduct(id);
    if (!current) return res.status(404).send(catalogPage.notFound());

    try {
      await uploadPhotos(req, res);
    } catch (err) {
      return res.status(400).send(pages.adminForm({ product: current, isNew: false, error: err.message }));
    }

    const { errors, data } = readProductForm(req);
    if (errors.length) {
      return res.status(400).send(pages.adminForm({
        product: { ...current, ...req.body }, isNew: false, error: errors.join(" ")
      }));
    }

    /* الصور: اللي عليه «شيل» بيتشال من التخزين، والباقي بيفضل بترتيبه،
       والصور الجديدة بتتضاف في الآخر. أول صورة هي الغلاف. */
    const drop = [].concat(req.body.remove_photo || []).filter(Boolean);
    const kept = (current.photos || []).filter((url) => !drop.includes(url));
    const added = [];
    for (const file of filesOf(req)) added.push(await storage.save(file));
    const photos = [...kept, ...added];
    for (const url of drop) await storage.remove(url);

    await db.q(
      `UPDATE products SET name=$1, category=$2, brand=$3, price=$4, old_price=$5, condition=$6,
         status=$7, description=$8, specs=$9, model=$10, image=$11, photos=$12::jsonb, visible=$13, updated_at=now() WHERE id=$14`,
      [data.name, data.category, data.brand, data.price, data.old_price, data.condition,
       data.status || current.status || "متوفر",
       data.description, data.specs, data.model, photos[0] || "", JSON.stringify(photos), !!req.body.visible, id]
    );
    setFlash(req, "تم حفظ التعديلات");
    seeOther(res, "/admin");
  }));

  /* دوسة واحدة على «متوفر / محجوز / اتباع» في صف المنتج بتغيّر حالته على طول:
     الكارت وصفحة المنتج والـ PDF بيقروا نفس العمود، فالتغيير بيظهر فوراً. */
  app.post("/admin/products/:id/status", requireAdmin, ah(async (req, res) => {
    const id = idOf(req.params.id);
    const status = String(req.body.status || "").trim();
    if (!id || !config.stock.includes(status)) {
      setFlash(req, "حالة التوفر اللي وصلت مش معروفة.");
      return seeOther(res, "/admin");
    }
    const p = await db.get("UPDATE products SET status = $2, updated_at = now() WHERE id = $1 RETURNING name", [id, status]);
    setFlash(req, p ? `«${p.name}» بقت «${status}»` : "المنتج مش موجود.");
    seeOther(res, "/admin");
  }));

  app.post("/admin/products/:id/toggle", requireAdmin, ah(async (req, res) => {
    const id = idOf(req.params.id);
    if (id) await db.q("UPDATE products SET visible = NOT visible WHERE id = $1", [id]);
    seeOther(res, "/admin");
  }));

  app.post("/admin/products/:id/delete", requireAdmin, ah(async (req, res) => {
    const p = await getProduct(idOf(req.params.id));
    if (p) {
      for (const url of p.photos || []) await storage.remove(url);
      await db.q("DELETE FROM products WHERE id = $1", [p.id]);
    }
    setFlash(req, "تم حذف المنتج");
    seeOther(res, "/admin");
  }));

  /* ---------------- errors ---------------- */
  app.use((req, res) => res.status(404).send(catalogPage.notFound()));
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).send(catalogPage.notFound());
  });

  return app;
}

module.exports = createApp;
