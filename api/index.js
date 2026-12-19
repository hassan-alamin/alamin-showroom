/* ============================================================================
   Vercel entry — api/index.js
   ----------------------------------------------------------------------------
   Vercel turns every file under api/ into one serverless function. This file
   hands each request to the same Express app the Render build runs, so every
   route, view, filter, cart, WhatsApp link and admin screen is unchanged.

   Two serverless rules shape the code below:

   • boot once per instance. Vercel keeps a warm instance alive between
     requests, so the database pool, the storage driver and db.init() are built
     on the first request and reused. A cold start builds them again.
   • never cache a failed boot. If the environment is wrong the request gets a
     500 with a readable line in the log, and the next request tries again
     instead of being stuck on the old rejection.
   ========================================================================== */
const { bootFromEnv } = require("../lib/bootstrap");

let booting = null;

function boot() {
  if (!booting) {
    booting = bootFromEnv().catch((err) => {
      booting = null;
      throw err;
    });
  }
  return booting;
}

/* Start connecting while the first request is still being routed. */
boot().catch(() => {});

/* The handler returns nothing on purpose: Vercel ends the invocation when the
   response ends, which is what lets Express stream the page out normally. */
module.exports = function handler(req, res) {
  boot()
    .then(({ app }) => app(req, res))
    .catch((err) => {
      console.error("[alamin] التشغيل فشل:", err && err.message);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader("content-type", "text/plain; charset=utf-8");
        res.end(
          "الموقع مش قادر يقوم دلوقتي.\n" +
          "راجع Environment Variables على Vercel (DATABASE_URL, SUPABASE_URL, " +
          "SUPABASE_SECRET_KEY, SESSION_SECRET, ADMIN_PASSWORD) وشوف اللوجز.\n"
        );
      } else {
        res.end();
      }
    });
};
