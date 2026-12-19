/* تغيير كلمة سر الأدمن:  npm run set-password -- "كلمة السر الجديدة"
   ملاحظة: على Render الكلمة اللي في ADMIN_PASSWORD هي اللي بتتكتب مع كل تشغيل،
   فالتغيير هناك = عدّل المتغير واعمل Restart. السكربت ده للتطوير المحلي. */
const { createPgDb } = require("../db");
const { hashPassword } = require("../lib/auth");
const config = require("../config");

const pass = process.argv[2];
if (!pass || pass.length < 8) {
  console.error('اكتب كلمة سر من 8 حروف على الأقل: npm run set-password -- "كلمة السر"');
  process.exit(1);
}

(async () => {
  const db = createPgDb();
  try {
    const admin = await db.get("SELECT id FROM admins WHERE username = $1", [config.admin.username]);
    if (!admin) {
      await db.q("INSERT INTO admins (username, password_hash) VALUES ($1, $2)",
        [config.admin.username, hashPassword(pass)]);
      console.log("تم إنشاء حساب الأدمن:", config.admin.username);
    } else {
      await db.q("UPDATE admins SET password_hash = $2 WHERE id = $1", [admin.id, hashPassword(pass)]);
      console.log("تم تغيير كلمة السر لـ:", config.admin.username);
    }
  } finally {
    if (db.pool) await db.pool.end();
  }
})().catch((err) => {
  console.error("فشل:", err.message);
  process.exit(1);
});
