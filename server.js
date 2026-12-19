/* ============================================================================
   نقطة التشغيل — server.js
   ----------------------------------------------------------------------------
   The long-running server, for Render or a local machine:

     npm start        (Render: start command "npm start", health check /healthz)

   Vercel does not use this file — it uses api/index.js, which boots the very
   same app through lib/bootstrap.js.
   ========================================================================== */
const config = require("./config");
const { bootFromEnv } = require("./lib/bootstrap");

(async () => {
  const { app, db, storage } = await bootFromEnv();

  const server = app.listen(config.port, () => {
    console.log(`[alamin] شغال على http://localhost:${config.port}`);
    console.log(`[alamin] لوحة التحكم: http://localhost:${config.port}/admin  (المستخدم: ${config.admin.username})`);
    console.log(`[alamin] الصور: ${storage.driver === "supabase" ? "Supabase Storage (" + storage.bucket + ")" : "ملفات محلية"}`);
  });

  /* Render sends SIGTERM on a redeploy: close the listener, then the pool. */
  const shutdown = () => {
    server.close(() => {
      if (db.pool) db.pool.end().finally(() => process.exit(0));
      else process.exit(0);
    });
    setTimeout(() => process.exit(0), 8_000).unref();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
})().catch((err) => {
  console.error("[alamin] التشغيل فشل:", err.message);
  process.exit(1);
});
