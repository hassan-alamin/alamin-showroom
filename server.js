/* ============================================================================
   نقطة التشغيل — server.js
   ----------------------------------------------------------------------------
   Reads the environment, prepares Postgres + image storage, then starts the app.
   Any missing or wrong variable stops the boot with a clear message in the log.
   ========================================================================== */
const config = require("./config");
const { createPgDb } = require("./db");
const { createStorage } = require("./lib/storage");
const createApp = require("./app");

(async () => {
  const db = createPgDb();
  await db.init();

  const storage = createStorage();
  const app = createApp({ db, storage });

  app.listen(config.port, () => {
    console.log(`[alamin] شغال على http://localhost:${config.port}`);
    console.log(`[alamin] لوحة التحكم: http://localhost:${config.port}/admin  (المستخدم: ${config.admin.username})`);
    console.log(`[alamin] الصور: ${storage.driver === "supabase" ? "Supabase Storage (" + storage.bucket + ")" : "ملفات محلية"}`);
  });
})().catch((err) => {
  console.error("[alamin] التشغيل فشل:", err.message);
  process.exit(1);
});
