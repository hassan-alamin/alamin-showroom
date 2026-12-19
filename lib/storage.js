/* ============================================================================
   تخزين صور المنتجات
   ----------------------------------------------------------------------------
   Two drivers behind one interface:

   • supabase — uploads the bytes to Supabase Storage with the project's secret
                key and returns the public URL (what the DB stores).
   • local    — writes to public/uploads, for development only.

   Same interface as the old removeUploadedFile(): save(file) / remove(url).
   ========================================================================== */
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const config = require("../config");

const EXT = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp" };
const newName = (mimetype) =>
  Date.now() + "-" + crypto.randomBytes(4).toString("hex") + (EXT[mimetype] || ".jpg");

/* ---------------- Supabase Storage (production) ---------------- */
function supabaseStorage({ url, key, bucket }) {
  const base = String(url).replace(/\/+$/, "");
  const auth = { apikey: key, Authorization: `Bearer ${key}` };
  const publicPrefix = `${base}/storage/v1/object/public/${bucket}/`;

  return {
    driver: "supabase",
    bucket,

    async save(file) {
      const name = newName(file.mimetype);
      const res = await fetch(`${base}/storage/v1/object/${bucket}/${name}`, {
        method: "POST",
        headers: {
          ...auth,
          "Content-Type": file.mimetype,
          "Cache-Control": "public, max-age=31536000",
          "x-upsert": "false"
        },
        body: file.buffer
      });
      if (!res.ok) {
        const body = (await res.text().catch(() => "")).slice(0, 200);
        throw new Error(`رفع الصورة على Supabase فشل (${res.status}). ${body}`);
      }
      return publicPrefix + name;
    },

    async remove(imageUrl) {
      if (!imageUrl || !String(imageUrl).startsWith(publicPrefix)) return;
      const name = String(imageUrl).slice(publicPrefix.length);
      try {
        await fetch(`${base}/storage/v1/object/${bucket}`, {
          method: "DELETE",
          headers: { ...auth, "Content-Type": "application/json" },
          body: JSON.stringify({ prefixes: [name] })
        });
      } catch (e) {
        console.error("[storage] مسح الصورة فشل (مش مشكلة، الصورة بقت يتيمة):", e.message);
      }
    }
  };
}

/* ---------------- local disk (development only) ---------------- */
function localStorage({ dir }) {
  const uploadDir = path.join(__dirname, "..", dir);
  fs.mkdirSync(uploadDir, { recursive: true });

  return {
    driver: "local",

    async save(file) {
      const name = newName(file.mimetype);
      await fs.promises.writeFile(path.join(uploadDir, name), file.buffer);
      return "/uploads/" + name;
    },

    async remove(imageUrl) {
      if (!imageUrl || !String(imageUrl).startsWith("/uploads/")) return;
      await fs.promises.unlink(path.join(uploadDir, path.basename(imageUrl))).catch(() => {});
    }
  };
}

/* ---------------- pick the driver from the environment ---------------- */
function createStorage(env = process.env) {
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = env.SUPABASE_BUCKET || config.storage.bucket;

  if (url && key) return supabaseStorage({ url, key, bucket });

  if (config.isProd || config.isServerless) {
    throw new Error(
      "SUPABASE_URL و SUPABASE_SECRET_KEY مش موجودين. الصور مش هتتخزن — على Render الملفات بتتمسح مع كل تشغيل، وعلى Vercel القرص للقراءة فقط."
    );
  }
  console.log("[storage] تطوير محلي: الصور بتتخزن في", config.uploads.dir);
  return localStorage({ dir: config.uploads.dir });
}

module.exports = { createStorage, supabaseStorage, localStorage };
