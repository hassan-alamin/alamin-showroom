/* ============================================================================
   صفحة الكتالوج — views/catalog.js
   ----------------------------------------------------------------------------
   The public catalog: a dark page built from the same products the admin
   manages, with a button that downloads the PDF of exactly this content.

   The catalog is a shop window, not one long list: /catalog shows the shop's
   categories, and every category is a door — /catalog?cat=fridges opens the
   fridges on their own. Hassan asked for it exactly like that: «اللي يفتح خانة
   التلاجات تظهر له التلاجات، واللي يفتح البوتاجازات يلاقي البوتاجازات».

   The shop's own facts (name, tagline, branches, phones, hours, shipping note,
   categories, conditions) all come from config.js.
   ========================================================================== */
const config = require("../config");
const R = require("../lib/render");

const { esc, money, catById, waLink, condName, savePct, priceText, imgOf, photosOf, icon } = R;
const S = config.site;

const CAT_IDS = config.categories.map((c) => c.id);
/* products whose category is no longer in config still get a door of their own */
const OTHER_CAT = { id: "other", name: "أجهزة تانية", icon: "tag", desc: "منتجات متنوعة" };

const WA_ORDER = () => waLink("السلام عليكم، عايز أستفسر عن الأجهزة المتوفرة في " + S.name);

const monthLabel = (d = new Date()) => {
  let m = "";
  try {
    m = new Intl.DateTimeFormat("ar-EG", { month: "long" }).format(d);
  } catch (e) {
    m = "";
  }
  return (m ? m + " " : "") + d.getFullYear();
};

/* تعريف كل حالة بييجي من config.conditionNotes — مصدر واحد للكتالوج والـ PDF والأسئلة. */
const conditionNote = config.conditionNotes;

const condTone = (c) => {
  const n = R.condName(c);
  return n === "فرز أول" ? "first" : n === "فرز تاني" ? "second" : "zero";
};

function layout({ title, description, base, body }) {
  const ogImage = (base || "") + "/img/logo-512.png";
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#0B0B0C">
<link rel="icon" href="/img/favicon.png">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${esc(ogImage)}">
${base ? `<meta property="og:url" content="${esc(base)}/catalog">` : ""}
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/catalog.css">
</head>
<body class="cat-body">
<div class="cat-bar">
  <div class="cat-bar-in">
    <a class="cat-brand" href="/catalog">
      <span class="cat-logo"><img src="/img/logo-512.png" alt="شعار ${esc(S.name)}"></span>
      <span class="cat-brand-txt"><b>${esc(S.name)}</b><small>${esc(S.tagline)}</small></span>
    </a>
    <div class="cat-bar-actions">
      <a class="cbtn cbtn-gold" href="/catalog.pdf">${icon("arrow")} نزّل PDF</a>
    </div>
  </div>
</div>
${body}
<footer class="cat-foot">
  <div class="cat-wrap">
    <p class="cat-foot-name">${esc(S.nameFull)}</p>
    <p class="cat-foot-meta">واتساب ${esc(S.whatsappDisplay)} · ${esc(S.hours)} · ${esc(S.deliveryNote)}</p>
    <p class="cat-foot-links"><a href="/catalog">أقسام الكتالوج</a> · <a href="/catalog#branches">الفروع والتواصل</a> · <a href="/catalog.pdf">تحميل الكتالوج PDF</a></p>
  </div>
</footer>
</body>
</html>`;
}

function cover(base) {
  const branches = config.branches.map((b) => `
    <div class="cov-branch">
      <b>${esc(b.name)}</b>
      <span>${esc(b.address)}</span>
    </div>`).join("");

  return `<section class="cat-cover">
    <div class="cat-wrap cov-in">
      <div class="cov-logo"><img src="/img/logo-512.png" alt="شعار ${esc(S.name)}"></div>
      <h1>${esc(S.name)}</h1>
      <p class="cov-tag">${esc(S.tagline)}</p>
      <span class="cov-pill">كتالوج المنتجات</span>
      <span class="cov-month">${esc(monthLabel())}</span>

      <div class="cov-wa">
        <span class="cov-wa-label">للطلب والاستفسار على واتساب</span>
        <a class="cov-wa-num" href="${waLink("السلام عليكم، عايز أستفسر عن الأجهزة المتوفرة")}" target="_blank" rel="noopener">${esc(S.whatsappDisplay)}</a>
        <span class="cov-wa-sub">اتصل أو ابعت رسالة على نفس الرقم</span>
      </div>

      <div class="cov-branches">
        <span class="cov-branches-title">${icon("pin")} ${esc(S.branchesTitle)}</span>
        ${branches}
      </div>

      <div class="cov-bottom">
        <span>مواعيد العمل: ${esc(S.hours)}</span>
        <b>${esc(S.deliveryNote)}</b>
      </div>
    </div>
  </section>`;
}

/* ---------- الأقسام: كل قسم باب يدخل منه الزائر على منتجاته ---------- */
function categoriesWithProducts(products) {
  const counts = new Map();
  for (const p of products) counts.set(p.category, (counts.get(p.category) || 0) + 1);

  const list = config.categories.map((c) => ({ ...c, count: counts.get(c.id) || 0 }));
  const rest = products.filter((p) => !CAT_IDS.includes(p.category)).length;
  if (rest) list.push({ ...OTHER_CAT, count: rest });
  return list;
}

function categoriesSection(products) {
  const entries = categoriesWithProducts(products).map((c) => `
    <a class="cat-entry" href="/catalog?cat=${esc(c.id)}">
      <span class="cat-entry-ico">${icon(c.icon)}</span>
      <span class="cat-entry-body">
        <b>${esc(c.name)}</b>
        <small>${esc(c.desc)}</small>
      </span>
      <span class="cat-entry-side">
        ${c.count ? "" : `<span class="cat-entry-count">اسأل على واتساب</span>`}
        ${icon("arrow")}
      </span>
    </a>`).join("");

  return `<section class="cat-section" id="categories">
    <div class="cat-wrap">
      <h2 class="cat-h2">الأقسام</h2>
      <p class="cat-sub">دوس على القسم اللي بتدور عليه، وهتلاقي أجهزته لوحدها.</p>
      <div class="cat-entries">${entries}</div>
    </div>
  </section>`;
}

function conditionsSection() {
  const cards = config.conditions.map((c) => `
    <div class="cat-cond">
      <span class="cond-badge cond-${condTone(c)}">${esc(c)}</span>
      <p>${esc(conditionNote[c] || "")}</p>
    </div>`).join("");
  return `<section class="cat-section">
    <div class="cat-wrap">
      <h2 class="cat-h2">حالات الأجهزة</h2>
      <p class="cat-sub">كل جهاز بنكتب حالته بوضوح، والسعر بيتحدد على حسب الحالة والملاحظات.</p>
      <div class="cat-conds">${cards}</div>
    </div>
  </section>`;
}

/* شارة حالة التوفر: بتظهر بس لما الجهاز يبقى محجوز أو اتباع، والكارت المتوفر
   بيفضل زي ما هو بالظبط. */
function stockBadge(p) {
  const stock = R.stockOf(p.status);
  if (stock === "متوفر") return "";
  return `<span class="stock-badge stock-${R.stockTone(stock)}">${esc(stock)}</span>`;
}

function productCard(p) {
  const cat = catById(p.category);
  const save = savePct(p);
  const sold = R.isSold(p);
  const wa = waLink(`السلام عليكم، عايز أستفسر عن: ${p.name}${Number(p.price) > 0 ? " — " + money(p.price) : ""} (${condName(p.condition)}) من ${S.nameFull}.`);
  return `<article class="cat-p${sold ? " is-sold" : ""}">
    <a class="cat-p-media" href="/product/${p.id}">
      <img src="${esc(imgOf(p))}" alt="${esc(p.name)}" loading="lazy">
      <span class="cond-badge cond-${condTone(p.condition)}">${esc(condName(p.condition))}</span>
      ${stockBadge(p)}
    </a>
    <div class="cat-p-body">
      <span class="cat-p-meta">${esc([cat.name, p.brand, p.model].filter(Boolean).join(" · "))}</span>
      <a class="cat-p-name" href="/product/${p.id}">${esc(p.name)}</a>
      <div class="cat-p-price">
        <b>${priceText(p)}</b>
        ${p.old_price && p.old_price > p.price ? `<s>${money(p.old_price)}</s>` : ""}
        ${save ? `<span class="cat-save">وفّر ${save}%</span>` : ""}
      </div>
      ${p.description ? `<p class="cat-p-desc">${esc(p.description)}</p>` : ""}
      <a class="cat-p-wa" href="${wa}" target="_blank" rel="noopener">${icon("whatsapp")} اطلب على واتساب</a>
    </div>
  </article>`;
}

function branchesSection() {
  const cards = config.branches.map((b) => `
    <article class="cat-branch">
      <span class="cat-branch-ico">${icon("store")}</span>
      <b>${esc(b.name)}</b>
      <p>${esc(b.address)}</p>
      <a href="tel:${esc(b.phoneHref)}">${esc(b.phoneLabel)}: ${esc(b.phone)}</a>
    </article>`).join("");
  return `<section class="cat-section" id="branches">
    <div class="cat-wrap">
      <h2 class="cat-h2">${esc(S.branchesTitle)}</h2>
      <div class="cat-branches">${cards}</div>
      <div class="cat-contact">
        <div>
          <span>واتساب</span>
          <b>${esc(S.whatsappDisplay)}</b>
        </div>
        <div>
          <span>مواعيد العمل</span>
          <b>${esc(S.hours)}</b>
        </div>
        <div>
          <span>الشحن</span>
          <b>${esc(S.deliveryNote)}</b>
        </div>
      </div>
      <a class="cbtn cbtn-gold cat-big-btn" href="/catalog.pdf">${icon("arrow")} نزّل الكتالوج PDF</a>
    </div>
  </section>`;
}

/* ---------- قسم واحد لوحده: منتجاته بس ---------- */
function categoryPage(products, catId, { base = "" } = {}) {
  const cat = catId === OTHER_CAT.id ? OTHER_CAT : config.categories.find((c) => c.id === catId);
  const inCat = catId === OTHER_CAT.id
    ? products.filter((p) => !CAT_IDS.includes(p.category))
    : products.filter((p) => p.category === catId);
  /* الجهاز اللي اتباع بينزل آخر القسم — لسه ظاهر، بس بعد المتوفر والمحجوز. */
  const items = [...inCat].sort((a, b) => (R.isSold(a) ? 1 : 0) - (R.isSold(b) ? 1 : 0));

  const chips = [{ id: "", name: "كل الأقسام" }, ...config.categories].map((c) => {
    const on = c.id === catId;
    return `<a class="cat-chip${on ? " is-on" : ""}" href="${c.id ? "/catalog?cat=" + esc(c.id) : "/catalog"}"><b>${esc(c.name)}</b></a>`;
  }).join("");

  const list = items.length
    ? `<div class="cat-grid">${items.map(productCard).join("")}</div>`
    : `<div class="cat-empty">
        <b>القسم ده فاضي دلوقتي</b>
        <p>مفيش أجهزة معروضة في «${esc(cat.name)}» في الكتالوج دلوقتي. اسأل على واتساب عن المتوفر حالياً في المعرض.</p>
        <a class="cbtn cbtn-gold" href="${WA_ORDER()}" target="_blank" rel="noopener">${icon("whatsapp")} اسأل على واتساب</a>
      </div>`;

  const body = `<section class="cat-section cat-head-sec">
      <div class="cat-wrap">
        <a class="cat-back" href="/catalog">${icon("back")} كل الأقسام</a>
        <div class="cat-head">
          <span class="cat-head-ico">${icon(cat.icon)}</span>
          <div class="cat-head-txt">
            <h1>${esc(cat.name)}</h1>
            <p>${esc(cat.desc)}</p>
          </div>
        </div>
        <div class="cat-chips cat-chips-switch">${chips}</div>
      </div>
    </section>
    <section class="cat-section" id="products">
      <div class="cat-wrap">${list}</div>
    </section>
    ${conditionsSection()}
    ${branchesSection()}`;

  return layout({
    title: `${cat.name} — ${S.name}`,
    description: `${cat.name} ${cat.desc} في ${S.nameFull}. الأسعار والحالات على واتساب ${S.whatsappDisplay}.`,
    base,
    body
  });
}

/* ---------- منتج واحد: صفحته جوه الكتالوج ----------
   The catalog card links here, so every product keeps a page of its own: its
   photos in order (the first one is the cover), its condition, model, the
   showroom price with the market price crossed out, its specs and the WhatsApp
   order button. Same black-and-gold shell as the catalog — the storefront's
   light theme, its cart and its add-to-cart went with the storefront. */
function parseSpecs(raw) {
  return String(raw || "").split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
    const i = line.indexOf(":");
    return i > 0 ? [line.slice(0, i).trim(), line.slice(i + 1).trim()] : [line, ""];
  }).filter((r) => r[0]);
}

const PHOTO_SCRIPT = `<script>
  (() => {
    const link = document.getElementById("cat-photo-link");
    const dialog = document.getElementById("cat-photo-dialog");
    const main = document.getElementById("cat-photo-main");
    const full = document.getElementById("cat-photo-full");
    const thumbs = Array.prototype.slice.call(document.querySelectorAll("[data-photo]"));
    const show = (url) => {
      if (main) main.src = url;
      if (full) full.src = url;
      if (link) link.href = url;
      thumbs.forEach((b) => b.classList.toggle("is-on", b.getAttribute("data-photo") === url));
    };
    thumbs.forEach((b) => b.addEventListener("click", () => show(b.getAttribute("data-photo"))));
    if (!link || !dialog || typeof dialog.showModal !== "function") return;
    link.setAttribute("aria-haspopup", "dialog");
    link.addEventListener("click", (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (!dialog.open) dialog.showModal();
    });
    dialog.addEventListener("close", () => link.focus({ preventScroll: true }));
  })();
</script>`;

/* الألبوم: صورة كبيرة + مصغّرات بتغيّرها + فتحها على الشاشة كلها. */
function gallery(p) {
  const photos = photosOf(p);
  const cover = photos[0] || "/img/no-image.svg";
  const zoomable = photos.length > 0 && /^(?:https?:\/\/|\/(?!\/))/i.test(cover);
  const img = `<img id="cat-photo-main" src="${esc(cover)}" alt="${esc(p.name)}">`;
  const media = zoomable
    ? `<a id="cat-photo-link" class="cat-prod-photo" href="${esc(cover)}" aria-label="كبّر صورة ${esc(p.name)}">${img}<span class="cat-zoom">كبّر الصورة</span></a>`
    : `<div class="cat-prod-photo">${img}</div>`;

  const thumbs = photos.length > 1
    ? `<div class="cat-thumbs">${photos.map((url, i) =>
        `<button type="button" class="cat-thumb${i === 0 ? " is-on" : ""}" data-photo="${esc(url)}" aria-label="صورة ${i + 1} من ${photos.length}"><img src="${esc(url)}" alt="" loading="lazy"></button>`).join("")}</div>`
    : "";

  const dialog = zoomable
    ? `<dialog id="cat-photo-dialog" aria-label="صورة ${esc(p.name)}">
        <div class="cat-dialog-in">
          <form method="dialog"><button type="submit" autofocus class="cbtn cbtn-gold">إغلاق الصورة <span aria-hidden="true">×</span></button></form>
          <img id="cat-photo-full" src="${esc(cover)}" alt="${esc(p.name)}">
        </div>
      </dialog>`
    : "";

  return media + thumbs + dialog;
}

function product(p, related = [], { base = "" } = {}) {
  const cat = catById(p.category);
  const save = savePct(p);
  const specs = parseSpecs(p.specs);
  const sold = R.isSold(p);
  /* الجهاز اللي اتباع زراره مابيبقاش «اطلب»: بيبقى «اسأل على جهاز زي ده»،
     والرسالة بتقول للمعرض إن الجهاز ده شافه اتباع. المحجوز زي المتوفر بالظبط. */
  const wa = sold
    ? waLink(`السلام عليكم، عايز أسأل على جهاز زي: ${p.name}${p.model ? " موديل " + p.model : ""} (${condName(p.condition)}) — شوفت إنه اتباع في ${S.nameFull}.`)
    : waLink(`السلام عليكم، عايز أستفسر عن: ${p.name}${Number(p.price) > 0 ? " — " + money(p.price) : ""} (${condName(p.condition)}) من ${S.nameFull}.`);
  const back = CAT_IDS.includes(p.category) ? `/catalog?cat=${esc(p.category)}` : "/catalog";
  const backLabel = cat.name ? "رجوع إلى " + cat.name : "رجوع للكتالوج";

  const specRows = specs.length
    ? `<table class="cat-specs"><tbody>${specs.map(([k, v]) =>
        `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table>`
    : "";

  const rel = related.length
    ? `<section class="cat-section">
        <div class="cat-wrap">
          <h2 class="cat-h2">منتجات تانية في ${esc(cat.name || "الكتالوج")}</h2>
          <div class="cat-grid" style="margin-top:16px">${related.map(productCard).join("")}</div>
        </div>
      </section>`
    : "";

  const body = `<section class="cat-section cat-head-sec">
      <div class="cat-wrap">
        <a class="cat-back" href="${back}">${icon("back")} ${esc(backLabel)}</a>
        <div class="cat-prod${sold ? " is-sold" : ""}">
          <div class="cat-prod-gallery">${gallery(p)}</div>
          <div class="cat-prod-info">
            <div class="cat-prod-tags">
              <span class="cond-badge cond-${condTone(p.condition)}">${esc(condName(p.condition))}</span>
              ${stockBadge(p)}
              ${cat.name ? `<span class="cat-prod-tag">${esc(cat.name)}</span>` : ""}
              ${p.brand ? `<span class="cat-prod-tag">${esc(p.brand)}</span>` : ""}
            </div>
            <h1>${esc(p.name)}</h1>
            ${p.model ? `<p class="cat-prod-model">موديل ${esc(p.model)}</p>` : ""}
            <div class="cat-prod-price">
              <b>${priceText(p)}</b>
              ${p.old_price && p.old_price > p.price ? `<s>${money(p.old_price)}</s>` : ""}
              ${save ? `<span class="cat-save">وفّر ${save}%</span>` : ""}
            </div>
            ${p.description ? `<p class="cat-prod-desc">${esc(p.description)}</p>` : ""}
            ${specRows}
            <div class="cat-prod-cta">
              <a class="cbtn ${sold ? "cbtn-ghost cat-ask-btn" : "cbtn-gold"}" href="${wa}" target="_blank" rel="noopener">${icon("whatsapp")} ${sold ? "اسأل على جهاز زي ده" : "اطلب على واتساب"}</a>
              <a class="cbtn cbtn-ghost" href="/catalog.pdf">${icon("arrow")} نزّل الكتالوج PDF</a>
            </div>
          </div>
        </div>
      </div>
    </section>
    ${rel}
    ${branchesSection()}
    ${PHOTO_SCRIPT}`;

  return layout({
    title: `${p.name} — ${S.name}`,
    description: `${p.name}${p.model ? " موديل " + p.model : ""} في ${S.nameFull} — ${condName(p.condition)}${Number(p.price) > 0 ? " بسعر " + money(p.price) : "، والسعر على واتساب"}. للطلب والاستفسار واتساب ${S.whatsappDisplay}.`,
    base,
    body
  });
}

/* ---------- 404: مفيش صفحة غير الكتالوج ---------- */
function notFound() {
  const body = `<section class="cat-section cat-head-sec">
    <div class="cat-wrap">
      <div class="cat-empty">
        <b>الصفحة مش موجودة</b>
        <p>يمكن الرابط قديم، أو المنتج اتشال من الكتالوج.</p>
        <a class="cbtn cbtn-gold" href="/catalog">${icon("back")} افتح الكتالوج</a>
      </div>
    </div>
  </section>`;
  return layout({ title: `مش موجود — ${S.name}`, description: `${S.nameFull}. كتالوج المنتجات.`, base: "", body });
}

function catalog(products, { base = "", cat = "" } = {}) {
  const known = CAT_IDS.includes(cat) ||
    (cat === OTHER_CAT.id && products.some((p) => !CAT_IDS.includes(p.category)));
  if (known) return categoryPage(products, cat, { base });

  const body = `${cover(base)}
    <div class="cat-actions-bar">
      <div class="cat-wrap">
        <a class="cbtn cbtn-gold" href="/catalog.pdf">${icon("arrow")} نزّل الكتالوج PDF</a>
        <a class="cbtn cbtn-ghost" href="${WA_ORDER()}" target="_blank" rel="noopener">${icon("whatsapp")} اطلب على واتساب</a>
      </div>
    </div>
    ${categoriesSection(products)}
    ${conditionsSection()}
    ${branchesSection()}`;

  return layout({
    title: `كتالوج المنتجات — ${S.name}`,
    description: `${S.nameFull}. كتالوج المنتجات بأسعارها وحالاتها، ${S.deliveryNote}. واتساب ${S.whatsappDisplay}`,
    base,
    body
  });
}

module.exports = { catalog, product, notFound };
