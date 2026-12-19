/* ============================================================================
   التشغيل المشترك — lib/bootstrap.js
   ----------------------------------------------------------------------------
   One place that turns the environment into a ready app, so the long-running
   server (server.js, for Render or a local machine) and the Vercel serverless
   entry (api/index.js) boot exactly the same way.

   createFromEnv()  → { app, db, storage } without touching the database
   bootFromEnv()    → same, after db.init() (schema + admin + first-run seed)
   ========================================================================== */
const { createPgDb } = require("../db");
const { createStorage } = require("./storage");
const createApp = require("../app");

function createFromEnv() {
  const db = createPgDb();
  const storage = createStorage();
  const app = createApp({ db, storage });
  return { app, db, storage };
}

async function bootFromEnv() {
  const started = Date.now();
  const { app, db, storage } = createFromEnv();
  await db.init();
  console.log(`[alamin] جاهز في ${Date.now() - started}ms — الصور: ${storage.driver}`);
  return { app, db, storage };
}

module.exports = { createFromEnv, bootFromEnv };
