/* ============================================================================
   اختبار نقطة تشغيل Vercel — test/vercel-entry.js
   ----------------------------------------------------------------------------
   Boots api/index.js exactly the way Vercel does — a bare http server handing
   every request to the exported handler, with NODE_ENV=production and VERCEL=1
   — and runs the real Express app against a real Postgres (PGlite, WASM) and a
   local stand-in for Supabase Storage.

   What it proves locally:
     • the serverless entry boots, answers, and boots only once per instance
     • pages, filters, product pages, cart and the WhatsApp links still render
     • static files are served (the express.static fallback inside the function)
     • the admin login sets a Secure cookie behind x-forwarded-proto: https
     • an image upload goes through the function to the storage driver
     • the Vercel upload cap (4MB) is applied

   Not proven here: Vercel's own routing, its 4.5MB edge limit, cold starts,
   region latency. Those only show up on a real deployment.

   Run: npm i --no-save @electric-sql/pglite && node test/vercel-entry.js
   ========================================================================== */
const path = require("path");
const http = require("http");
const { PGlite } = require("@electric-sql/pglite");

const APP = path.join(__dirname, "..");

/* ---------------- environment, as Vercel would set it ---------------- */
process.env.NODE_ENV = "production";
process.env.VERCEL = "1";
process.env.ADMIN_PASSWORD = "VercelTest123";
process.env.ADMIN_USER = "admin";
process.env.SESSION_SECRET = "vercel-entry-test-secret";
process.env.SUPABASE_SECRET_KEY = "sb_secret_test";
process.env.SUPABASE_BUCKET = "product-images";

let pass = 0, fail = 0;
const check = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ok   " + name); }
  else { fail++; console.log("  FAIL " + name + (extra ? "  → " + extra : "")); }
};

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
  "base64"
);

function multipart(fields, file) {
  const boundary = "----vercel" + Math.random().toString(16).slice(2);
  const parts = [];
  for (const [k, v] of Object.entries(fields)) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
  }
  if (file) {
    parts.push(Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="${file.filename}"\r\n` +
      `Content-Type: ${file.contentType}\r\n\r\n`));
    parts.push(file.buffer);
    parts.push(Buffer.from("\r\n"));
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  return { body: Buffer.concat(parts), contentType: `multipart/form-data; boundary=${boundary}` };
}

async function req(port, method, url, { body, headers = {}, cookie } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = cookie;
  // Every request on Vercel arrives over https and carries this header.
  if (!h["x-forwarded-proto"]) h["x-forwarded-proto"] = "https";
  const res = await fetch(`http://127.0.0.1:${port}${url}`, { method, body, headers: h, redirect: "manual" });
  const text = await res.text();
  return { status: res.status, text, headers: res.headers, location: res.headers.get("location"), setCookie: res.headers.getSetCookie() };
}
const form = (fields, cookie) => ({
  body: new URLSearchParams(fields).toString(),
  headers: { "content-type": "application/x-www-form-urlencoded" },
  cookie
});
const cookieFrom = (setCookies) => setCookies.map((c) => c.split(";")[0]).join("; ");

(async () => {
  /* ---------------- stand-in for Supabase Storage ---------------- */
  const storageCalls = [];
  const stub = http.createServer((rq, rs) => {
    const chunks = [];
    rq.on("data", (c) => chunks.push(c));
    rq.on("end", () => {
      storageCalls.push({ method: rq.method, url: rq.url, headers: rq.headers, body: Buffer.concat(chunks) });
      rs.writeHead(200, { "content-type": "application/json" });
      rs.end("{}");
    });
  });
  await new Promise((r) => stub.listen(0, r));
  process.env.SUPABASE_URL = `http://127.0.0.1:${stub.address().port}`;

  /* ---------------- real Postgres, no server (PGlite) ---------------- */
  const pglite = await PGlite.create();
  const exec = async (sql, params = []) => {
    if (!params.length && (sql.match(/;/g) || []).length > 1) { await pglite.exec(sql); return { rows: [] }; }
    return pglite.query(sql, params);
  };

  /* api/index.js asks ./db for createPgDb(); hand it the PGlite-backed one. */
  const dbPath = require.resolve(path.join(APP, "db.js"));
  const realDb = require(dbPath);
  let initCalls = 0;
  let createCalls = 0;
  const realCreateDb = realDb.createDb;
  const pgliteDb = realCreateDb(exec);
  const wrappedInit = pgliteDb.init;
  pgliteDb.init = async (...a) => { initCalls++; return wrappedInit(...a); };
  require.cache[dbPath].exports = {
    ...realDb,
    createPgDb: () => { createCalls++; pgliteDb.normalizeProduct = realDb.normalizeProduct; return pgliteDb; }
  };

  /* ---------------- boot the way Vercel does ---------------- */
  const handler = require(path.join(APP, "api", "index.js"));
  const server = http.createServer(handler);
  await new Promise((r) => server.listen(0, r));
  const port = server.address().port;

  /* Three requests at once against a cold instance: all must wait for the same
     boot, and the database must be prepared once, not three times. */
  const first = await Promise.all([
    req(port, "GET", "/healthz"),
    req(port, "GET", "/"),
    req(port, "GET", "/catalog")
  ]);
  check("cold instance answers /healthz", first[0].status === 200 && first[0].text.trim() === "ok", String(first[0].status));
  check("cold instance answers / (into the catalog) and /catalog",
    first[1].status === 301 && first[1].location === "/catalog" && first[2].status === 200,
    `${first[1].status} ${first[2].status}`);
  check("db.init() ran exactly once for the instance", initCalls === 1, String(initCalls));

  const config = require(path.join(APP, "config.js"));
  check("serverless mode detected", config.isServerless === true && config.isProd === true);
  check("upload cap is 4MB on Vercel", config.uploads.maxSizeMB === 4, String(config.uploads.maxSizeMB));
  check("session cookie is Secure in production", config.session.secure === true);

  /* ---------------- الكتالوج هو الموقع ---------------- */
  console.log("\nStorefront retired");
  let r = await req(port, "GET", "/");
  check("GET / redirects to /catalog", r.status === 301 && r.location === "/catalog", `${r.status} ${r.location}`);
  check("GET /products redirects to /catalog",
    (await req(port, "GET", "/products")).location === "/catalog");
  check("a category link lands on that category",
    (await req(port, "GET", "/products?cat=washers")).location === "/catalog?cat=washers");

  r = await req(port, "GET", "/catalog?cat=washers");
  check("the catalog opens one category on its own", r.status === 200 && r.text.includes("غسالة أوتوماتيك") && !r.text.includes("تكييف سبليت"));

  r = await req(port, "GET", "/catalog");
  check("catalog shows the shop name", r.text.includes("الآمين للأجهزة الكهربائية"));
  check("catalog links the logo", r.text.includes("/img/logo-512.png"));

  r = await req(port, "GET", "/product/1");
  check("product page 200", r.status === 200);
  check("product page keeps the WhatsApp order link", r.text.includes("wa.me/201009332271"));
  check("product 404 for unknown id", (await req(port, "GET", "/product/9999")).status === 404);

  for (const p of ["/cart", "/about", "/faq", "/contact", "/returns"]) {
    const rr = await req(port, "GET", p);
    check(`GET ${p} redirects to /catalog`, rr.status === 301 && rr.location === "/catalog", `${rr.status} ${rr.location}`);
  }
  check("unknown route 404", (await req(port, "GET", "/nope")).status === 404);

  /* ---------------- static files inside the function ---------------- */
  console.log("\nStatic assets (function fallback)");
  r = await req(port, "GET", "/css/style.css");
  check("/css/style.css 200", r.status === 200, String(r.status));
  check("stylesheet content-type", /text\/css/.test(r.headers.get("content-type") || ""), r.headers.get("content-type"));
  check("stylesheet has cache-control", !!r.headers.get("cache-control"), String(r.headers.get("cache-control")));
  r = await req(port, "GET", "/img/logo.jpg");
  check("/img/logo.jpg 200", r.status === 200, String(r.status));
  check("/css/catalog.css 200", (await req(port, "GET", "/css/catalog.css")).status === 200);

  /* ---------------- admin ---------------- */
  console.log("\nAdmin");
  r = await req(port, "GET", "/admin");
  check("logged-out /admin redirects to login", r.status === 303 && r.location === "/admin/login", `${r.status} ${r.location}`);

  r = await req(port, "POST", "/admin/login", form({}));
  check("empty login form shows the form, not an error", r.status === 200 && r.text.includes("دخول"), String(r.status));

  r = await req(port, "POST", "/admin/login", form({ username: "admin", password: "wrong" }));
  check("wrong password 401", r.status === 401, String(r.status));

  r = await req(port, "POST", "/admin/login", form({ username: "admin", password: "VercelTest123" }));
  check("correct password redirects", r.status === 303 && r.location === "/admin", `${r.status} ${r.location}`);
  const cookie = cookieFrom(r.setCookie);
  check("cookie is Secure + HttpOnly over https", r.setCookie.length === 2 && /Secure/i.test(r.setCookie[0]) && /HttpOnly/i.test(r.setCookie[0]), JSON.stringify(r.setCookie));

  r = await req(port, "GET", "/admin", { cookie });
  check("admin list 200 with cookie", r.status === 200, String(r.status));
  check("admin list shows products", r.text.includes("تلاجة 14 قدم"));

  /* ---------------- upload → storage driver ---------------- */
  console.log("\nUpload through the function");
  const base = { name: "بوتاجاز 5 شعلة", category: "cookers", brand: "يونيفرسال", price: "13500",
    old_price: "15000", condition: "فرز تاني", description: "بوتاجاز 5 شعلة", specs: "الشعلات: 5", visible: "1" };
  let mp = multipart(base, { filename: "a.png", contentType: "image/png", buffer: PNG });
  r = await req(port, "POST", "/admin/products", { body: mp.body, headers: { "content-type": mp.contentType }, cookie });
  check("create product 303 to /admin", r.status === 303 && r.location === "/admin", `${r.status} ${r.location}`);

  /* The confirmation comes from the session, once. */
  const flashCookie = r.setCookie.length ? cookieFrom(r.setCookie) : cookie;
  let dash = await req(port, "GET", r.location, { cookie: flashCookie });
  check("panel shows the save confirmation", dash.status === 200 && dash.text.includes("تمت إضافة المنتج"), String(dash.status));
  const c2 = dash.setCookie.length ? cookieFrom(dash.setCookie) : cookie;
  dash = await req(port, "GET", "/admin", { cookie: c2 });
  check("confirmation is gone on the next page load", dash.status === 200 && !dash.text.includes("تمت إضافة المنتج"), String(dash.status));

  /* Vercel answers the app's redirect as a 307, so the browser repeats the POST
     at /admin. That has to render the panel, not the 404 page. */
  dash = await req(port, "POST", "/admin", { ...form({}, cookie) });
  check("POST repeated at /admin renders the panel, not the 404 page",
    dash.status === 200 && dash.text.includes("المنتجات") && !dash.text.includes("الصفحة مش موجودة"), String(dash.status));

  /* The repeated body is a real upload: the answer must wait for it and still
     render the panel. */
  const again = multipart({ ...base, name: "مكرر" }, { filename: "d.png", contentType: "image/png", buffer: PNG });
  dash = await req(port, "POST", "/admin", { body: again.body, headers: { "content-type": again.contentType }, cookie });
  check("repeated upload POST at /admin answers the panel", dash.status === 200 && dash.text.includes("المنتجات"), String(dash.status));
  const created = await pgliteDb.get("SELECT * FROM products WHERE name = $1", ["بوتاجاز 5 شعلة"]);
  check("row created", !!created);
  check("image stored through Supabase driver", !!created && created.image.startsWith(`${process.env.SUPABASE_URL}/storage/v1/object/public/product-images/`), created && created.image);
  check("upload reached the storage endpoint", storageCalls.length === 1 && storageCalls[0].method === "POST", JSON.stringify(storageCalls.map((c) => c.method + " " + c.url)));

  r = await req(port, "GET", "/product/" + created.id);
  check("new product live on the catalog product page", r.status === 200 && r.text.includes("بوتاجاز 5 شعلة"));

  /* Over the 4MB serverless cap: multer must reject it, not hang. */
  const big = Buffer.alloc(4.2 * 1024 * 1024, 1);
  mp = multipart({ ...base, name: "صورة كبيرة" }, { filename: "big.png", contentType: "image/png", buffer: big });
  r = await req(port, "POST", "/admin/products", { body: mp.body, headers: { "content-type": mp.contentType }, cookie });
  check("over-4MB upload rejected with 400", r.status === 400, String(r.status));

  r = await req(port, "POST", `/admin/products/${created.id}/delete`, form({}, cookie));
  check("delete 303", r.status === 303);

  /* ---------------- warm instance keeps its boot ---------------- */
  console.log("\nWarm instance");
  for (let i = 0; i < 5; i++) await req(port, "GET", "/healthz");
  check("still one boot after many requests", initCalls === 1, String(initCalls));

  /* ---------------- two instances booting at once ---------------- */
  console.log("\nConcurrent cold boots");
  await Promise.all([pgliteDb.init(), pgliteDb.init(), pgliteDb.init()]);
  const counts = await pgliteDb.get(
    "SELECT (SELECT count(*)::int FROM products) AS products," +
    " (SELECT count(*)::int FROM admins) AS admins," +
    " (SELECT count(*)::int FROM app_meta) AS meta"
  );
  check("repeated/concurrent boots keep one admin, one marker, no duplicate seed",
    counts.admins === 1 && counts.meta === 1 && counts.products === 3, JSON.stringify(counts));
  check("the handler built the app once for the whole instance", createCalls === 1, String(createCalls));

  server.close();
  stub.close();

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error("CRASH", e); process.exit(2); });
