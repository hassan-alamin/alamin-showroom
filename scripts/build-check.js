/* ============================================================================
   خطوة البناء على Vercel — scripts/build-check.js
   ----------------------------------------------------------------------------
   Vercel needs a build command. The site has no compile step: the pages are
   rendered by Express and public/ is uploaded as-is. This script exists so the
   build fails loudly if a static asset went missing, instead of shipping a
   site with no CSS.

   It deliberately does NOT load config.js: the build runs before every
   environment variable is guaranteed to be in place, and config.js refuses to
   load in production without ADMIN_PASSWORD and SESSION_SECRET.
   ========================================================================== */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const REQUIRED = [
  "public/css/style.css",
  "public/css/admin.css",
  "public/js/cart.js",
  "public/img/logo.jpg",
  "public/img/no-image.svg",
  "views/pages.js",
  "views/catalog.js",
  "lib/render.js",
  "lib/catalog-pdf.js",
  "lib/pdf-text.js",
  "public/css/catalog.css",
  "public/fonts/Cairo-Regular.ttf",
  "public/fonts/Cairo-Bold.ttf",
  "public/fonts/Cairo-Black.ttf",
  "schema.sql",
  "api/index.js"
];

const missing = REQUIRED.filter((f) => !fs.existsSync(path.join(ROOT, f)));
if (missing.length) {
  console.error("[build] ملفات ناقصة: " + missing.join(", "));
  process.exit(1);
}

const imgCount = fs.readdirSync(path.join(ROOT, "public/img")).length;
console.log(`[build] مفيش خطوة بناء — الصفحات بتترندر من Express، و public/ بتترفع زي ما هي.`);
console.log(`[build] public/img: ${imgCount} ملف، api/index.js موجود. تمام.`);
