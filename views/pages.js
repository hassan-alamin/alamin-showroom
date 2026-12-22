/* ============================================================================
   لوحة التحكم — views/pages.js
   ----------------------------------------------------------------------------
   The admin panel's views. The shop itself is the catalog (views/catalog.js):
   the old storefront pages are gone, and their addresses redirect to /catalog,
   so this file now renders the admin only.
   ========================================================================== */
const config = require("../config");
const R = require("../lib/render");

const { esc, money, catById, condName, priceText, imgOf, icon } = R;

const S = config.site;

/* ============================ الأدمن ============================ */
function adminLayout({ title, body, active = "" }) {
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#111111">
<link rel="icon" href="/img/favicon.png">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/style.css">
<link rel="stylesheet" href="/css/admin.css">
</head>
<body class="admin-body">
<header class="admin-bar">
  <div class="container admin-bar-in">
    <a class="admin-brand" href="/admin">
      <span class="logo-img"><img src="/img/logo.jpg" alt="شعار ${esc(S.name)}"></span>
      <span><b>لوحة تحكم ${esc(S.name)}</b><small>إدارة المنتجات</small></span>
    </a>
    <nav class="admin-nav">
      <a class="${active === "products" ? "is-active" : ""}" href="/admin">المنتجات</a>
      <a class="admin-add" href="/admin/products/new">${icon("plus")} منتج جديد</a>
      <a href="/catalog" target="_blank" rel="noopener">${icon("eye")} الكتالوج</a>
      <a href="/catalog.pdf" target="_blank" rel="noopener">${icon("arrow")} PDF</a>
      <form method="post" action="/admin/logout"><button type="submit">${icon("logout")} خروج</button></form>
    </nav>
  </div>
</header>
<main class="container admin-main">${body}</main>
</body>
</html>`;
}

function adminLogin({ error, username }) {
  const body = `<div class="login-wrap">
    <div class="login-card">
      <div class="logo-img" style="width:68px;height:68px;border-radius:16px;margin-bottom:14px"><img src="/img/logo.jpg" alt=""></div>
      <h1>لوحة التحكم</h1>
      <p class="login-sub">${esc(S.nameFull)}</p>
      ${error ? `<div class="alert alert-error">${esc(error)}</div>` : ""}
      <form method="post" action="/admin/login" class="form-grid">
        <div class="field"><label for="username">اسم المستخدم</label>
          <input id="username" name="username" value="${esc(username || "")}" required autocomplete="username"></div>
        <div class="field"><label for="password">كلمة السر</label>
          <input id="password" name="password" type="password" required autocomplete="current-password"></div>
        <button class="btn btn-primary btn-block" type="submit">دخول</button>
      </form>
      <p class="login-note">الدخول للأدمن بس.</p>
    </div>
  </div>`;
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>دخول لوحة التحكم — ${esc(S.name)}</title>
<meta name="robots" content="noindex,nofollow">
<link rel="icon" href="/img/favicon.png">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/style.css">
<link rel="stylesheet" href="/css/admin.css">
</head>
<body class="admin-body login-body">${body}</body></html>`;
}

/* دوسة واحدة على حالة التوفر في صف المنتج: تلات أزرار، الحالة الحالية معلّمة
   عليهم. كل زرار بيبعت حالته لوحده، فالتغيير بياخد ثانية. */
function stockControl(p) {
  const stock = R.stockOf(p.status);
  const buttons = config.stock.map((s) => {
    const on = s === stock;
    return `<button type="submit" name="status" value="${esc(s)}" class="stock-btn stock-${R.stockTone(s)}${on ? " is-on" : ""}"${on ? ' aria-current="true"' : ""} title="خلّي الجهاز ${esc(s)}">${esc(s)}</button>`;
  }).join("");
  return `<form method="post" action="/admin/products/${p.id}/status" class="stock-set" aria-label="حالة توفر ${esc(p.name)}">${buttons}</form>`;
}

function adminProducts(products, flash) {
  const rows = products.length
    ? products.map((p) => `<div class="arow">
        <img src="${esc(imgOf(p))}" alt="">
        <div class="arow-main">
          <b>${esc(p.name)}</b>
          <span>${esc(catById(p.category).name)}${p.brand ? " · " + esc(p.brand) : ""} · ${esc(condName(p.condition))}</span>
          ${stockControl(p)}
        </div>
        <div class="arow-price">${priceText(p)}</div>
        <form method="post" action="/admin/products/${p.id}/toggle" class="inline">
          <button class="pill ${p.visible ? "pill-on" : "pill-off"}" type="submit">${p.visible ? "ظاهر" : "مخفي"}</button>
        </form>
        <div class="arow-actions">
          <a class="icon-link" href="/admin/products/${p.id}/edit" title="تعديل">${icon("edit")}</a>
          <form method="post" action="/admin/products/${p.id}/delete" class="inline" onsubmit="return confirm('متأكد إنك عايز تحذف المنتج ده؟');">
            <button class="icon-link danger" type="submit" title="حذف">${icon("trash")}</button>
          </form>
        </div>
      </div>`).join("")
    : `<div class="empty"><b>مفيش منتجات لسه</b>ابدأ بإضافة أول منتج.</div>`;

  const visible = products.filter((p) => p.visible).length;
  const body = `
    ${flash ? `<div class="alert alert-ok">${esc(flash)}</div>` : ""}
    <div class="admin-head">
      <div><h1>المنتجات</h1><p>منتجات المتجر: ${products.length} · ظاهر في الكتالوج: ${visible}</p></div>
      <a class="btn btn-primary" href="/admin/products/new">${icon("plus")} أضف منتج</a>
    </div>

    <div class="admin-cat">
      <div class="admin-cat-txt">
        <b>كتالوج المتجر</b>
        <span>بيتبني تلقائياً من المنتجات الظاهرة هنا — أي إضافة أو تعديل أو خصم بيظهر فيه على طول. ابعت اللينك للزبون، أو نزّل الـ PDF وابعته على واتساب.</span>
      </div>
      <div class="admin-cat-actions">
        <a class="btn btn-primary btn-sm" href="/catalog" target="_blank" rel="noopener">${icon("eye")} افتح الكتالوج</a>
        <a class="btn btn-accent btn-sm" href="/catalog.pdf" target="_blank" rel="noopener">${icon("arrow")} نزّل PDF</a>
      </div>
    </div>

    <div class="alist">${rows}</div>`;
  return adminLayout({ title: `المنتجات — لوحة ${S.name}`, body, active: "products" });
}

function adminForm({ product, error, isNew, flash }) {
  const p = product || { name: "", category: "fridges", brand: "", price: "", old_price: "", condition: "فرز أول", description: "", specs: "", model: "", image: "", photos: [], visible: 1 };
  const cats = config.categories.map((c) =>
    `<option value="${c.id}"${p.category === c.id ? " selected" : ""}>${esc(c.name)}</option>`).join("");
  const conds = config.conditions.map((c) =>
    `<option value="${esc(c)}"${p.condition === c ? " selected" : ""}>${esc(c)}</option>`).join("");
  const stock = R.stockOf(p.status);
  const stocks = config.stock.map((s) =>
    `<option value="${esc(s)}"${stock === s ? " selected" : ""}>${esc(s)}</option>`).join("");

  const body = `
    <div class="admin-head">
      <div>
        <a class="back-link" href="/admin">${icon("arrow")} رجوع للمنتجات</a>
        <h1>${isNew ? "منتج جديد" : "تعديل المنتج"}</h1>
      </div>
    </div>
    ${flash ? `<div class="alert alert-ok">${esc(flash)}</div>` : ""}
    ${error ? `<div class="alert alert-error">${esc(error)}</div>` : ""}
    <form method="post" action="${isNew ? "/admin/products" : "/admin/products/" + p.id}" enctype="multipart/form-data" class="admin-form">
      <div class="form-card">
        <h2>بيانات المنتج</h2>
        <div class="form-grid">
          <div class="field"><label for="name">اسم المنتج *</label>
            <input id="name" name="name" value="${esc(p.name)}" required maxlength="140" placeholder="مثال: تلاجة 14 قدم نوفروست"></div>
          <div class="grid-2">
            <div class="field"><label for="category">القسم *</label>
              <select id="category" name="category" required>${cats}</select></div>
            <div class="field"><label for="brand">الماركة</label>
              <input id="brand" name="brand" value="${esc(p.brand || "")}" maxlength="60" placeholder="توشيبا، إل جي…"></div>
          </div>
          <div class="grid-2">
            <div class="field"><label for="price">السعر (ج.م)</label>
              <input id="price" name="price" type="number" min="0" step="1" value="${esc(p.price)}" inputmode="numeric" placeholder="اختياري">
              <p class="hint">سيبه فاضي لو السعر على واتساب: الكارت هيكتب «اسأل على السعر».</p></div>
            <div class="field"><label for="old_price">السعر قبل الخصم</label>
              <input id="old_price" name="old_price" type="number" min="0" step="1" value="${esc(p.old_price || "")}" inputmode="numeric" placeholder="اختياري"></div>
          </div>
          <div class="grid-2">
            <div class="field"><label for="condition">الحالة *</label>
              <select id="condition" name="condition" required>${conds}</select></div>
            <div class="field"><label for="status">التوفر *</label>
              <select id="status" name="status" required>${stocks}</select>
              <p class="hint">محجوز: بيظهر عليه شارة «محجوز». اتباع: بيبقى باهت وبينزل آخر القسم.</p></div>
          </div>
          <div class="field"><label for="model">الموديل</label>
            <input id="model" name="model" value="${esc(p.model || "")}" maxlength="60" placeholder="مثال: SJ-58C"></div>
          <div class="field"><label for="description">الوصف</label>
            <textarea id="description" name="description" maxlength="1200" placeholder="تفاصيل الجهاز وحالته…">${esc(p.description || "")}</textarea></div>
          <div class="field"><label for="specs">المواصفات</label>
            <textarea id="specs" name="specs" maxlength="1200" placeholder="السعة: 14 قدم&#10;النوع: نوفروست">${esc(p.specs || "")}</textarea>
            <p class="hint">كل مواصفة في سطر لوحدها بالشكل: الاسم: القيمة</p></div>
        </div>
      </div>

      <div class="form-card">
        <h2>صور المنتج</h2>
        ${!isNew && (p.photos || []).length ? `<div class="shots">
          ${(p.photos || []).map((url, i) => `<label class="shot">
            <img src="${esc(url)}" alt="">
            <span><input type="checkbox" name="remove_photo" value="${esc(url)}"> شيل${i === 0 ? " (الغلاف)" : ""}</span>
          </label>`).join("")}
        </div>` : ""}
        <div class="upload-row">
          <div class="upload-preview"><img src="${esc(imgOf(p))}" alt="" id="preview-img"></div>
          <div class="upload-side">
            <div class="field">
              <label for="photos">${isNew ? "ارفع صور المنتج *" : "أضف صور (اختياري)"}</label>
              <input id="photos" name="photos" type="file" accept="image/jpeg,image/png,image/webp" multiple ${isNew ? "required" : ""}>
              <p class="hint">من صورة لـ 12 صورة — صوّر الجهاز من بره ومن جوه. أول صورة هي اللي تظهر في الكارت والكتالوج والـ PDF. أقصى حجم للصورة ${config.uploads.maxSizeMB} ميجا.</p>
            </div>
          </div>
        </div>
      </div>

      <div class="form-card">
        <h2>الظهور</h2>
        <label class="check"><input type="checkbox" name="visible" value="1" ${p.visible ? "checked" : ""}> المنتج ظاهر في الموقع</label>
        <p class="hint">لو شلت العلامة، المنتج يفضل محفوظ بس مش هيظهر للزباين.</p>
      </div>

      <div class="form-actions">
        <button class="btn btn-primary" type="submit">${isNew ? "أضف المنتج" : "احفظ التعديلات"}</button>
        <a class="btn btn-ghost" href="/admin">إلغاء</a>
        ${!isNew ? `<a class="btn btn-ghost" href="/product/${p.id}" target="_blank" rel="noopener">شوف المنتج</a>` : ""}
      </div>
    </form>
    <script>
      document.getElementById('photos').addEventListener('change', function (e) {
        var f = e.target.files && e.target.files[0];
        if (f) document.getElementById('preview-img').src = URL.createObjectURL(f);
      });
    </script>`;
  return adminLayout({ title: (isNew ? "منتج جديد" : "تعديل منتج") + ` — لوحة ${S.name}`, body, active: "products" });
}

module.exports = { adminLogin, adminProducts, adminForm };
