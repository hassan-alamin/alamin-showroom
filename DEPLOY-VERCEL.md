# النشر على Vercel (خطة Hobby — ببلاش، من غير كارت)

الدليل ده لنشر نفس المتجر على **Vercel** بدل Render. الكود واحد، والفروق بس في طريقة
التشغيل: Vercel بيشغّل Express جوه **serverless function** واحدة (`api/index.js`)، والملفات
الثابتة (`public/`) بتتقدم من شبكة Vercel نفسها.

ليه Vercel؟ لأنه بيسجّل الدخول بحساب GitHub ومن غير كارت. Render بيطلب كارت حتى على الخطة
المجانية (تأكيد دولار بيترجع)، وده اللي وقّفنا.

---

## 1. المطلوب قبل ما تبدأ

- الريبو على GitHub: `hassan-alamin/alamin-showroom` والفرع اللي فيه الكود ده (main).
- حساب Vercel. التسجيل بـ **Continue with GitHub** بنفس حساب GitHub بتاع الريبو — مفيش كارت
  ومفيش تفعيل إيميل.
- Supabase project شغال + bucket `product-images` (Public).

## 2. متغيرات البيئة — القيم بالحرف

Vercel → Project → Settings → Environment Variables. حطهم على **Production** (واختياري
Preview لو عايز تجرب قبل ما تنشر).

| المتغير | القيمة |
|---|---|
| `NODE_ENV` | `production` |
| `SUPABASE_URL` | `https://nvvvceiwapligvzdijmw.supabase.co` |
| `SUPABASE_BUCKET` | `product-images` |
| `ADMIN_USER` | `admin` |
| `DATABASE_URL` | `postgresql://postgres.nvvvceiwapligvzdijmw:<DB-PASSWORD>@aws-0-eu-west-1.pooler.supabase.com:6543/postgres` |
| `SUPABASE_SECRET_KEY` | المفتاح السري `sb_secret_…` من Supabase → Settings → API Keys |
| `SESSION_SECRET` | نص عشوائي طويل (شوف تحت) |
| `ADMIN_PASSWORD` | كلمة سر الأدمن (٨ حروف على الأقل) |

- **DATABASE_URL**: البورت **6543** (Transaction pooler) مش 5432. نفس الهوست، نفس المستخدم
  (`postgres.nvvvceiwapligvzdijmw`)، والباسورد هو باسورد قاعدة البيانات. تقدر تنسخها من
  Supabase → Connect → **Transaction pooler**. لو حطيت 5432 (Session pooler) الموقع هيفضل
  شغال، بس عدد الاتصالات المتزامنة هيبقى محدود بحوالي 15.
- **SESSION_SECRET**: لو مش موجود، اعمل واحد بأمر واحد:
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- **ADMIN_PASSWORD** و **SUPABASE_SECRET_KEY**: نفس القيم اللي اتولدت واتحطت في Vault وقت
  إعداد Render — مش محتاج تعمل غيرهم. تغيير `ADMIN_PASSWORD` بعد كده = عدّل المتغير واعمل
  Redeploy، والكلمة الجديدة بتتكتب في قاعدة البيانات أول ما الموقع يقوم.

## 3. الخطوات

1. **ارفع الكود**: لازم الفرع اللي فيه `api/index.js` و`vercel.json` يكون على GitHub `main`.
2. **vercel.com** → **Sign up / Log in** → **Continue with GitHub** → اسمح لـ Vercel.
3. **Add New… → Project** → اختار ريبو `alamin-showroom` → **Import**.
4. في شاشة الإعداد:
   - **Framework Preset**: `Other` (بيتحدد لوحده من `vercel.json`).
   - **Root Directory**: `./`
   - **Build Command**: `npm run build` (جاي من `vercel.json`)
   - **Output Directory**: `public` (جاي من `vercel.json`)
   - **Install Command**: `npm install`
   - متلمسش حاجة تانية.
5. افتح **Environment Variables** والصق الثمانية من الجدول فوق.
6. **Deploy**. أول بناء بياخد دقيقة تقريبًا (npm install بس، مفيش كومبايل).
7. لما يخلص هيديك دومين زي `https://alamin-showroom.vercel.app`.

## 4. التأكد إن كل حاجة شغالة

بعد ما يقول **Ready**، افتح بالترتيب:

1. `https://<الدومين>/healthz` → لازم يرد `ok` (ده مش بيسأل قاعدة البيانات).
2. `https://<الدومين>/` → لازم يحوّل على `/catalog` (المتجر القديم اتشال، والرئيسية بقت
   تحويل دايم). لو الصفحة طلعت من غير تنسيق، `public/` مش مرفوعة صح — راجع
   `outputDirectory`.
3. `https://<الدومين>/products?cat=washers` → تحويل على `/catalog?cat=washers`.
4. `https://<الدومين>/product/1` → صفحة منتج بشكل الكتالوج + زرار واتساب.
5. `https://<الدومين>/catalog` → الكتالوج، وبعدين زرار **«نزّل PDF»** أو
   `https://<الدومين>/catalog.pdf` → لازم ينزّل PDF صفحاته عربي سليم. لو رجع 500، شوف
   الـ Logs: غالبًا خطوط `public/fonts/` مش مرفوعة (اتأكد إن `includeFiles` في `vercel.json`
   لسه `public/**`).
6. `https://<الدومين>/admin` → تسجيل دخول بـ `ADMIN_USER` / `ADMIN_PASSWORD`، وبعدين جرّب
   ترفع صورة لمنتج — دي اللي بتتأكد إن Supabase Storage شغال.

لو `/` رجّع 500: افتح Vercel → Project → **Logs**، والسطر `[alamin] التشغيل فشل:` بيقول
المتغير الناقص أو الغلط بالاسم.

## 5. اللي بيتغير على Vercel (يخص المستخدم)

- **حجم الصورة الأقصى 4 ميجا** بدل 6. Vercel بيرفض أي request جسمه أكبر من 4.5 ميجا قبل ما
  يوصل للتطبيق. تقدر ترفع السقف بمتغير `UPLOAD_MAX_MB` بس مش هيعدي حد Vercel نفسه. الأفضل
  تصغّر الصور قبل الرفع.
- **مفيش قرص محلي**: الصور بتروح Supabase Storage (زي ما هي أصلًا)، ومفيش أي ملف بيتكتب على
  السيرفر.
- **Cold start**: أول زيارة بعد فترة سكون بتاخد حوالي ثانية-ثانيتين زيادة (اتصال الداتابيز +
  تجهيز الجداول). بعدها عادي.
- **اتصال واحد بقاعدة البيانات لكل نسخة**: `PG_POOL_MAX=1` افتراضيًا على Vercel، وده مقصود
  عشان ما نستهلكش اتصالات Supabase. لو الزحمة بقت عالية، استخدم Transaction pooler (6543).
- **حد محاولات الدخول**: عدّاد محاولات كلمة السر بقى لكل نسخة على حدة، فمعناها إن ٨ محاولات
  غلط من نفس الـ IP ممكن تتوزع على أكتر من نسخة. مش مشكلة عملية، بس مش زي سيرفر واحد.
- **خطة Hobby**: ببلاش وبدون كارت، لكن شروط Vercel بتقول إنها للمشاريع غير التجارية. معرض
  بيبيع بجد تقنيًا محتاج Pro (٢٠ دولار/شهر). عمليًا المواقع الصغيرة بتفضل شغالة، بس ده
  اللي في الشروط.

## 6. مشاكل شائعة

| اللي بيحصل | السبب والعلاج |
|---|---|
| الصفحة طلعت من غير تنسيق (CSS مش موجود) | `outputDirectory` مش `public`. راجع Vercel → Settings → Build & Development → Output Directory. |
| `/` رجّع 500 | Vercel → Project → Logs، والسطر `[alamin] التشغيل فشل:` بيقول المتغير الناقص. |
| `DATABASE_URL` بيقول `password authentication failed` | الباسورد فيه حروف خاصة ومش متشفّر في الـ URL (`@` يبقى `%40`، `#` يبقى `%23`). أو الباسورد اتغير من Supabase. |
| `too many clients already` / اتصالات قاعدة البيانات خلصت | اتأكد إن البورت **6543** (Transaction pooler)، وإن `PG_POOL_MAX` مش أكبر من 1. |
| رفع صورة 413 أو 400 | الصورة أكبر من 4 ميجا. صغّرها أو ارفع `UPLOAD_MAX_MB` (بس مش هيعدي 4.5 ميجا). |
| الرفع شغال بس الصورة مش ظاهرة | الـ bucket `product-images` لازم يكون **Public** في Supabase. |
| تسجيل الدخول بيرجع لنفس الصفحة | `SESSION_SECRET` مش متحط أو بيتغير مع كل deploy. ثبّته. |
| الدومين شغال بس بطيء أول مرة | Cold start. عادي. |
| `/catalog.pdf` بطيء شوية أول مرة | الـ PDF بيتولّد مع كل طلب (عشان ما يكونش قديم) وبياخد ٢-٤ ثواني مع الصور. أول طلب بعد سكون بياخد كمان ثانية cold start. لو زاد عن `maxDuration` (30 ثانية) قلّل عدد المنتجات في صفحة الكتالوج. |
| `/catalog.pdf` رجع 500 | خطوط `public/fonts/` مش موجودة على السيرفر، أو `pdfkit` مش متثبت. راجع `includeFiles` في `vercel.json` وإن الـ deploy نزل بعد إضافة `pdfkit`. |
| الـ deploy رفض بسبب `regions` | امسح سطر `"regions": ["dub1"]` من `vercel.json` وأعد النشر (الموقع هيشتغل عادي، الفرق بس في وقت الوصول لقاعدة البيانات). |

## 7. تحديث الموقع بعد كده

كل push على `main` بينزل تلقائيًا (Git auto-deploy). تغيير متغير بيئة محتاج **Redeploy**
من تبويب Deployments.

## 8. لو رجعت لـ Render

الملفات القديمة زي ما هي: `render.yaml` و`DEPLOY-RUNBOOK.md` و`server.js`. Vercel
مش بيستخدمهم، وRender مش بيستخدم `api/index.js`. الاتنين بيقروا نفس `config.js` و`app.js`
ونفس متغيرات البيئة (الفرق الوحيد: بورت 5432 على Render و6543 على Vercel).
