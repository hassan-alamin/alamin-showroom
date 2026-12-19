/* ============================================================================
   صفحة الكتالوج — views/catalog.js
   ----------------------------------------------------------------------------
   The public catalog: a dark page built from the same products the admin
   manages, with a button that downloads the PDF of exactly this content.

   The shop's own facts (name, tagline, branches, phones, hours, shipping note,
   categories, conditions, offers) all come from config.js.
   ========================================================================== */
const config = require("../config");
const R = require("../lib/render");
const { arCount } = require("../lib/pdf-text");

const { esc, money, catById, waLink, savePct, imgOf, icon } = R;
const S = config.site;
const PROD_COUNT = { one: "منتج واحد", two: "منتجان", few: "منتجات", many: "منتج" };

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

const conditionNote = {
  "جديد": "الجهاز لسه في حالته من المصنع، بالكرتونة والضمان.",
  "فرز أول": "جهاز سليم تماماً، بس اتفتح أو اتجرّب أو عليه أثر بسيط. شغال زي الجديد وسعره أقل.",
  "فرز تاني": "فيه ملاحظة شكلية أو خربشة بسيطة، وممكن تكون ملاحظة في الشكل بس. وبيبان ده في السعر.",
  "كسر زيرو": "الجهاز جديد والكرتونة مفتوحة بس، واستعمل مرة أو مرتين على الأكثر."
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
    <a class="cat-brand" href="/">
      <span class="cat-logo"><img src="/img/logo-512.png" alt="شعار ${esc(S.name)}"></span>
      <span class="cat-brand-txt"><b>${esc(S.name)}</b><small>${esc(S.tagline)}</small></span>
    </a>
    <div class="cat-bar-actions">
      <a class="cbtn cbtn-gold" href="/catalog.pdf">${icon("arrow")} نزّل PDF</a>
      <a class="cbtn cbtn-ghost" href="/">المتجر</a>
    </div>
  </div>
</div>
${body}
<footer class="cat-foot">
  <div class="cat-wrap">
    <p class="cat-foot-name">${esc(S.nameFull)}</p>
    <p class="cat-foot-meta">واتساب ${esc(S.whatsappDisplay)} · ${esc(S.hours)} · ${esc(S.deliveryNote)}</p>
    <p class="cat-foot-links"><a href="/products">كل المنتجات</a> · <a href="/contact">الفروع والتواصل</a> · <a href="/catalog.pdf">تحميل الكتالوج PDF</a></p>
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

function categoryStrip() {
  const items = config.categories.map((c) =>
    `<a class="cat-chip" href="#cat-${c.id}"><b>${esc(c.name)}</b><small>${esc(c.desc)}</small></a>`).join("");
  return `<section class="cat-section">
    <div class="cat-wrap">
      <h2 class="cat-h2">الأقسام</h2>
      <div class="cat-chips">${items}</div>
    </div>
  </section>`;
}

function offersSection() {
  const offers = (S.offers || []).filter(Boolean);
  if (!offers.length) return "";
  const cards = offers.map((o) => `
    <div class="cat-offer">
      <span class="cat-offer-tag">${esc(o.tag)}</span>
      <b>${esc(o.title)}</b>
      <span>${esc(o.text)}</span>
    </div>`).join("");
  return `<section class="cat-section">
    <div class="cat-wrap">
      <h2 class="cat-h2">عروض المعرض</h2>
      <div class="cat-offers">${cards}</div>
    </div>
  </section>`;
}

function conditionsSection() {
  const cards = config.conditions.map((c) => `
    <div class="cat-cond">
      <span class="cond-badge cond-${c === "جديد" ? "new" : c === "فرز أول" ? "first" : c === "فرز تاني" ? "second" : "zero"}">${esc(c)}</span>
      <p>${esc(conditionNote[c] || "")}</p>
    </div>`).join("");
  return `<section class="cat-section">
    <div class="cat-wrap">
      <h2 class="cat-h2">حالات الأجهزة</h2>
      <p class="cat-sub">كل جهاز بنكتب حالته بوضوح، والسعر بيتحدد على حسب الحالة والملاحظات.</p>
      <div class="cat-conds">${cards}</div>
      <div class="cat-note">
        <b>ليه الأسعار مختلفة؟</b>
        <p>نفس الجهاز ممكن يكون جديد أو فرز أول أو فرز تاني، وكل حالة سعرها مختلف. السعر المكتوب هو سعر المعرض، والتأكيد النهائي على واتساب مع التوصيل.</p>
      </div>
    </div>
  </section>`;
}

function productCard(p) {
  const cat = catById(p.category);
  const save = savePct(p);
  const wa = waLink(`السلام عليكم، عايز أستفسر عن: ${p.name} — ${money(p.price)} (${p.condition}) من ${S.nameFull}.`);
  return `<article class="cat-p">
    <a class="cat-p-media" href="/product/${p.id}">
      <img src="${esc(imgOf(p))}" alt="${esc(p.name)}" loading="lazy">
      <span class="cond-badge cond-${p.condition === "جديد" ? "new" : p.condition === "فرز أول" ? "first" : p.condition === "فرز تاني" ? "second" : "zero"}">${esc(p.condition)}</span>
    </a>
    <div class="cat-p-body">
      <span class="cat-p-meta">${esc(cat.name)}${p.brand ? " · " + esc(p.brand) : ""}</span>
      <a class="cat-p-name" href="/product/${p.id}">${esc(p.name)}</a>
      <div class="cat-p-price">
        <b>${money(p.price)}</b>
        ${p.old_price && p.old_price > p.price ? `<s>${money(p.old_price)}</s>` : ""}
        ${save ? `<span class="cat-save">وفّر ${save}%</span>` : ""}
      </div>
      ${p.description ? `<p class="cat-p-desc">${esc(p.description)}</p>` : ""}
      <a class="cat-p-wa" href="${wa}" target="_blank" rel="noopener">${icon("whatsapp")} اطلب على واتساب</a>
    </div>
  </article>`;
}

function productsSection(products) {
  if (!products.length) {
    return `<section class="cat-section" id="products">
      <div class="cat-wrap">
        <h2 class="cat-h2">منتجات المعرض</h2>
        <div class="cat-empty">
          <b>المنتجات بتتحدّث دلوقتي</b>
          <p>الكتالوج بيتبني من المنتجات اللي في المتجر. أول ما تتضاف منتجات، بتنزل هنا تلقائياً بصورها وأسعارها. اسأل على واتساب عن المتوفر دلوقتي.</p>
          <a class="cbtn cbtn-gold" href="${WA_ORDER()}" target="_blank" rel="noopener">${icon("whatsapp")} اسأل على واتساب</a>
        </div>
      </div>
    </section>`;
  }

  /* grouped by category, in the shop's own order */
  const groups = config.categories
    .map((c) => ({ cat: c, items: products.filter((p) => p.category === c.id) }))
    .filter((g) => g.items.length);
  const known = new Set(config.categories.map((c) => c.id));
  const rest = products.filter((p) => !known.has(p.category));
  if (rest.length) groups.push({ cat: { id: "other", name: "أجهزة تانية", desc: "" }, items: rest });

  const blocks = groups.map((g) => `
    <div class="cat-group" id="cat-${esc(g.cat.id)}">
      <div class="cat-group-head">
        <h3>${esc(g.cat.name)}</h3>
        <span>${arCount(g.items.length, PROD_COUNT)}</span>
      </div>
      <div class="cat-grid">${g.items.map(productCard).join("")}</div>
    </div>`).join("");

  return `<section class="cat-section" id="products">
    <div class="cat-wrap">
      <div class="cat-products-head">
        <h2 class="cat-h2">منتجات المعرض</h2>
        <span class="cat-count">${arCount(products.length, PROD_COUNT)}</span>
      </div>
      ${blocks}
    </div>
  </section>`;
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

function catalog(products, { base = "" } = {}) {
  const body = `${cover(base)}
    <div class="cat-actions-bar">
      <div class="cat-wrap">
        <a class="cbtn cbtn-gold" href="/catalog.pdf">${icon("arrow")} نزّل الكتالوج PDF</a>
        <a class="cbtn cbtn-ghost" href="${WA_ORDER()}" target="_blank" rel="noopener">${icon("whatsapp")} اطلب على واتساب</a>
      </div>
    </div>
    ${categoryStrip()}
    ${offersSection()}
    ${conditionsSection()}
    ${productsSection(products)}
    ${branchesSection()}`;

  return layout({
    title: `كتالوج المنتجات — ${S.name}`,
    description: `${S.nameFull}. كتالوج المنتجات بأسعارها وحالاتها، ${S.deliveryNote}. واتساب ${S.whatsappDisplay}`,
    base,
    body
  });
}

module.exports = { catalog };
