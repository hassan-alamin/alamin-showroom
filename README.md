# الآمين للأجهزة الكهربائية — الموقع + لوحة التحكم

متجر عربي (RTL) موبايل-أول + لوحة تحكم للأدمن. المنتجات في قاعدة بيانات Postgres، والصور
في Supabase Storage، والأدمن بيضيف ويعدّل ويحذف ويخفي المنتجات من المتصفح.
الطلب بيتم على واتساب (مفيش دفع أونلاين).

## التشغيل

```bash
npm install
cp .env.example .env      # املأ القيم
npm start                 # http://localhost:3000
```

- المتجر: `http://localhost:3000`
- لوحة التحكم: `http://localhost:3000/admin`

من غير `DATABASE_URL` التطبيق مش بيشتغل. وفي التطوير المحلي، لو `SUPABASE_URL` مش موجود،
الصور بتتخزن في `public/uploads/` بدل Supabase.

## متغيرات البيئة

| المتغير | إلزامي | إيه هو |
|---|---|---|
| `DATABASE_URL` | أيوه | Connection string من Supabase — **Session pooler** (بورت 5432) على Render، و**Transaction pooler** (بورت 6543) على Vercel |
| `SUPABASE_URL` | في الإنتاج | `https://xxxx.supabase.co` |
| `SUPABASE_SECRET_KEY` | في الإنتاج | المفتاح السري `sb_secret_…` (أو `service_role` القديم) |
| `SUPABASE_BUCKET` | لا | اسم الـ bucket، الافتراضي `product-images` |
| `SESSION_SECRET` | في الإنتاج | نص عشوائي طويل بيوقّع كوكي الأدمن |
| `ADMIN_USER` | لا | الافتراضي `admin` |
| `ADMIN_PASSWORD` | في الإنتاج | كلمة سر الأدمن (٨ حروف على الأقل) |
| `NODE_ENV` | لا | `production` على Render وVercel |
| `PORT` | لا | Render بيحدده لوحده |

`ADMIN_PASSWORD` بيتكتب في قاعدة البيانات مع كل تشغيل، فتغييره = عدّل المتغير واعمل Restart.

## فين أعدّل بيانات المعرض

كل حاجة عن المعرض في ملف واحد: **`config.js`**

- الاسم والشعار (name / nameFull / tagline)
- رقم الواتساب، الفروع والعناوين والأرقام
- مواعيد العمل، ملاحظة الشحن (إسكندرية فقط)
- الأقسام، حالات الجهاز (جديد / فرز أول / فرز تاني / كسر زيرو)
- شريط العروض في الرئيسية
- نص سياسة الاسترجاع

المنتجات نفسها مش في الكود — بتتدار من لوحة التحكم.

## الصور

- صور المنتجات المرفوعة → Supabase Storage، bucket اسمه `product-images` (لازم يكون **Public**)
- الصور الافتراضية للمنتجات التجريبية في `public/img/`
- شعار المعرض: `public/img/logo.jpg` (والأيقونة `favicon.png` / `apple-touch-icon.png`)

## قاعدة البيانات

Postgres على Supabase. `schema.sql` فيه الجداول (`products`, `admins`) والتطبيق بينفّذه مع كل
تشغيل، فأول تشغيل بينشئ الجداول ويحط الأدمن و3 منتجات تجريبية (امسحهم من اللوحة).

نسخة احتياطية: Supabase Free مفيهاش باك أب تلقائي. خد نسخة من Dashboard → Database → Backups
أو من `pg_dump` بالـ connection string، ومعاها الصور من Storage.

## النشر

- **Render + Supabase** (سيرفر عادي): الدليل الكامل في **`DEPLOY-RUNBOOK.md`**، و`render.yaml`
  فيه نفس الإعدادات لو هتستخدم Blueprint.
- **Vercel** (serverless، من غير كارت): الدليل في **`DEPLOY-VERCEL.md`**. نفس الكود، بس
  الدخول من `api/index.js` و`vercel.json`.

الاتنين بيقروا نفس `config.js` و`app.js` ونفس متغيرات البيئة.

## الاختبارات

```bash
npm i --no-save @electric-sql/pglite   # Postgres حقيقي بالـ WASM، للتست بس
npm run smoke                          # المتجر + اللوحة + الرفع
npm run smoke:vercel                   # دخول api/index.js نفسه بإعدادات Vercel
```

## ملاحظات تقنية

- Express + `pg` (Postgres) + `cookie-session` (جلسة موقّعة في كوكي، فمش بتضيع مع إعادة التشغيل) + `multer` (ذاكرة) → Supabase Storage.
- مفيش native modules، فالبيلد على Render سريع ومش محتاج أدوات كومبايل.
- **نقطتين تشغيل لنفس التطبيق**: `server.js` لسيرفر عادي (Render)، و`api/index.js` لـ Vercel
  (serverless function). الاتنين بينادوا `lib/bootstrap.js` اللي بيجهّز الداتابيز والتخزين والتطبيق.
- على Vercel: اتصال واحد بقاعدة البيانات لكل نسخة (`PG_POOL_MAX=1`)، وسقف الصورة 4 ميجا
  (`UPLOAD_MAX_MB`)، والـ cold start بيجهّز الجداول مرة واحدة لكل نسخة.
- مفيش دفع أونلاين ولا حسابات للزباين: السلة في المتصفح (localStorage) والطلب على واتساب.
- كل النصوص اللي جاية من الأدمن بتتعمل لها escape قبل العرض.
- كل الاستعلامات parameterized (مفيش string concatenation للقيم).
