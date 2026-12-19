const config = require("../config");

/* ---------------- helpers ---------------- */
const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const money = (n) => `${Number(n).toLocaleString("en-US")} ج.م`;
const catById = (id) => config.categories.find((c) => c.id === id) || { name: "", icon: "tag", desc: "" };
const waLink = (msg) => `https://wa.me/${config.site.whatsapp}?text=${encodeURIComponent(msg)}`;
/* «جديد» مابقتش حالة موجودة: أي صف قديم لسه شايلها بيتعرض ويتعامل كـ «فرز أول». */
const LEGACY_COND = { "جديد": "فرز أول" };
const condName = (c) => LEGACY_COND[String(c == null ? "" : c).trim()] || c;
const condClass = (c) => {
  const n = condName(c);
  if (n === "فرز أول") return "badge-first";
  if (n === "فرز تاني") return "badge-second";
  return "badge-zero";
};
const savePct = (p) => (p.old_price && p.old_price > p.price ? Math.round((1 - p.price / p.old_price) * 100) : 0);
/* صور المنتج بالترتيب (عمود photos)، وأول صورة هي الغلاف. صف قديم مالوش
   photos بيرجع صورته الوحيدة من image. */
const photosOf = (p) => {
  const list = p && Array.isArray(p.photos) ? p.photos.filter(Boolean) : [];
  if (list.length) return list;
  return p && p.image ? [p.image] : [];
};
const imgOf = (p) => photosOf(p)[0] || "/img/no-image.svg";

/* ---------------- icons ---------------- */
const svgWrap = (inner, extra = "") =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${extra}>${inner}</svg>`;

const ICONS = {
  phone: svgWrap('<path d="M6.5 3.5h3l1.5 4-2 1.5a12 12 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z"/>'),
  truck: svgWrap('<path d="M3 7h10v9H3z"/><path d="M13 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17" cy="18" r="1.6"/>'),
  cart: svgWrap('<path d="M3 4h2l2.4 10.4a2 2 0 0 0 2 1.6h7.6a2 2 0 0 0 2-1.6L21 8H6"/><circle cx="9.5" cy="20" r="1.4"/><circle cx="17.5" cy="20" r="1.4"/>'),
  search: svgWrap('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/>'),
  arrow: svgWrap('<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>'),
  back: svgWrap('<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>'),
  shield: svgWrap('<path d="M12 3l7 3v6c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/>'),
  tag: svgWrap('<path d="M20 12l-8 8-9-9V4h7z"/><circle cx="8.5" cy="8.5" r="1.2"/>'),
  eye: svgWrap('<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>'),
  check: svgWrap('<path d="M4 12.5l5 5L20 6.5"/>'),
  plus: svgWrap('<path d="M12 5v14"/><path d="M5 12h14"/>'),
  trash: svgWrap('<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/>'),
  pin: svgWrap('<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
  clock: svgWrap('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  store: svgWrap('<path d="M4 9h16v11H4z"/><path d="M3 9l2-5h14l2 5"/><path d="M9 20v-6h6v6"/>'),
  edit: svgWrap('<path d="M4 20h4l10-10-4-4L4 16z"/><path d="M13.5 5.5l5 5"/>'),
  logout: svgWrap('<path d="M15 4h4v16h-4"/><path d="M11 8l-4 4 4 4"/><path d="M7 12h9"/>'),
  whatsapp: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.5 15.3L2 22l4.9-1.4A10 10 0 1 0 12 2zm0 18a8 8 0 0 1-4.1-1.1l-.3-.2-2.9.8.8-2.8-.2-.3A8 8 0 1 1 12 20zm4.5-5.8c-.2-.1-1.4-.7-1.6-.8s-.4-.1-.6.1-.6.8-.8 1-.3.2-.5.1a6.5 6.5 0 0 1-1.9-1.2 7.2 7.2 0 0 1-1.3-1.7c-.1-.2 0-.4.1-.5l.4-.5a2 2 0 0 0 .3-.5.5.5 0 0 0 0-.5l-.8-1.9c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.7 11.7 0 0 0 4.5 4 5.4 5.4 0 0 0 3.3.6 2.8 2.8 0 0 0 1.9-1.3 2.3 2.3 0 0 0 .2-1.3c-.1-.1-.2-.2-.4-.3z"/></svg>',
  facebook: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13.5 21v-8h2.7l.4-3.1h-3.1V7.9c0-.9.3-1.5 1.6-1.5h1.6V3.6A22 22 0 0 0 14.3 3.5c-2.4 0-4 1.4-4 4.1v2.3H7.6V13h2.7v8z"/></svg>',
  instagram: svgWrap('<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17" cy="7" r="1"/>'),
  tiktok: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M16.5 3h-2.7v11.6a2.4 2.4 0 1 1-1.7-2.3V9.5a5.1 5.1 0 1 0 4.4 5v-5a6 6 0 0 0 3.5 1.1V7.9a3.4 3.4 0 0 1-3.5-3.4z"/></svg>',
  fridge: svgWrap('<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M6 10h12"/><path d="M9 5.5v2"/><path d="M9 12.5v3"/>'),
  freezer: svgWrap('<rect x="2.5" y="6" width="19" height="13" rx="2"/><path d="M2.5 10.5h19"/><path d="M17.5 12.8v3.4"/>'),
  washer: svgWrap('<rect x="4" y="2" width="16" height="20" rx="2"/><circle cx="12" cy="13.5" r="5"/><circle cx="12" cy="6" r="1"/>'),
  ac: svgWrap('<rect x="2" y="5" width="20" height="8" rx="2"/><path d="M6 9.5h12"/><path d="M7 16c0 1.5 1 2.5 2.5 2.5"/><path d="M12 16c0 1.5 1 2.5 2.5 2.5"/>'),
  cooker: svgWrap('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1.6"/><circle cx="16" cy="8" r="1.6"/><path d="M6 13h12"/><path d="M9 17h6"/>'),
  heater: svgWrap('<rect x="7" y="2" width="10" height="20" rx="4"/><circle cx="12" cy="14" r="2"/><path d="M12 6v3"/>'),
  grid: svgWrap('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  rows: svgWrap('<path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/>'),
  micro: svgWrap('<rect x="2" y="5" width="20" height="14" rx="2"/><rect x="6" y="9" width="9" height="6" rx="1"/><circle cx="18" cy="12" r="1"/>')
};
const icon = (n) => ICONS[n] || "";

/* ---------------- shared chrome ---------------- */
function topbar() {
  return `<div class="topbar">
    <div class="container topbar-in">
      <span class="topbar-tag">${icon("truck")}<span>${esc(config.site.deliveryNote)}</span></span>
      <a class="topbar-phone" href="${waLink("السلام عليكم، عايز أستفسر عن " + config.site.nameFull)}" target="_blank" rel="noopener">${icon("whatsapp")}واتساب ${esc(config.site.whatsappDisplay)}</a>
    </div>
  </div>`;
}

function header(activeCat = "") {
  const chips = config.categories.map((c) =>
    `<a class="chip${activeCat === c.id ? " is-active" : ""}" href="/products?cat=${c.id}">${esc(c.name)}</a>`).join("");
  return `<header class="site-header">
  ${topbar()}
  <div class="header-main">
    <div class="container header-in">
      <a class="logo" href="/">
        <span class="logo-img"><img src="/img/logo.jpg" alt="شعار ${esc(config.site.name)}"></span>
        <span class="logo-text">
          <span class="logo-name">${esc(config.site.name)}</span>
          <span class="logo-sub">${esc(config.site.tagline)}</span>
        </span>
      </a>
      <div class="header-actions">
        <a class="cat-link" href="/catalog">${icon("rows")} كتالوج</a>
        <a class="icon-btn" href="/cart" aria-label="السلة">
          ${icon("cart")}
          <span class="cart-count" data-cart-count style="display:none">0</span>
        </a>
      </div>
    </div>
  </div>
  <nav class="catnav" aria-label="الأقسام">
    <div class="container"><div class="catnav-scroll">
      <a class="chip${activeCat ? "" : " is-active"}" href="/products">كل المنتجات</a>${chips}
    </div></div>
  </nav>
</header>`;
}

function footer() {
  const catLinks = config.categories.map((c) => `<a href="/products?cat=${c.id}">${esc(c.name)}</a>`).join("");
  const branchLinks = config.branches.map((b) =>
    `<a href="tel:${esc(b.phoneHref)}">${esc(b.name)}: ${esc(b.phone)}</a>`).join("");
  return `<footer class="site-footer">
  <div class="container">
    <div class="footer-grid">
      <div class="footer-brand">
        <span class="logo-name">${esc(config.site.nameFull)}</span>
        <p>${esc(config.site.tagline)}</p>
        <div class="footer-col" style="margin-top:10px">${branchLinks}</div>
      </div>
      <div class="footer-col"><b>الأقسام</b>${catLinks}</div>
      <div class="footer-col">
        <b>المعرض</b>
        <a href="/catalog">كتالوج المنتجات</a>
        <a href="/about">من نحن</a>
        <a href="/faq">الأسئلة الشائعة</a>
        <a href="/contact">اتصل بنا</a>
        <a href="/returns">سياسة الاسترجاع</a>
      </div>
      <div class="footer-col">
        <b>تواصل</b>
        <a href="${waLink("السلام عليكم، عايز أستفسر عن " + config.site.nameFull)}" target="_blank" rel="noopener">واتساب: ${esc(config.site.whatsappDisplay)}</a>
        <a href="/products">كل المنتجات</a>
        <a href="/cart">السلة</a>
        <span style="display:block;padding:3px 0;color:#7fa39a">${esc(config.site.hours)}</span>
      </div>
    </div>
    <div class="footer-bottom">
      <span>© ${new Date().getFullYear()} ${esc(config.site.nameFull)} — كل الحقوق محفوظة</span>
      <span>${esc(config.site.deliveryNote)}</span>
    </div>
  </div>
</footer>`;
}

function fab() {
  return `<a class="fab" href="${waLink("السلام عليكم، عايز أستفسر عن " + config.site.nameFull)}" target="_blank" rel="noopener" aria-label="تواصل على واتساب">${icon("whatsapp")}</a>`;
}

function layout({ title, page, body, activeCat = "", scripts = "" }) {
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="theme-color" content="#111111">
<link rel="icon" href="/img/favicon.png">
<link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/style.css">
</head>
<body data-page="${page}">
${header(activeCat)}
<main>${body}</main>
${footer()}
${fab()}
<script>window.SITE_WA=${JSON.stringify(config.site.whatsapp)};</script>
<script src="/js/cart.js"></script>${scripts}
</body>
</html>`;
}

/* ---------------- product card ---------------- */
function productCard(p) {
  const cat = catById(p.category);
  const save = savePct(p);
  return `<article class="p-card">
    <a class="p-media" href="/product/${p.id}">
      <img src="${esc(imgOf(p))}" alt="${esc(p.name)}" loading="lazy">
      <div class="p-badges">
        <span class="badge ${condClass(p.condition)}">${esc(condName(p.condition))}</span>
        ${save ? `<span class="badge" style="background:#fff3e0;color:#8a5a12;border-color:transparent">خصم ${save}%</span>` : ""}
      </div>
    </a>
    <div class="p-body">
      <span class="p-cat">${esc(cat.name)}${p.brand ? " · " + esc(p.brand) : ""}</span>
      <a class="p-name" href="/product/${p.id}">${esc(p.name)}</a>
      <div class="p-price-row">
        <span class="p-price">${money(p.price)}</span>
        ${p.old_price ? `<span class="p-old">${money(p.old_price)}</span>` : ""}
      </div>
      <button class="p-add" data-add="${p.id}" data-name="${esc(p.name)}" data-price="${p.price}" data-img="${esc(imgOf(p))}">${icon("plus")} أضف للسلة</button>
    </div>
  </article>`;
}

module.exports = { esc, money, catById, waLink, condName, condClass, savePct, imgOf, photosOf, icon, layout, productCard, topbar, header, footer, fab, ICONS };
