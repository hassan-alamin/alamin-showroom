const config = require("../config");
const R = require("../lib/render");
const { esc, money, catById, waLink, condName, condClass, savePct, imgOf, photosOf, icon, layout, productCard } = R;

const S = config.site;
const WA_GENERAL = () => waLink("السلام عليكم، عايز أستفسر عن " + S.nameFull);

function parseSpecs(raw) {
  return String(raw || "").split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
    const i = line.indexOf(":");
    return i > 0 ? [line.slice(0, i).trim(), line.slice(i + 1).trim()] : [line, ""];
  }).filter((r) => r[0]);
}

/* ============================ الرئيسية ============================ */
function home(products) {
  const offers = S.offers.map((o) => `
    <div class="offer-card">
      <strong>${esc(o.title)}</strong>
      <span>${esc(o.text)}</span>
      <em>${esc(o.tag)}</em>
    </div>`).join("");

  const cats = config.categories.map((c) => `
    <a class="cat-card" href="/products?cat=${c.id}">
      <span class="cat-ico">${icon(c.icon)}</span>
      <b>${esc(c.name)}</b>
      <small>${esc(c.desc)}</small>
    </a>`).join("");

  const grid = products.length
    ? products.map(productCard).join("")
    : `<div class="empty" style="grid-column:1/-1"><b>مفيش منتجات معروضة دلوقتي</b>المنتجات هتظهر هنا أول ما تتضاف من لوحة التحكم.</div>`;

  const branches = config.branches.map((b) => `
    <article class="branch-card">
      <div class="branch-top"><span class="branch-ico">${icon("store")}</span><b>${esc(b.name)}</b></div>
      <p class="branch-addr">${icon("pin")}<span>${esc(b.address)}</span></p>
      <a class="branch-phone" href="tel:${esc(b.phoneHref)}">
        <span class="branch-phone-label">${esc(b.phoneLabel)}</span>
        <span class="branch-phone-num">${esc(b.phone)}</span>
      </a>
    </article>`).join("");

  const body = `
  <section class="hero">
    <div class="container hero-in">
      <div class="hero-copy">
        <span class="hero-eyebrow"><span class="dot"></span> الإسكندرية – طوسون · فرعين</span>
        <h1>${S.heroTitle}</h1>
        <p>${esc(S.heroText)}</p>
        <div class="hero-actions">
          <a class="btn btn-accent" href="/products">اتفرج على المنتجات</a>
          <a class="btn btn-ghost" href="${WA_GENERAL()}" target="_blank" rel="noopener" style="color:#fff;border-color:rgba(255,255,255,.35)">اطلب على واتساب</a>
        </div>
        <div class="hero-stats">
          <div class="hero-stat"><b>2</b><span>فرعين في طوسون</span></div>
          <div class="hero-stat"><b>3</b><span>حالات: فرز أول لـ كسر زيرو</span></div>
          <div class="hero-stat"><b>واتساب</b><span>الطلب والتأكيد</span></div>
        </div>
      </div>
      <div class="hero-art">
        <div class="hero-card">
          <h3>إزاي بتشتري من ${esc(S.name)}؟</h3>
          <ul>
            <li><span class="ic">${icon("tag")}</span> كل جهاز مكتوب عليه حالته وسعره بوضوح</li>
            <li><span class="ic">${icon("eye")}</span> تعاين الجهاز بنفسك في أي فرع</li>
            <li><span class="ic">${icon("whatsapp")}</span> تحجز وتأكد الطلب على واتساب</li>
            <li><span class="ic">${icon("truck")}</span> ${esc(S.deliveryNote)}</li>
          </ul>
        </div>
      </div>
    </div>
  </section>

  <section class="offers">
    <div class="container">
      <div class="section-head" style="margin-bottom:10px">
        <div><h2 style="font-size:17px">عروض المعرض</h2></div>
        <a class="link-more" href="${WA_GENERAL()}" target="_blank" rel="noopener">اسأل على العرض ${icon("arrow")}</a>
      </div>
      <div class="offers-scroll">${offers}</div>
    </div>
  </section>

  <section class="section">
    <div class="container">
      <div class="section-head">
        <div><h2>تسوق حسب القسم</h2><p>كل اللي البيت محتاجه من الأجهزة</p></div>
        <a class="link-more" href="/products">كل المنتجات ${icon("arrow")}</a>
      </div>
      <div class="cats">${cats}</div>
    </div>
  </section>

  <section class="section" style="padding-top:0">
    <div class="container">
      <div class="section-head">
        <div><h2>وصل حديثاً</h2><p>أجهزة مختارة من المعرض</p></div>
        <a class="link-more" href="/products">شوف الكل ${icon("arrow")}</a>
      </div>
      <div class="grid-products">${grid}</div>
    </div>
  </section>

  <section class="features">
    <div class="container features-in">
      <div class="feature"><span class="feature-ico">${icon("tag")}</span>
        <div><b>حالة الجهاز واضحة</b><span>كل جهاز مكتوب عليه حالته: فرز أول، فرز تاني، أو كسر زيرو.</span></div></div>
      <div class="feature"><span class="feature-ico">${icon("eye")}</span>
        <div><b>تعاين في المعرض</b><span>تقدر تشوف الجهاز بنفسك في أي فرع قبل الحجز.</span></div></div>
      <div class="feature"><span class="feature-ico">${icon("truck")}</span>
        <div><b>${esc(S.deliveryNote)}</b><span>الشحن جوه إسكندرية، والتوصيل بيتحدد حسب المكان.</span></div></div>
    </div>
  </section>

  <section class="section" id="contact">
    <div class="container">
      <div class="contact-panel">
        <div class="contact-head">
          <h2>${icon("pin")} <span>${esc(S.branchesTitle)}</span></h2>
          <p class="contact-sub">${esc(S.contactTitle)}</p>
          <div class="contact-meta">
            <span>${icon("clock")} مواعيد العمل: ${esc(S.hours)}</span>
            <span class="ship">${icon("truck")} ${esc(S.deliveryNote)}</span>
          </div>
        </div>
        <div class="branches">${branches}</div>
        <div class="contact-foot">
          <a class="btn btn-accent" href="${WA_GENERAL()}" target="_blank" rel="noopener">${icon("whatsapp")} واتساب: ${esc(S.whatsappDisplay)}</a>
          <a class="btn btn-ghost" href="/contact" style="color:#fff;border-color:rgba(255,255,255,.3)">صفحة التواصل</a>
        </div>
      </div>
    </div>
  </section>`;

  return layout({ title: `${S.nameFull} — ${S.tagline}`, page: "home", body });
}

/* ============================ كل المنتجات ============================ */
function qs(params) {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== "" && v !== undefined && v !== null) p.set(k, v); });
  const s = p.toString();
  return s ? "?" + s : "";
}

function listing(products, opts) {
  const { cat, q, brand, min, max, sort, view, brands } = opts;
  const activeCat = catById(cat);
  const params = { cat, q, brand, min, max, sort, view };

  const chips = [{ id: "", name: "الكل" }, ...config.categories].map((c) =>
    `<a class="chip${(cat || "") === c.id ? " is-active" : ""}" href="/products${qs({ ...params, cat: c.id })}">${esc(c.name)}</a>`).join("");

  const brandOpts = ['<option value="">كل الماركات</option>']
    .concat(brands.map((b) => `<option value="${esc(b)}"${brand === b ? " selected" : ""}>${esc(b)}</option>`)).join("");

  const grid = products.length
    ? products.map(productCard).join("")
    : `<div class="empty" style="grid-column:1/-1"><b>مفيش منتجات بالبحث ده</b>جرّب قسم تاني أو فلتر أوسع.</div>`;

  const body = `
  <div class="container page-head">
    <div class="crumbs"><a href="/">الرئيسية</a><span>/</span><span>${esc(cat ? activeCat.name : "كل المنتجات")}</span></div>
    <h1>${esc(cat ? activeCat.name : "كل المنتجات")}</h1>
  </div>
  <div class="container">
    <form class="toolbar" method="get" action="/products">
      <input type="hidden" name="cat" value="${esc(cat || "")}">
      <input type="hidden" name="view" value="${esc(view || "")}">
      <div class="search-wrap">${icon("search")}
        <input id="search-input" type="search" name="q" value="${esc(q || "")}" placeholder="دوّر على جهاز أو ماركة..." aria-label="بحث">
      </div>
      <div class="filters">
        <label class="sel brand"><span>الماركة</span><select name="brand">${brandOpts}</select></label>
        <label class="sel"><span>السعر من</span><input type="number" name="min" min="0" step="50" value="${esc(min || "")}" placeholder="0" inputmode="numeric"></label>
        <label class="sel"><span>السعر لـ</span><input type="number" name="max" min="0" step="50" value="${esc(max || "")}" placeholder="بأي سعر" inputmode="numeric"></label>
        <label class="sel"><span>ترتيب</span>
          <select name="sort">
            <option value=""${!sort ? " selected" : ""}>الافتراضي</option>
            <option value="asc"${sort === "asc" ? " selected" : ""}>الأرخص</option>
            <option value="desc"${sort === "desc" ? " selected" : ""}>الأغلى</option>
          </select></label>
        <button class="btn btn-primary btn-sm filter-apply" type="submit">تطبيق الفلتر</button>
      </div>
    </form>

    <div class="list-bar">
      <div class="catnav-scroll" style="padding:0">${chips}</div>
      <div class="view-toggle">
        <a class="${view === "list" ? "" : "is-active"}" href="/products${qs({ ...params, view: "" })}" aria-label="عرض شبكة">${icon("grid")}</a>
        <a class="${view === "list" ? "is-active" : ""}" href="/products${qs({ ...params, view: "list" })}" aria-label="عرض قائمة">${icon("rows")}</a>
      </div>
    </div>

    <p class="result-count">${products.length} منتج</p>
    <div class="grid-products${view === "list" ? " list-view" : ""}" style="padding-bottom:20px">${grid}</div>
  </div>`;

  return layout({ title: `${cat ? activeCat.name : "كل المنتجات"} — ${S.nameFull}`, page: "products", body, activeCat: cat || "" });
}

/* ============================ صفحة المنتج ============================ */
/* ============================ صور المنتج ============================
   كل جهاز معاه صور من بره ومن جوه. أول صورة هي الغلاف، وتحتها مصغرات
   بتغيّر الصورة الكبيرة، والصورة الكبيرة بتتفتح على الشاشة كلها. */
function productGallery(p) {
  const photos = photosOf(p);
  const source = photos[0] || "/img/no-image.svg";
  const zoomable = photos.length > 0 && /^(?:https?:\/\/|\/(?!\/))/i.test(source);

  const mainImg = `<img id="product-photo-main" src="${esc(source)}" alt="${esc(p.name)}">`;
  const media = zoomable
    ? `<a id="product-photo-link" class="pdp-media" href="${esc(source)}"
         style="display:block;cursor:zoom-in" aria-label="كبّر صورة ${esc(p.name)}">
        ${mainImg}
        <span aria-hidden="true" style="position:absolute;inset-inline-end:12px;bottom:12px;padding:4px 12px;border-radius:999px;background:#111;color:#fff;font-weight:700">كبّر الصورة</span>
      </a>`
    : `<div class="pdp-media">${mainImg}</div>`;

  const thumbs = photos.length > 1
    ? `<div class="pdp-thumbs">${photos.map((url, i) =>
        `<button type="button" class="thumb${i === 0 ? " is-on" : ""}" data-photo="${esc(url)}" aria-label="صورة ${i + 1} من ${photos.length}"><img src="${esc(url)}" alt="" loading="lazy"></button>`).join("")}</div>`
    : "";

  const dialog = zoomable
    ? `<dialog id="product-photo-dialog" aria-label="صورة ${esc(p.name)}"
      style="width:100%;height:100%;max-width:none;max-height:none;margin:0;border:0;background:#111;color:#fff;padding:max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));overflow:hidden">
      <div style="height:100%;display:grid;grid-template-rows:auto minmax(0,1fr);gap:10px">
        <form method="dialog" style="justify-self:end">
          <button type="submit" autofocus class="btn btn-accent" style="min-height:44px">إغلاق الصورة <span aria-hidden="true">×</span></button>
        </form>
        <img id="product-photo-full" src="${esc(source)}" alt="${esc(p.name)}" style="width:100%;height:100%;object-fit:contain">
      </div>
    </dialog>`
    : "";

  return media + thumbs + dialog;
}

const productPhotoScript = `<script>
  (() => {
    const link = document.getElementById('product-photo-link');
    const dialog = document.getElementById('product-photo-dialog');
    const main = document.getElementById('product-photo-main');
    const full = document.getElementById('product-photo-full');
    const thumbs = Array.prototype.slice.call(document.querySelectorAll('[data-photo]'));
    const show = (url) => {
      if (main) main.src = url;
      if (full) full.src = url;
      if (link) link.href = url;
      thumbs.forEach((b) => b.classList.toggle('is-on', b.getAttribute('data-photo') === url));
    };
    thumbs.forEach((b) => b.addEventListener('click', () => show(b.getAttribute('data-photo'))));
    if (!link || !dialog || typeof dialog.showModal !== 'function') return;
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', (event) => {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (!dialog.open) dialog.showModal();
    });
    dialog.addEventListener('close', () => link.focus({ preventScroll: true }));
  })();
</script>`;

function product(p, related) {
  const cat = catById(p.category);
  const save = savePct(p);
  const specs = parseSpecs(p.specs);
  const rel = related.length ? related.map(productCard).join("") : "";
  const body = `
  <div class="container page-head">
    <div class="crumbs">
      <a href="/">الرئيسية</a><span>/</span>
      <a href="/products?cat=${esc(p.category)}">${esc(cat.name)}</a><span>/</span>
      <span>${esc(p.name)}</span>
    </div>
  </div>
  <div class="container">
    <div class="pdp">
      <div>
        ${productGallery(p)}
      </div>
      <div class="pdp-info">
        <div class="pdp-meta">
          <span class="badge ${condClass(p.condition)}">${esc(condName(p.condition))}</span>
          <span class="badge">${esc(cat.name)}</span>
          ${p.brand ? `<span class="badge">${esc(p.brand)}</span>` : ""}
        </div>
        <h1>${esc(p.name)}</h1>
        <div class="pdp-price">
          <b>${money(p.price)}</b>
          ${p.old_price ? `<s>${money(p.old_price)}</s>` : ""}
          ${save ? `<span class="save">وفّر ${save}%</span>` : ""}
        </div>
        ${p.description ? `<p class="pdp-desc">${esc(p.description).replace(/\n/g, "<br>")}</p>` : ""}

        <div class="specs">
          <h3>المواصفات</h3>
          <table>
            <tr><td>الحالة</td><td>${esc(condName(p.condition))}</td></tr>
            <tr><td>القسم</td><td>${esc(cat.name)}</td></tr>
            ${p.brand ? `<tr><td>الماركة</td><td>${esc(p.brand)}</td></tr>` : ""}
            ${p.model ? `<tr><td>الموديل</td><td>${esc(p.model)}</td></tr>` : ""}
            ${specs.map(([k, v]) => v
              ? `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`
              : `<tr><td colspan="2">${esc(k)}</td></tr>`).join("")}
            <tr><td>الشحن</td><td>${esc(S.deliveryNote)}</td></tr>
          </table>
        </div>

        <div class="pdp-buy">
          <div class="qty">
            <button type="button" data-qty="-1" aria-label="تقليل">−</button>
            <input id="qty-input" type="number" value="1" min="1" max="99" inputmode="numeric" aria-label="الكمية">
            <button type="button" data-qty="1" aria-label="زيادة">+</button>
          </div>
          <button class="btn btn-primary" id="add-btn"
            data-add="${p.id}" data-name="${esc(p.name)}" data-price="${p.price}" data-img="${esc(imgOf(p))}">
            ${icon("cart")} أضف للسلة
          </button>
        </div>
        <div class="pdp-buy" style="margin-top:10px">
          <a class="btn btn-accent btn-block" href="${waLink(`السلام عليكم، عايز أستفسر عن: ${p.name} — ${money(p.price)} (${condName(p.condition)}) من ${S.nameFull}.`)}" target="_blank" rel="noopener">${icon("whatsapp")} اطلبه على واتساب</a>
        </div>

        <div class="pdp-trust">
          <div>${icon("eye")} تعاين الجهاز في المعرض قبل الحجز</div>
          <div>${icon("truck")} ${esc(S.deliveryNote)}</div>
          <div>${icon("whatsapp")} التأكيد والسعر النهائي على واتساب</div>
        </div>
      </div>
    </div>
  </div>
  ${rel ? `<section class="section">
    <div class="container">
      <div class="section-head"><div><h2>من نفس القسم</h2><p>أجهزة تانية ممكن تعجبك</p></div>
      <a class="link-more" href="/products?cat=${esc(p.category)}">شوف الكل ${icon("arrow")}</a></div>
      <div class="grid-products">${rel}</div>
    </div>
  </section>` : ""}`;

  return layout({ title: `${p.name} — ${S.nameFull}`, page: "product", body, activeCat: p.category, scripts: productPhotoScript });
}

/* ============================ السلة ============================ */
function cart() {
  const body = `
  <div class="container page-head">
    <div class="crumbs"><a href="/">الرئيسية</a><span>/</span><span>السلة</span></div>
    <h1>السلة</h1>
  </div>
  <div class="container" style="padding-bottom:20px">
    <div id="cart-root"><div class="cart-empty"><b>جاري التحميل…</b><p>لحظة واحدة.</p></div></div>
  </div>
  <script id="cart-config" type="application/json">${JSON.stringify({
    whatsapp: S.whatsapp,
    nameFull: S.nameFull,
    deliveryNote: S.deliveryNote,
    deliveryFeeLabel: "حسب المكان"
  })}</script>`;
  return layout({ title: `السلة — ${S.nameFull}`, page: "cart", body });
}

/* ============================ صفحات ثابتة ============================ */
function prose(title, crumb, html) {
  const body = `
  <div class="container page-head">
    <div class="crumbs"><a href="/">الرئيسية</a><span>/</span><span>${esc(crumb)}</span></div>
    <h1>${esc(title)}</h1>
  </div>
  <div class="container" style="padding-bottom:24px"><div class="prose">${html}</div></div>`;
  return layout({ title: `${title} — ${S.nameFull}`, page: "static", body });
}

function about() {
  const branches = config.branches.map((b) =>
    `<li><b>${esc(b.name)}</b> — ${esc(b.address)}<br>تليفون: <a href="tel:${esc(b.phoneHref)}">${esc(b.phone)}</a></li>`).join("");
  return prose("من نحن", "من نحن", `
    <p><b>${esc(S.nameFull)}</b></p>
    <p>عندنا فرعين في طوسون بالإسكندرية، وبنبيع أجهزة كهربائية بحالات مختلفة: فرز أول، فرز تاني، وكسر زيرو.</p>
    <p>كل جهاز بنكتب عليه حالته وسعره بوضوح، وتقدر تعاينه بنفسك في المعرض قبل ما تحجز. الطلب والتأكيد بيتم على واتساب، والشحن داخل إسكندرية بس.</p>
    <h2>الفروع</h2>
    <ul>${branches}</ul>
    <h2>مواعيد العمل</h2>
    <p>${esc(S.hours)}</p>
    <h2>الشحن</h2>
    <p>${esc(S.deliveryNote)} — والتوصيل بيتحدد حسب المكان.</p>
    <p style="margin-top:18px"><a class="btn btn-primary" href="${WA_GENERAL()}" target="_blank" rel="noopener">${icon("whatsapp")} كلمنا على واتساب</a></p>
  `);
}

function faq() {
  const items = [
    ["إيه معنى فرز أول وفرز تاني وكسر زيرو؟",
     config.conditions.map((c) => `${c}: ${config.conditionNotes[c]}`).join(". ") + "."],
    ["إزاي أطلب؟",
     "اختار المنتج، ضيفه للسلة، وابعت الطلب على واتساب. بنأكدلك السعر والتوفر والتوصيل قبل أي حاجة."],
    ["بتشحنوا خارج إسكندرية؟",
     `${S.deliveryNote}.`],
    ["أقدر أشوف الجهاز قبل ما أشتري؟",
     "أيوه، تعاينه بنفسك في أي فرع من فروعنا في طوسون."],
    ["مواعيد العمل إيه؟",
     `${S.hours}.`],
    ["الأسعار على الموقع نهائية؟",
     "السعر المكتوب هو سعر المعرض، والتأكيد النهائي بيتم على واتساب مع التوصيل."],
    ["في استرجاع أو استبدال؟",
     config.policy.returns]
  ];
  return prose("الأسئلة الشائعة", "الأسئلة الشائعة",
    items.map(([q, a]) => `<div class="faq-item"><h3>${esc(q)}</h3><p>${esc(a)}</p></div>`).join(""));
}

function contact() {
  const branches = config.branches.map((b) => `
    <article class="branch-card light">
      <div class="branch-top"><span class="branch-ico">${icon("store")}</span><b>${esc(b.name)}</b></div>
      <p class="branch-addr">${icon("pin")}<span>${esc(b.address)}</span></p>
      <a class="branch-phone" href="tel:${esc(b.phoneHref)}">
        <span class="branch-phone-label">${esc(b.phoneLabel)}</span>
        <span class="branch-phone-num">${esc(b.phone)}</span>
      </a>
    </article>`).join("");
  return prose("اتصل بنا", "اتصل بنا", `
    <p>${esc(S.contactTitle)} — كلمنا على أي فرع أو على واتساب.</p>
    <div class="branches contact-branches">${branches}</div>
    <h2>واتساب</h2>
    <p><a class="btn btn-accent" href="${WA_GENERAL()}" target="_blank" rel="noopener">${icon("whatsapp")} ${esc(S.whatsappDisplay)}</a></p>
    <h2>مواعيد العمل</h2>
    <p>${esc(S.hours)}</p>
    <h2>الشحن</h2>
    <p>${esc(S.deliveryNote)}.</p>
  `);
}

function returnsPage() {
  return prose("سياسة الاسترجاع", "سياسة الاسترجاع", `
    <p>${esc(config.policy.returns)}</p>
    <h2>قبل ما تحجز</h2>
    <p>اسأل عن حالة الجهاز بالظبط وإيه اللي بيشمله الاسترجاع، وإحنا هنوضّحلك قبل التأكيد.</p>
    <p style="margin-top:18px"><a class="btn btn-primary" href="${WA_GENERAL()}" target="_blank" rel="noopener">${icon("whatsapp")} اسأل على واتساب</a></p>
  `);
}

/* ============================ 404 ============================ */
function notFound() {
  const body = `<div class="container" style="padding:40px 14px">
    <div class="cart-empty"><b>الصفحة مش موجودة</b><p>يمكن الرابط قديم أو المنتج اتشال.</p>
    <a class="btn btn-primary" href="/">رجوع للرئيسية</a></div>
  </div>`;
  return layout({ title: `مش موجود — ${S.nameFull}`, page: "404", body });
}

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
      <a href="/" target="_blank" rel="noopener">الموقع</a>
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

function adminProducts(products, flash) {
  const rows = products.length
    ? products.map((p) => `<div class="arow">
        <img src="${esc(imgOf(p))}" alt="">
        <div class="arow-main">
          <b>${esc(p.name)}</b>
          <span>${esc(catById(p.category).name)}${p.brand ? " · " + esc(p.brand) : ""} · ${esc(condName(p.condition))}</span>
        </div>
        <div class="arow-price">${money(p.price)}</div>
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
            <div class="field"><label for="price">السعر (ج.م) *</label>
              <input id="price" name="price" type="number" min="0" step="1" value="${esc(p.price)}" required inputmode="numeric"></div>
            <div class="field"><label for="old_price">السعر قبل الخصم</label>
              <input id="old_price" name="old_price" type="number" min="0" step="1" value="${esc(p.old_price || "")}" inputmode="numeric" placeholder="اختياري"></div>
          </div>
          <div class="grid-2">
            <div class="field"><label for="condition">الحالة *</label>
              <select id="condition" name="condition" required>${conds}</select></div>
            <div class="field"><label for="model">الموديل</label>
              <input id="model" name="model" value="${esc(p.model || "")}" maxlength="60" placeholder="مثال: SJ-58C"></div>
          </div>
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

module.exports = { home, listing, product, cart, about, faq, contact, returnsPage, notFound, adminLogin, adminProducts, adminForm };
