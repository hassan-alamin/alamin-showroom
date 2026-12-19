/* ============================================================================
   معرض الأمين — الإعدادات في مكان واحد
   ----------------------------------------------------------------------------
   كل حاجة عن المعرض (الاسم، الشعار، الفروع، الأرقام، المواعيد، الشحن، العروض)
   بتتعدّل من الملف ده وخلاص. المنتجات نفسها بتتدار من لوحة الأدمن.
   ========================================================================== */

const isProd = process.env.NODE_ENV === "production";

// Vercel sets VERCEL=1 inside a serverless function. A few defaults change
// there (upload cap, pool size) because the platform owns the machine.
const isServerless = !!process.env.VERCEL;

// كلمة سر الأدمن: لازم تتحدد في الإنتاج، وفي التطوير فيه قيمة مبدئية.
const adminPassword = process.env.ADMIN_PASSWORD || (isProd ? "" : "Alamin@2026");
if (isProd && !adminPassword) {
  throw new Error(
    "ADMIN_PASSWORD مش موجود. حطه في Environment variables على Render أو Vercel قبل التشغيل."
  );
}
if (isProd && adminPassword.length < 8) {
  throw new Error("ADMIN_PASSWORD لازم يكون 8 حروف على الأقل.");
}

// سر توقيع كوكي الأدمن: في الإنتاج لازم يكون موجود ومش افتراضي.
const sessionSecret = process.env.SESSION_SECRET || (isProd ? "" : "alamin-dev-secret-change-me");
if (isProd && !sessionSecret) {
  throw new Error(
    "SESSION_SECRET مش موجود. حطه في Environment variables على Render أو Vercel (أي نص عشوائي طويل)."
  );
}

module.exports = {
  // ---------- السيرفر ----------
  port: process.env.PORT || 3000,
  isProd,
  isServerless,

  // ---------- بيانات المعرض ----------
  site: {
    // الاسم بكلام حسن بالحرف
    name: "الآمين للأجهزة الكهربائية",
    nameFull: "الآمين للأجهزة الكهربائية لتجارة الفرز الاول والفرز التاني وكسر الزيرو",
    tagline: "لتجارة الفرز الاول والفرز التاني وكسر الزيرو",

    whatsapp: "201009332271",          // بصيغة دولية للروابط (مصر 20 بدون الصفر)
    whatsappDisplay: "01009332271",

    branchesTitle: "الفروع داخل الإسكندرية",
    contactTitle: "تليفون للتواصل والاستفسار",

    hours: "من 12 الظهر لـ 12 بالليل",
    deliveryNote: "الشحن داخل إسكندرية فقط",

    heroTitle: 'أجهزة كهربائية <span>فرز أول وتاني</span> بأسعار المعرض',
    heroText: "تلاجات وغسالات وتكييفات وبوتاجازات وسخانات، بحالات مختلفة وأسعار مختلفة، وتقدر تعاين أي جهاز بنفسك قبل الحجز.",

    // شريط العروض في الرئيسية — PLACEHOLDER: بدّل العروض بعروضك الحقيقية
    offers: [
      { title: "عرض على التكييفات", text: "اسأل على سعر التكييفات دلوقتي", tag: "عرض الشهر" },
      { title: "فرز تاني بسعر أقل", text: "ملاحظات شكلية بسيطة وسعر أوطى", tag: "متوفر" },
      { title: "أجهزة كسر زيرو", text: "استخدام شهور بسيطة بسعر أقل", tag: "متوفر" }
    ],

    social: { facebook: "#", instagram: "#", tiktok: "#" }
  },

  // ---------- الفروع (الأسماء والعناوين والأرقام كما بعتها حسن) ----------
  branches: [
    {
      name: "الفرع الرئيسي – طوسون",
      address: "الإسكندرية – طوسون – شارع المستشارين أمام ابن البلد ماركت (إسكان مبارك)",
      phoneLabel: "رقم معرض المستشارين",
      phone: "035626684",
      phoneHref: "+2035626684"
    },
    {
      name: "الفرع الثاني – طوسون",
      address: "الإسكندرية – طوسون – شارع 16 أمام كافيه الفرسان",
      phoneLabel: "رقم معرض ال16",
      phone: "035688359",
      phoneHref: "+2035688359"
    }
  ],

  // ---------- الأقسام ----------
  categories: [
    { id: "fridges", name: "تلاجات",      icon: "fridge",  desc: "نوفروست وعادي" },
    { id: "freezers", name: "فريزرات",    icon: "freezer", desc: "صندوق أو أدراج" },
    { id: "washers", name: "غسالات",      icon: "washer", desc: "أوتوماتيك وفوق أوتوماتيك" },
    { id: "ac",      name: "تكييفات",     icon: "ac",     desc: "سبليت بارد وساخن" },
    { id: "cookers", name: "بوتاجازات",   icon: "cooker", desc: "4 و5 شعلة" },
    { id: "heaters", name: "سخانات",      icon: "heater", desc: "كهرباء وغاز" },
    { id: "small",   name: "أجهزة صغيرة", icon: "micro",  desc: "ميكروويف ومراوح" }
  ],

  // حالات الأجهزة — تلات حالات بس. أي منتج قديم حالته «جديد» بيتحوّل لـ «فرز أول»
  // (db.js بيعمل الترحيل أول ما يقوم، والواجهات بتعرض «جديد» على إنها «فرز أول» كمان).
  conditions: ["فرز أول", "فرز تاني", "كسر زيرو"],

  // تعريف كل حالة بكلام حسن — المصدر الوحيد للكتالوج والـ PDF وصفحة الأسئلة.
  conditionNotes: {
    "فرز أول": "جديد بالكرتونة من الشركة، ما اتفتحش قبل كده",
    "فرز تاني": "ملهوش كرتونة، أو فيه خبطة أو خربوش",
    "كسر زيرو": "استخدام شهور بسيطة"
  },

  // نص سياسة الاسترجاع — PLACEHOLDER لحد ما حسن يقول سياسته الحقيقية
  policy: {
    returns:
      "الاسترجاع والاستبدال بيتفق عليه مع المعرض قبل الاستلام. اسأل قبل ما تحجز وإحنا هنوضّحلك الشروط بالظبط."
  },

  // ---------- الأدمن ----------
  admin: {
    username: process.env.ADMIN_USER || "admin",
    // كلمة السر بتتقرا من البيئة وبتتكتب في قاعدة البيانات مع كل تشغيل.
    // تغييرها = عدّل ADMIN_PASSWORD في البيئة واعمل Restart/Redeploy.
    password: adminPassword
  },

  session: {
    secret: sessionSecret,
    maxAgeHours: 12,
    // كوكي آمن (HTTPS فقط) في الإنتاج. لو احتجت تطفيه: COOKIE_SECURE=false
    secure: process.env.COOKIE_SECURE === "false" ? false : isProd
  },

  // ---------- الصور ----------
  uploads: {
    dir: "public/uploads",        // للتطوير المحلي بس
    // Vercel بيقطع أي request جسمه أكبر من 4.5 ميجا قبل ما يوصل للفنكشن،
    // فالسقف هناك 4 ميجا. على Render (سيرفر عادي) 6 ميجا زي الأول.
    // تقدر تغيّرها بـ UPLOAD_MAX_MB لو احتجت.
    maxSizeMB: Number(process.env.UPLOAD_MAX_MB) || (isServerless ? 4 : 6),
    allowed: ["image/jpeg", "image/png", "image/webp"]
  },

  storage: {
    // اسم الـ bucket في Supabase Storage (لازم يكون Public)
    bucket: process.env.SUPABASE_BUCKET || "product-images"
  }
};
