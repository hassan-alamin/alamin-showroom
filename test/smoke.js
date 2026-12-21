/* End-to-end smoke test for the Al-Amin app.
   Run: npm i --no-save @electric-sql/pglite && node test/smoke.js
   (PGlite is a real Postgres compiled to WASM, so no server is needed.)
   Real Postgres (PGlite/WASM) + real Express routes + real multipart uploads.
   Supabase Storage is exercised against a local stub that records the request. */
const path = require("path");
const fs = require("fs");
const http = require("http");
const { PGlite } = require("@electric-sql/pglite");

const APP = path.join(__dirname, "..");
process.env.NODE_ENV = "development";
process.env.ADMIN_PASSWORD = "SmokeTest123";
process.env.SESSION_SECRET = "smoke-test-secret";

const createApp = require(path.join(APP, "app.js"));
const { createDb } = require(path.join(APP, "db.js"));
const config = require(path.join(APP, "config.js"));
const { createStorage, supabaseStorage } = require(path.join(APP, "lib/storage.js"));

let pass = 0, fail = 0;
const check = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok   " + name); }
  else { fail++; console.log("  FAIL " + name + (extra ? "  → " + extra : "")); }
};

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
  "base64"
);

function multipart(fields, file, fieldName = "image") {
  const boundary = "----smoke" + Math.random().toString(16).slice(2);
  const parts = [];
  for (const [k, v] of Object.entries(fields)) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  }
  for (const f of (file ? (Array.isArray(file) ? file : [file]) : [])) {
    parts.push(Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="${fieldName}"; filename="${f.filename}"\r\n` +
      `Content-Type: ${f.contentType}\r\n\r\n`));
    parts.push(f.buffer);
    parts.push(Buffer.from("\r\n"));
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  return { body: Buffer.concat(parts), contentType: `multipart/form-data; boundary=${boundary}` };
}

async function req(port, method, url, { body, headers = {}, cookie } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = cookie;
  const res = await fetch(`http://127.0.0.1:${port}${url}`, { method, body, headers: h, redirect: "manual" });
  const text = await res.text();
  return { status: res.status, text, headers: res.headers, location: res.headers.get("location"), setCookie: res.headers.getSetCookie() };
}
const form = (fields, cookie) => ({
  body: new URLSearchParams(fields).toString(),
  headers: { "content-type": "application/x-www-form-urlencoded" },
  cookie
});
const cookieFrom = (setCookies) =>
  setCookies.map((c) => c.split(";")[0]).join("; ");
const listen = (app) => new Promise((r) => { const s = app.listen(0, () => r(s)); });

(async () => {
  /* ---------------- database ---------------- */
  const pglite = await PGlite.create();
  const exec = async (sql, params = []) => {
    if (!params.length && (sql.match(/;/g) || []).length > 1) { await pglite.exec(sql); return { rows: [] }; }
    return pglite.query(sql, params);
  };
  const db = createDb(exec);
  await db.init();

  const products = await db.all("SELECT * FROM products ORDER BY id");
  check("schema + seed: 3 sample products", products.length === 3, String(products.length));
  const { normalizeProduct } = require(path.join(APP, "db.js"));
  check("prices are coerced to numbers for the views", typeof normalizeProduct(products[0]).price === "number", typeof normalizeProduct(products[0]).price);
  check("visible is a boolean", products[0].visible === true, typeof products[0].visible);
  const adminRow = await db.get("SELECT * FROM admins WHERE username = $1", ["admin"]);
  check("admin seeded from env", !!adminRow);
  await db.init(); // second boot must be idempotent
  check("re-running init() does not duplicate rows",
    (await db.all("SELECT id FROM products")).length === 3 && (await db.all("SELECT id FROM admins")).length === 1);

  const storage = createStorage({});
  check("dev falls back to local storage", storage.driver === "local", storage.driver);
  const uploadsDir = path.join(APP, "public/uploads");
  const before = new Set(fs.existsSync(uploadsDir) ? fs.readdirSync(uploadsDir) : []);

  const app = createApp({ db, storage });
  const server = await listen(app);
  const port = server.address().port;

  /* ---------------- الكتالوج هو الموقع ----------------
     The storefront is gone: its addresses are permanent redirects into the
     catalog, and a category link lands on that same category in the catalog. */
  console.log("\nStorefront retired");
  let r;
  const redirects = [
    ["/", "/catalog"],
    ["/products", "/catalog"],
    ["/products?cat=washers", "/catalog?cat=washers"],
    ["/products?cat=nope", "/catalog"],
    ["/about", "/catalog"],
    ["/faq", "/catalog"],
    ["/contact", "/catalog"],
    ["/returns", "/catalog"],
    ["/cart", "/catalog"]
  ];
  for (const [from, to] of redirects) {
    const rr = await req(port, "GET", from);
    check(`GET ${from} redirects to ${to}`, rr.status === 301 && rr.location === to, `${rr.status} ${rr.location}`);
  }

  r = await req(port, "GET", "/product/1");
  check("product page 200", r.status === 200);
  check("product page shows specs", r.text.includes("السعة") && r.text.includes("14 قدم"));
  check("product page has WhatsApp CTA", r.text.includes("wa.me/201009332271"));
  check("product page wears the catalog shell",
    r.text.includes("/css/catalog.css") && !r.text.includes("/css/style.css") && !r.text.includes("/js/cart.js"));
  check("product page has no cart", !r.text.includes("أضف للسلة"));
  check("product page leads back to its category", r.text.includes('href="/catalog?cat=fridges"'));

  /* ---------------- gallery, model, market price ----------------
     A product carries its photos in order (photos jsonb), a model code, and the
     market price as old_price shown crossed out above the showroom price. */
  console.log("\nGallery + model");
  const arr = (v) => (Array.isArray(v) ? v : JSON.parse(v || "[]"));
  await db.q(
    `INSERT INTO products (name, category, brand, price, old_price, condition, description, specs, model, image, photos, visible)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,true)`,
    ["تلاجة جاليري", "fridges", "", 10000, 13000, "فرز أول", "", "320 لتر · نوفروست", "GAL-320",
     "/img/fridge-14.svg",
     JSON.stringify(["/img/fridge-14.svg", "/img/fridge-12.svg", "/img/washer-8.svg"])]);
  const gRow = await db.get("SELECT * FROM products WHERE name = $1", ["تلاجة جاليري"]);
  check("photos column keeps the order", arr(gRow.photos).length === 3 && arr(gRow.photos)[0] === "/img/fridge-14.svg", JSON.stringify(gRow.photos));
  const gp = await req(port, "GET", "/product/" + gRow.id);
  check("product page shows a thumbnail per photo", (gp.text.match(/class="cat-thumb[ "]/g) || []).length === 3, String((gp.text.match(/class="cat-thumb[ "]/g) || []).length));
  check("the first photo is the gallery cover", gp.text.includes('id="cat-photo-main" src="/img/fridge-14.svg"'));
  check("every photo has its own thumbnail", gp.text.includes('data-photo="/img/washer-8.svg"'));
  check("product page shows the model", gp.text.includes("GAL-320"));
  check("market price is crossed out above the showroom price", /<s>13,000 ج.م<\/s>/.test(gp.text));
  const gc = await req(port, "GET", "/catalog?cat=fridges");
  check("catalog card shows the model", gc.text.includes("GAL-320"));
  check("catalog card shows the market price crossed out", /<s>13,000 ج.م<\/s>/.test(gc.text));
  await db.q("DELETE FROM products WHERE name = $1", ["تلاجة جاليري"]);

  check("product 404 for unknown id", (await req(port, "GET", "/product/9999")).status === 404);
  check("product 404 for non-numeric id", (await req(port, "GET", "/product/abc")).status === 404);

  check("GET /healthz 200", (await req(port, "GET", "/healthz")).status === 200);
  check("unknown route 404", (await req(port, "GET", "/nope")).status === 404);

  /* ---------------- catalog ---------------- */
  console.log("\nCatalog");
  r = await req(port, "GET", "/catalog");
  check("GET /catalog 200", r.status === 200, String(r.status));
  check("catalog shows the shop name", r.text.includes("الآمين للأجهزة الكهربائية"));
  check("catalog shows the WhatsApp number", r.text.includes("01009332271"));
  check("catalog shows both branches", r.text.includes("شارع المستشارين") && r.text.includes("كافيه الفرسان"));
  check("catalog links to the PDF", r.text.includes("/catalog.pdf"));
  check("catalog has no storefront links",
    !r.text.includes('href="/products"') && !r.text.includes('href="/cart"') &&
    !r.text.includes('href="/contact"') && !r.text.includes('href="/about"'), "a storefront link survived");

  /* the catalog is a shop window: categories are doors, not one long list */
  check("catalog opens on the categories, not on every product at once",
    !r.text.includes("تلاجة 14 قدم") && !r.text.includes("تكييف سبليت"));
  for (const c of config.categories) {
    check(`catalog has a door for ${c.name}`, r.text.includes(`href="/catalog?cat=${c.id}"`), c.id);
  }
  /* Hassan circled the count and asked for it gone: a door shows the description,
     and only an empty category says anything else (اسأل على واتساب). */
  check("catalog doors show no product count", !r.text.includes("منتج واحد") && !r.text.includes("منتجان"), "count leaked");
  check("an empty category door says اسأل على واتساب", (r.text.match(/اسأل على واتساب/g) || []).length >= 1);

  /* the owner had these two blocks taken out of the catalog for good */
  check("catalog has no عروض المعرض block", !r.text.includes("عروض المعرض"));
  check("catalog has no price-comparison note", !r.text.includes("ليه الأسعار مختلفة"));

  const fridges = await req(port, "GET", "/catalog?cat=fridges");
  check("GET /catalog?cat=fridges 200", fridges.status === 200, String(fridges.status));
  check("the fridges door shows the fridges", fridges.text.includes("تلاجة 14 قدم"));
  check("the fridges door leaves the other categories out", !fridges.text.includes("تكييف سبليت"));
  check("the fridges door is titled with its category", fridges.text.includes("<h1>تلاجات</h1>"));
  check("the category header shows no product count", !fridges.text.includes("منتج واحد"), "count leaked");
  check("catalog shows a condition badge", fridges.text.includes("فرز أول"));
  check("catalog shows the discount", fridges.text.includes("وفّر 16%"));

  const ac = await req(port, "GET", "/catalog?cat=ac");
  check("the cookers-style door: /catalog?cat=ac shows the AC", ac.status === 200 && ac.text.includes("تكييف سبليت"));
  check("the ac door leaves the fridges out", !ac.text.includes("تلاجة 14 قدم"));

  /* a category nobody has stocked yet still opens, with a way to ask */
  const freezers = await req(port, "GET", "/catalog?cat=freezers");
  check("the freezers door opens with an empty state", freezers.status === 200 && freezers.text.includes("القسم ده فاضي دلوقتي"));
  check("the empty door offers WhatsApp", freezers.text.includes("wa.me/"));

  const bogus = await req(port, "GET", "/catalog?cat=nope");
  check("an unknown category falls back to the catalog front page", bogus.status === 200 && bogus.text.includes("cat-entry"));

  /* nothing the catalog renders may link to a page that 404s: every internal
     link on the catalog, a category door and a product page has to answer. */
  console.log("\nLinks");
  const crawl = async (url) => {
    const page = await req(port, "GET", url);
    const hrefs = [...new Set((page.text.match(/href="(\/[^"#]*)"/g) || []).map((h) => h.slice(6, -1)))];
    check(`${url} renders internal links`, hrefs.length > 0, "no links found");
    for (const href of hrefs) {
      const target = await req(port, "GET", href);
      check(`  ${url} -> ${href} answers 200`, target.status === 200, String(target.status));
    }
  };
  await crawl("/catalog");
  await crawl("/catalog?cat=fridges");
  await crawl("/product/1");

  r = await req(port, "GET", "/catalog.pdf");
  check("GET /catalog.pdf 200", r.status === 200, String(r.status));
  check("catalog.pdf is a PDF", (r.headers.get("content-type") || "").includes("application/pdf"), r.headers.get("content-type"));
  check("catalog.pdf is not cached", (r.headers.get("cache-control") || "").includes("no-store"), r.headers.get("cache-control"));
  const pdfBuf = Buffer.from(await (await fetch(`http://127.0.0.1:${port}/catalog.pdf`)).arrayBuffer());
  check("catalog.pdf starts with %PDF", pdfBuf.slice(0, 4).toString() === "%PDF", pdfBuf.slice(0, 4).toString());
  check("catalog.pdf has the catalog page count (cover+about+states+products+branches)",
    (pdfBuf.toString("latin1").match(/\/Type \/Page[^s]/g) || []).length >= 6,
    String((pdfBuf.toString("latin1").match(/\/Type \/Page[^s]/g) || []).length));

  /* Arabic word order in the PDF: inside a line the words must read right to
     left whatever the alignment. Alignment moves the block, it never reverses
     the words — that shipped wrong once (cover lines + the product count). */
  const { TextEngine } = require(path.join(APP, "lib/pdf-text.js"));
  const drawOrder = (words, align) => {
    const drawn = [];
    const fake = {
      font() { return this; },
      fontSize() { return this; },
      fillColor() { return this; },
      widthOfString(t) { return String(t).length * 7; },
      text(t, x) { drawn.push({ t, x }); return this; },
    };
    const T = new TextEngine(fake, { reg: "reg" });
    T.drawLine(words, { x: 0, y: 0, width: 300, size: 12, align });
    return drawn;
  };
  for (const align of ["right", "center", "left"]) {
    const d = drawOrder(["5", "منتجات"], align);
    check(`catalog text order: Arabic line reads right-to-left when aligned ${align}`,
      d[0].x > d[1].x, JSON.stringify(d));
  }
  const lat = drawOrder(["PDF", "catalog"], "right");
  check("catalog text order: Latin line still reads left-to-right", lat[0].x < lat[1].x, JSON.stringify(lat));

  /* hidden products stay out of the catalog */
  await db.q("UPDATE products SET visible = false WHERE name = $1", ["تكييف سبليت 1.5 حصان بارد"]);
  r = await req(port, "GET", "/catalog?cat=ac");
  check("hidden product is not in the catalog", !r.text.includes("تكييف سبليت"));
  r = await req(port, "GET", "/catalog.pdf");
  const pdf2 = Buffer.from(await (await fetch(`http://127.0.0.1:${port}/catalog.pdf`)).arrayBuffer());
  check("hidden product is not in the PDF", pdf2.length > 1000 && pdf2.length !== pdfBuf.length);
  await db.q("UPDATE products SET visible = true WHERE name = $1", ["تكييف سبليت 1.5 حصان بارد"]);

  /* ---------------- device conditions ----------------
     Hassan's own definitions: three conditions only. جديد is retired, and a row
     that still carries it must behave as فرز أول. */
  console.log("\nConditions");
  check("config: exactly the three conditions, no جديد",
    JSON.stringify(config.conditions) === JSON.stringify(["فرز أول", "فرز تاني", "كسر زيرو"]),
    JSON.stringify(config.conditions));
  check("config: every condition has its definition",
    config.conditions.every((c) => typeof config.conditionNotes[c] === "string" && config.conditionNotes[c].length > 5),
    JSON.stringify(config.conditionNotes));
  check("config: فرز أول = new in the box from the company",
    config.conditionNotes["فرز أول"] === "جديد بالكرتونة من الشركة، ما اتفتحش قبل كده");
  check("config: فرز تاني = no box, or a dent or a scratch",
    config.conditionNotes["فرز تاني"] === "ملهوش كرتونة، أو فيه خبطة أو خربوش");
  check("config: كسر زيرو = a few months of use",
    config.conditionNotes["كسر زيرو"] === "استخدام شهور بسيطة");

  /* فريزرات — the category Hassan added: chest or drawer freezers */
  const freez = config.categories.find((c) => c.id === "freezers");
  check("config: فريزرات category exists", !!freez && freez.name === "فريزرات", JSON.stringify(freez));
  check("config: فريزرات is صندوق أو أدراج", !!freez && freez.desc === "صندوق أو أدراج", freez && freez.desc);
  check("catalog offers فريزرات", (await req(port, "GET", "/catalog")).text.includes("فريزرات"));

  const guide = await req(port, "GET", "/catalog");
  check("catalog guide: no جديد card", !guide.text.includes(">جديد<") && !guide.text.includes("cond-new"));
  for (const c of config.conditions) {
    check(`catalog guide: ${c} card shows its definition`, guide.text.includes(config.conditionNotes[c]), c);
  }
  check("catalog note: the price note no longer mentions جديد",
    !guide.text.includes("نفس الجهاز ممكن يكون جديد"));

  /* one product per condition, through the real pages */
  const COND = [
    ["منتج فرز أول للاختبار", "فرز أول", "badge-first", "cond-first"],
    ["منتج فرز تاني للاختبار", "فرز تاني", "badge-second", "cond-second"],
    ["منتج كسر زيرو للاختبار", "كسر زيرو", "badge-zero", "cond-zero"]
  ];
  for (const [name, cond] of COND) {
    await db.q(
      `INSERT INTO products (name, category, brand, price, old_price, condition, description, specs, image, visible)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true)`,
      [name, "fridges", "توشيبا", 10000, 12000, cond, "وصف للاختبار", "الحالة: " + cond, "/img/fridge-14.svg"]);
  }
  const catp = await req(port, "GET", "/catalog?cat=fridges"); /* the test rows are all fridges */
  for (const [name, cond, badge, condCls] of COND) {
    const row = await db.get("SELECT id FROM products WHERE name = $1", [name]);
    const page = await req(port, "GET", "/product/" + row.id);
    check(`product page badge: ${cond}`, page.text.includes(`class="cond-badge ${condCls}">${cond}<`));
    check(`catalog card badge: ${cond}`, catp.text.includes(`class="cond-badge ${condCls}">${cond}<`));
  }
  const pdf3 = Buffer.from(await (await fetch(`http://127.0.0.1:${port}/catalog.pdf`)).arrayBuffer());
  check("catalog.pdf renders with all three conditions",
    pdf3.slice(0, 4).toString() === "%PDF" && pdf3.length > pdfBuf.length, String(pdf3.length));

  /* a row that still carries the retired condition */
  await db.q(
    `INSERT INTO products (name, category, brand, price, old_price, condition, description, specs, image, visible)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true)`,
    ["منتج حالة قديمة", "fridges", "توشيبا", 9000, 0, "جديد", "وصف", "المواصفات", "/img/fridge-14.svg"]);
  await db.init(); /* the boot-time migration */
  const legacy = await db.get("SELECT condition FROM products WHERE name = $1", ["منتج حالة قديمة"]);
  check("migration: a product stored as جديد becomes فرز أول",
    legacy && legacy.condition === "فرز أول", legacy && legacy.condition);
  const legacyPage = await req(port, "GET", "/catalog");
  check("migration: nothing on the catalog page still reads جديد", !legacyPage.text.includes(">جديد<"));

  await db.q("DELETE FROM products WHERE name LIKE $1", ["%للاختبار"]);
  await db.q("DELETE FROM products WHERE name = $1", ["منتج حالة قديمة"]);
  check("condition test rows removed", (await db.all("SELECT id FROM products")).length === 3);

  /* ---------------- admin auth ---------------- */
  console.log("\nAdmin auth");
  r = await req(port, "GET", "/admin");
  check("logged-out /admin redirects to login", r.status === 303 && r.location === "/admin/login", `${r.status} ${r.location}`);
  check("login page 200", (await req(port, "GET", "/admin/login")).status === 200);

  r = await req(port, "POST", "/admin/login", form({}));
  check("empty login form shows the form, not an error", r.status === 200 && r.text.includes("دخول"), String(r.status));

  r = await req(port, "POST", "/admin/login", form({ username: "admin", password: "wrong" }));
  check("wrong password 401", r.status === 401);

  r = await req(port, "POST", "/admin/login", form({ username: "admin", password: "SmokeTest123" }));
  check("correct password redirects to /admin", r.status === 303 && r.location === "/admin", `${r.status} ${r.location}`);
  const cookie = cookieFrom(r.setCookie);
  check("session cookie is httpOnly + signed pair", r.setCookie.length === 2 && /HttpOnly/i.test(r.setCookie[0]), JSON.stringify(r.setCookie));

  r = await req(port, "GET", "/admin", { cookie });
  check("admin list with cookie 200", r.status === 200);
  check("admin list shows products", r.text.includes("تلاجة 14 قدم") && r.text.includes("تعديل"));
  const adminNew = await req(port, "GET", "/admin/products/new", { cookie });
  check("admin product form offers the فريزرات category", adminNew.text.includes('value="freezers"'), String(adminNew.status));
  check("admin product form takes several photos", adminNew.text.includes('name="photos"') && adminNew.text.includes("multiple"), "no multi upload");
  check("admin product form has a model field", adminNew.text.includes('name="model"'), "no model field");

  /* ---------------- stock status: متوفر / محجوز / اتباع ----------------
     Hassan: «this one is booked» / «this one sold» and the catalog shows it.
     A reserved unit wears a «محجوز» badge, a sold one is dimmed with «اتباع» and
     sorts to the end of its category, and its WhatsApp button asks for a similar
     unit instead of ordering. The admin flips it in one click. */
  console.log("\nStock status");
  check("config: three stock states", JSON.stringify(config.stock) === JSON.stringify(["متوفر", "محجوز", "اتباع"]),
    JSON.stringify(config.stock));
  check("every product starts as متوفر",
    (await db.all("SELECT status FROM products")).every((r) => r.status === "متوفر"));

  const STOCK_ROWS = [
    ["تلاجة اتباعت", "اتباع", 1, 8000],
    ["تلاجة متوفرة", "متوفر", 2, 9000],
    ["تلاجة محجوزة", "محجوز", 3, 9500]
  ];
  for (const [name, status, order, price] of STOCK_ROWS) {
    await db.q(
      `INSERT INTO products (name, category, brand, price, old_price, condition, status, description, specs, image, visible, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,$11)`,
      [name, "fridges", "توشيبا", price, 0, "فرز أول", status, "وصف", "المواصفات", "/img/fridge-14.svg", order]);
  }
  const idOfName = async (name) => (await db.get("SELECT id FROM products WHERE name = $1", [name])).id;
  const soldId = await idOfName("تلاجة اتباعت");
  const reservedId = await idOfName("تلاجة محجوزة");
  const availId = await idOfName("تلاجة متوفرة");

  const fcat = (await req(port, "GET", "/catalog?cat=fridges")).text;
  check("catalog card: a reserved unit wears محجوز",
    /class="stock-badge stock-reserved">محجوز</.test(fcat));
  check("catalog card: a sold unit wears اتباع",
    /class="stock-badge stock-sold">اتباع</.test(fcat));
  check("catalog card: the sold unit is dimmed", fcat.includes("cat-p is-sold"));
  check("catalog card: an available unit wears no stock badge",
    !fcat.includes("stock-badge stock-available") && !/stock-badge[^>]*>متوفر</.test(fcat));
  check("catalog: the sold unit sorts to the end of its category",
    fcat.indexOf("تلاجة متوفرة") < fcat.indexOf("تلاجة محجوزة") &&
    fcat.indexOf("تلاجة محجوزة") < fcat.indexOf("تلاجة اتباعت"),
    [fcat.indexOf("تلاجة متوفرة"), fcat.indexOf("تلاجة محجوزة"), fcat.indexOf("تلاجة اتباعت")].join(","));

  /* the product's own block only: the related-product cards below it carry their
     own badges and buttons, so a whole-page match would read those instead. */
  const ownBlock = (html) => html.slice(html.indexOf('class="cat-prod-tags"'), html.indexOf("cat-prod-cta") + 1600);
  const soldPage = (await req(port, "GET", "/product/" + soldId)).text;
  const soldOwn = ownBlock(soldPage);
  check("product page: the sold badge", /class="stock-badge stock-sold">اتباع</.test(soldOwn));
  check("product page: the sold CTA asks for a similar unit",
    soldOwn.includes("اسأل على جهاز زي ده") && soldOwn.includes("cat-ask-btn") && !soldOwn.includes("اطلب على واتساب"));
  check("product page: the sold CTA still opens WhatsApp", soldOwn.includes("wa.me/201009332271"));
  const reservedPage = (await req(port, "GET", "/product/" + reservedId)).text;
  const reservedOwn = ownBlock(reservedPage);
  check("product page: the reserved badge", /class="stock-badge stock-reserved">محجوز</.test(reservedOwn));
  check("product page: a reserved unit keeps the normal order button",
    reservedOwn.includes("اطلب على واتساب") && !reservedOwn.includes("cat-ask-btn"));
  const availPage = (await req(port, "GET", "/product/" + availId)).text;
  const availOwn = ownBlock(availPage);
  check("product page: an available unit has no stock badge", !availOwn.includes("stock-badge"));
  check("product page: an available unit keeps the normal order button",
    availOwn.includes("اطلب على واتساب") && !availOwn.includes("cat-ask-btn"));

  const dashStock = (await req(port, "GET", "/admin", { cookie })).text;
  check("admin: every row carries the three stock buttons",
    (dashStock.match(/class="stock-set"/g) || []).length >= 3 &&
    dashStock.includes('name="status" value="محجوز"') && dashStock.includes('name="status" value="اتباع"'));
  check("admin: the current state is marked",
    /class="stock-btn stock-sold is-on"/.test(dashStock) && /class="stock-btn stock-reserved is-on"/.test(dashStock));
  const editForm = (await req(port, "GET", "/admin/products/" + soldId + "/edit", { cookie })).text;
  check("admin: the edit form has the status select",
    editForm.includes('id="status" name="status"') && editForm.includes('<option value="اتباع" selected>'));

  r = await req(port, "POST", `/admin/products/${soldId}/status`, form({ status: "محجوز" }, cookie));
  check("admin: one click changes the status", r.status === 303 && r.location === "/admin", `${r.status} ${r.location}`);
  check("admin: the row now says محجوز",
    (await db.get("SELECT status FROM products WHERE id = $1", [soldId])).status === "محجوز");
  const afterFlip = (await req(port, "GET", "/product/" + soldId)).text;
  check("live page follows the flip: no more اتباع, back to the order button",
    !afterFlip.includes("stock-sold") && afterFlip.includes("اطلب على واتساب"));
  r = await req(port, "POST", `/admin/products/${soldId}/status`, form({ status: "اتباع" }, cookie));
  check("admin: it flips back", (await db.get("SELECT status FROM products WHERE id = $1", [soldId])).status === "اتباع");

  r = await req(port, "POST", `/admin/products/${soldId}/status`, form({ status: "معايا" }, cookie));
  check("admin: an unknown status is refused, the row keeps its state",
    r.status === 303 && (await db.get("SELECT status FROM products WHERE id = $1", [soldId])).status === "اتباع");

  const keepSold = multipart({ name: "تلاجة اتباعت", category: "fridges", price: "8000", condition: "فرز أول", status: "محجوز" });
  r = await req(port, "POST", "/admin/products/" + soldId, { body: keepSold.body, headers: { "content-type": keepSold.contentType }, cookie });
  check("admin: the edit form saves the status",
    r.status === 303 && (await db.get("SELECT status FROM products WHERE id = $1", [soldId])).status === "محجوز", String(r.status));

  await db.q("UPDATE products SET status = $1 WHERE id = $2", ["", reservedId]);
  await db.init();
  check("migration: an empty status becomes متوفر",
    (await db.get("SELECT status FROM products WHERE id = $1", [reservedId])).status === "متوفر");

  const stockPdf = Buffer.from(await (await fetch(`http://127.0.0.1:${port}/catalog.pdf`)).arrayBuffer());
  check("catalog.pdf still builds with stock states", stockPdf.slice(0, 4).toString() === "%PDF" && stockPdf.length > 20000, String(stockPdf.length));

  await db.q("DELETE FROM products WHERE name LIKE $1", ["تلاجة %"]);

  /* ---------------- admin CRUD ---------------- */
  console.log("\nAdmin CRUD");
  const base = { name: "بوتاجاز 5 شعلة", category: "cookers", brand: "يونيفرسال", price: "13500",
    old_price: "15000", condition: "فرز تاني", description: "بوتاجاز 5 شعلة بحالة ممتازة",
    specs: "الشعلات: 5\nاللون: ستانلس", visible: "1" };

  let mp = multipart(base, { filename: "a.png", contentType: "image/png", buffer: PNG });
  r = await req(port, "POST", "/admin/products", { body: mp.body, headers: { "content-type": mp.contentType }, cookie });
  check("create product 303 to /admin", r.status === 303 && r.location === "/admin", `${r.status} ${r.location}`);

  /* a gallery through the admin form: the chosen order is the gallery order */
  const two = multipart({ ...base, name: "بوتاجاز بصورتين", model: "MOD-2" },
    [{ filename: "p1.png", contentType: "image/png", buffer: PNG },
     { filename: "p2.png", contentType: "image/png", buffer: PNG }], "photos");
  r = await req(port, "POST", "/admin/products", { body: two.body, headers: { "content-type": two.contentType }, cookie });
  const twoRow = await db.get("SELECT * FROM products WHERE name = $1", ["بوتاجاز بصورتين"]);
  check("admin: two uploaded photos are stored in order",
    !!twoRow && arr(twoRow.photos).length === 2 && twoRow.image === arr(twoRow.photos)[0], twoRow && JSON.stringify(twoRow.photos));
  check("admin: the model is saved", !!twoRow && twoRow.model === "MOD-2", twoRow && twoRow.model);
  const twoPage = await req(port, "GET", "/product/" + twoRow.id);
  check("admin: the new product page shows both photos", (twoPage.text.match(/class="cat-thumb[ "]/g) || []).length === 2, String((twoPage.text.match(/class="cat-thumb[ "]/g) || []).length));

  const dropOne = multipart({ ...base, name: "بوتاجاز بصورتين", model: "MOD-2", remove_photo: arr(twoRow.photos)[1] },
    { filename: "p3.png", contentType: "image/png", buffer: PNG }, "photos");
  await req(port, "POST", "/admin/products/" + twoRow.id, { body: dropOne.body, headers: { "content-type": dropOne.contentType }, cookie });
  const afterDrop = await db.get("SELECT * FROM products WHERE id = $1", [twoRow.id]);
  check("admin: removing one photo keeps the first and appends the new one",
    arr(afterDrop.photos).length === 2 && arr(afterDrop.photos)[0] === arr(twoRow.photos)[0] && arr(afterDrop.photos)[1] !== arr(twoRow.photos)[1],
    JSON.stringify(afterDrop.photos));
  await db.q("DELETE FROM products WHERE id = $1", [twoRow.id]);

  /* Post-redirect-get: the confirmation rides in the signed session, not in the
     URL, and it shows once. */
  const flashCookie = r.setCookie.length ? cookieFrom(r.setCookie) : cookie;
  let dash = await req(port, "GET", r.location, { cookie: flashCookie });
  check("panel shows the save confirmation", dash.status === 200 && dash.text.includes("تمت إضافة المنتج"), String(dash.status));
  const c2 = dash.setCookie.length ? cookieFrom(dash.setCookie) : cookie;
  dash = await req(port, "GET", "/admin", { cookie: c2 });
  check("confirmation is gone on the next page load", dash.status === 200 && !dash.text.includes("تمت إضافة المنتج"), String(dash.status));

  /* An edge that hands the redirect back as a method-preserving 307 makes the
     browser repeat the POST at /admin. That must render the panel, not the 404
     page that used to appear after every save. */
  dash = await req(port, "POST", "/admin", { ...form({}, cookie) });
  check("POST repeated at /admin renders the panel, not the 404 page",
    dash.status === 200 && dash.text.includes("المنتجات") && !dash.text.includes("الصفحة مش موجودة"), String(dash.status));

  /* The repeated body is a real upload: the answer must wait for it and still
     render the panel. */
  const again = multipart({ ...base, name: "مكرر" }, { filename: "d.png", contentType: "image/png", buffer: PNG });
  dash = await req(port, "POST", "/admin", { body: again.body, headers: { "content-type": again.contentType }, cookie });
  check("repeated upload POST at /admin answers the panel", dash.status === 200 && dash.text.includes("المنتجات"), String(dash.status));
  const created = await db.get("SELECT * FROM products WHERE name = $1", ["بوتاجاز 5 شعلة"]);
  check("product row created", !!created);
  check("image stored by the storage driver", created && created.image.startsWith("/uploads/"), created && created.image);
  check("uploaded file exists on disk", created && fs.existsSync(path.join(uploadsDir, path.basename(created.image))));
  const firstImage = created.image;

  r = await req(port, "GET", "/product/" + created.id);
  check("new product visible on storefront", r.status === 200 && r.text.includes("بوتاجاز 5 شعلة"));
  check("new product page uses uploaded image", r.text.includes(firstImage));

  mp = multipart({ ...base, name: "بوتاجاز 5 شعلة - معدل" }, { filename: "b.png", contentType: "image/png", buffer: PNG });
  r = await req(port, "POST", "/admin/products/" + created.id, { body: mp.body, headers: { "content-type": mp.contentType }, cookie });
  check("edit with new image 303", r.status === 303, String(r.status));
  const edited = await db.get("SELECT * FROM products WHERE id = $1", [created.id]);
  check("name updated", edited.name === "بوتاجاز 5 شعلة - معدل", edited.name);
  /* a photo added on edit joins the gallery; it never silently replaces the cover */
  check("a new photo is added to the gallery", arr(edited.photos).length === 2 && edited.image === firstImage,
    JSON.stringify(edited.photos));
  check("the cover is still on disk", fs.existsSync(path.join(uploadsDir, path.basename(firstImage))));
  const secondImage = arr(edited.photos)[1];
  check("the added photo is on disk", !!secondImage && fs.existsSync(path.join(uploadsDir, path.basename(secondImage))), secondImage);

  /* removing the cover promotes the next photo instead of leaving the product blind */
  mp = multipart({ ...base, name: "بوتاجاز 5 شعلة - معدل", remove_photo: firstImage });
  r = await req(port, "POST", "/admin/products/" + created.id, { body: mp.body, headers: { "content-type": mp.contentType }, cookie });
  const cleared = await db.get("SELECT * FROM products WHERE id = $1", [created.id]);
  check("remove_photo drops the cover and the next photo becomes it",
    r.status === 303 && arr(cleared.photos).length === 1 && cleared.image === secondImage,
    `status ${r.status} photos ${JSON.stringify(cleared.photos)}`);
  check("removed image file deleted", !fs.existsSync(path.join(uploadsDir, path.basename(firstImage))));

  r = await req(port, "POST", `/admin/products/${created.id}/toggle`, { ...form({}, cookie) });
  check("toggle 303", r.status === 303);
  check("hidden product 404s on storefront", (await req(port, "GET", "/product/" + created.id)).status === 404);
  check("hidden product gone from the catalog", !(await req(port, "GET", "/catalog?cat=cookers")).text.includes("بوتاجاز 5 شعلة - معدل"));
  await req(port, "POST", `/admin/products/${created.id}/toggle`, form({}, cookie));
  check("toggled back on", (await req(port, "GET", "/product/" + created.id)).status === 200);

  mp = multipart({ ...base, name: "" }, { filename: "c.png", contentType: "image/png", buffer: PNG });
  r = await req(port, "POST", "/admin/products", { body: mp.body, headers: { "content-type": mp.contentType }, cookie });
  check("validation: missing name 400", r.status === 400 && r.text.includes("اسم المنتج مطلوب"), String(r.status));

  mp = multipart(base);
  r = await req(port, "POST", "/admin/products", { body: mp.body, headers: { "content-type": mp.contentType }, cookie });
  check("validation: missing image 400", r.status === 400 && r.text.includes("لازم ترفع صورة"), String(r.status));

  mp = multipart(base, { filename: "x.txt", contentType: "text/plain", buffer: Buffer.from("hello") });
  r = await req(port, "POST", "/admin/products", { body: mp.body, headers: { "content-type": mp.contentType }, cookie });
  check("wrong file type rejected 400", r.status === 400 && r.text.includes("نوع الصورة مش مدعوم"), String(r.status));

  const beforeDelete = (await db.all("SELECT id FROM products")).length;
  r = await req(port, "POST", `/admin/products/${created.id}/delete`, form({}, cookie));
  check("delete 303", r.status === 303);
  check("row deleted", (await db.all("SELECT id FROM products")).length === beforeDelete - 1);
  check("product 404 after delete", (await req(port, "GET", "/product/" + created.id)).status === 404);

  /* ---------------- session survives a restart ---------------- */
  console.log("\nRestart + session");
  server.close();
  const app2 = createApp({ db, storage });
  const server2 = await listen(app2);
  const port2 = server2.address().port;
  r = await req(port2, "GET", "/admin", { cookie });
  check("admin session survives a fresh app instance", r.status === 200, String(r.status));
  r = await req(port2, "POST", "/admin/logout", form({}, cookie));
  check("logout redirects", r.status === 303 && r.location === "/admin/login");
  const clearedCookie = cookieFrom(r.setCookie);
  check("logout clears the session", (await req(port2, "GET", "/admin", { cookie: clearedCookie })).status === 303);
  server2.close();

  /* ---------------- rate limit ---------------- */
  console.log("\nRate limit");
  const app3 = createApp({ db, storage });
  const server3 = await listen(app3);
  const port3 = server3.address().port;
  let last = 0;
  for (let i = 0; i < 9; i++) last = (await req(port3, "POST", "/admin/login", form({ username: "admin", password: "nope" }))).status;
  check("9th bad login is 429", last === 429, String(last));
  server3.close();

  /* ---------------- secure cookie behaviour (production) ---------------- */
  console.log("\nProduction cookie");
  const saved = config.session.secure;
  config.session.secure = true;
  const app5 = createApp({ db, storage });
  const server5 = await listen(app5);
  const port5 = server5.address().port;
  let r5 = await req(port5, "POST", "/admin/login", { ...form({ username: "admin", password: "SmokeTest123" }), headers: { "content-type": "application/x-www-form-urlencoded", "x-forwarded-proto": "https" } });
  check("secure cookie set behind an HTTPS proxy", r5.setCookie.length === 2 && /Secure/i.test(r5.setCookie[0]), JSON.stringify(r5.setCookie));
  const r6 = await req(port5, "POST", "/admin/login", form({ username: "admin", password: "SmokeTest123" }));
  check("secure cookie not set over plain http", r6.setCookie.length === 0, JSON.stringify(r6.setCookie));
  config.session.secure = saved;
  server5.close();

  /* ---------------- Supabase Storage request shape ---------------- */
  console.log("\nSupabase Storage driver (local stub)");
  const calls = [];
  const stub = http.createServer((rq, rs) => {
    const chunks = [];
    rq.on("data", (c) => chunks.push(c));
    rq.on("end", () => {
      calls.push({ method: rq.method, url: rq.url, headers: rq.headers, body: Buffer.concat(chunks) });
      rs.writeHead(200, { "content-type": "application/json" });
      rs.end("{}");
    });
  });
  await new Promise((res) => stub.listen(0, res));
  const stubPort = stub.address().port;
  const supa = supabaseStorage({ url: `http://127.0.0.1:${stubPort}`, key: "sb_secret_test", bucket: "product-images" });

  const url = await supa.save({ buffer: PNG, mimetype: "image/png" });
  const up = calls[0];
  check("upload URL is the public object URL", url.startsWith(`http://127.0.0.1:${stubPort}/storage/v1/object/public/product-images/`), url);
  check("upload is POST to /storage/v1/object/<bucket>/<name>", up.method === "POST" && up.url.startsWith("/storage/v1/object/product-images/"), `${up.method} ${up.url}`);
  check("upload sends apikey + bearer", up.headers.apikey === "sb_secret_test" && up.headers.authorization === "Bearer sb_secret_test", JSON.stringify(up.headers));
  check("upload sends the image content-type", up.headers["content-type"] === "image/png", up.headers["content-type"]);
  check("upload sends the bytes", up.body.equals(PNG));

  await supa.remove(url);
  const del = calls[1];
  check("delete is DELETE on the bucket", del && del.method === "DELETE" && del.url === "/storage/v1/object/product-images", del && `${del.method} ${del.url}`);
  check("delete names the object", del && JSON.parse(del.body.toString()).prefixes[0] === path.basename(url), del && del.body.toString());

  await supa.remove("/uploads/not-ours.png");
  check("delete ignores non-Supabase URLs", calls.length === 2, String(calls.length));

  stub.close();

  /* ---------------- cleanup ---------------- */
  const after = fs.existsSync(uploadsDir) ? fs.readdirSync(uploadsDir) : [];
  for (const f of after) if (!before.has(f)) fs.unlinkSync(path.join(uploadsDir, f));

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("CRASH", e); process.exit(2); });
