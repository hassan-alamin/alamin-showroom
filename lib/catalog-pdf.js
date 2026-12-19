/* ============================================================================
   كتالوج PDF — lib/catalog-pdf.js
   ----------------------------------------------------------------------------
   Builds the catalog PDF from whatever is in the products table, so the file is
   never out of date: the same products, prices, discounts and photos the admin
   manages are the ones that print.

   Everything about the shop (name, tagline, branches, phones, hours, shipping
   note, categories, conditions, offers) comes from config.js — nothing about
   the shop is hardcoded here.

   Arabic: pdfkit shapes a single word correctly, so lib/pdf-text.js places the
   words itself (right to left, real spaces, mirrored brackets). See that file
   for why.

   The pages:
     1  الغلاف        logo, name, WhatsApp in the middle, the two branches
     2  عن المعرض      about, the shop's categories, offers, how to buy
     3  حالات الأجهزة   what فرز أول / فرز تاني / كسر زيرو mean
     4+ المنتجات       two products per page
     -  الفروع        addresses, phones, hours, shipping
   ========================================================================== */
const fs = require("fs");
const path = require("path");
const PDFDocument = require("pdfkit");

const config = require("../config");
const R = require("./render");

const PROD_COUNT = { one: "منتج واحد", two: "منتجان", few: "منتجات", many: "منتج" };
const { TextEngine, arCount } = require("./pdf-text");

const S = config.site;
const CATS = config.categories;

const PAGE = { w: 595.28, h: 841.89 };
const M = 40;
const CW = PAGE.w - M * 2;

const C = {
  bg: "#0B0B0C",
  card: "#151517",
  card2: "#1C1C1F",
  gold: "#D4AF37",
  goldSoft: "#EBD79A",
  text: "#F4EFE4",
  muted: "#B4ADA1",
  dim: "#8C8579",
  black: "#0B0B0C"
};

/* ---------- fonts ---------- */
function fontFile(name) {
  const roots = [path.join(__dirname, "..", "public", "fonts"), path.join(process.cwd(), "public", "fonts")];
  for (const root of roots) {
    const p = path.join(root, name);
    if (fs.existsSync(p)) return p;
  }
  throw new Error("ملف الخط مش موجود: public/fonts/" + name);
}

function registerFonts(doc) {
  doc.registerFont("reg", fontFile("Cairo-Regular.ttf"));
  doc.registerFont("bold", fontFile("Cairo-Bold.ttf"));
  doc.registerFont("black", fontFile("Cairo-Black.ttf"));
}

/* ---------- drawing helpers ---------- */
function panel(doc, x, y, w, h, { fill = C.card, stroke = null, lw = 1, r = 14 } = {}) {
  doc.save();
  doc.roundedRect(x, y, w, h, r);
  if (fill) doc.fill(fill);
  if (stroke) {
    doc.lineWidth(lw).strokeColor(stroke).stroke();
  }
  doc.restore();
}

function rule(doc, x, y, w, { color = C.gold, alpha = 0.3, lw = 1 } = {}) {
  doc.save().opacity(alpha).lineWidth(lw).strokeColor(color).moveTo(x, y).lineTo(x + w, y).stroke().restore();
}

function pill(doc, T, text, { x, y, h = 24, weight = "bold", size = 10.5, bg = C.gold, fg = C.black, border = null, padX = 12, align = "left" } = {}) {
  const w = T.width(text, weight, size) + padX * 2;
  const left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  doc.save();
  doc.roundedRect(left, y, w, h, h / 2);
  if (bg) doc.fill(bg);
  if (border) doc.lineWidth(1).strokeColor(border).stroke();
  doc.restore();
  T.drawLine(text, { x: left + padX, y: y + (h - size * 1.34) / 2 + size * 0.18, width: w - padX * 2, weight, size, color: fg, align: "center" });
  return w;
}

/* the small appliance drawings used when a product has no photo to embed */
function applianceGlyph(doc, catId, x, y, w, h, color = C.gold) {
  doc.save().lineWidth(2.2).strokeColor(color).fillColor(color);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const u = Math.min(w, h) * 0.28;
  if (catId === "fridges") {
    doc.roundedRect(cx - u * 0.7, cy - u * 1.5, u * 1.4, u * 3, 6).stroke();
    doc.moveTo(cx - u * 0.7, cy - u * 0.35).lineTo(cx + u * 0.7, cy - u * 0.35).stroke();
    doc.moveTo(cx + u * 0.4, cy - u * 1.1).lineTo(cx + u * 0.4, cy - u * 0.65).stroke();
  } else if (catId === "freezers") {
    /* chest freezer: wide box with a lid line and a handle */
    doc.roundedRect(cx - u * 1.7, cy - u * 0.9, u * 3.4, u * 1.9, 6).stroke();
    doc.moveTo(cx - u * 1.7, cy - u * 0.15).lineTo(cx + u * 1.7, cy - u * 0.15).stroke();
    doc.moveTo(cx + u * 1.1, cy + u * 0.15).lineTo(cx + u * 1.1, cy + u * 0.7).stroke();
  } else if (catId === "washers") {
    doc.roundedRect(cx - u * 1.3, cy - u * 1.4, u * 2.6, u * 2.8, 6).stroke();
    doc.circle(cx, cy + u * 0.35, u * 0.72).stroke();
    doc.circle(cx - u * 0.85, cy - u * 1.0, u * 0.12).fill();
  } else if (catId === "ac") {
    doc.roundedRect(cx - u * 1.7, cy - u * 0.75, u * 3.4, u * 1.2, 5).stroke();
    doc.moveTo(cx - u * 1.2, cy - u * 0.15).lineTo(cx + u * 1.2, cy - u * 0.15).stroke();
    doc.moveTo(cx - u * 0.6, cy + u * 0.9).lineTo(cx - u * 0.3, cy + u * 1.5).stroke();
    doc.moveTo(cx + u * 0.6, cy + u * 0.9).lineTo(cx + u * 0.3, cy + u * 1.5).stroke();
  } else if (catId === "cookers") {
    doc.roundedRect(cx - u * 1.4, cy - u * 1.3, u * 2.8, u * 2.6, 5).stroke();
    doc.circle(cx - u * 0.6, cy - u * 0.6, u * 0.22).fill();
    doc.circle(cx + u * 0.6, cy - u * 0.6, u * 0.22).fill();
    doc.moveTo(cx - u * 0.9, cy + u * 0.5).lineTo(cx + u * 0.9, cy + u * 0.5).stroke();
  } else if (catId === "heaters") {
    doc.roundedRect(cx - u * 0.8, cy - u * 1.5, u * 1.6, u * 3, u * 0.8).stroke();
    doc.circle(cx, cy + u * 0.35, u * 0.35).stroke();
    doc.moveTo(cx, cy - u * 0.9).lineTo(cx, cy - u * 0.3).stroke();
  } else {
    doc.roundedRect(cx - u * 1.7, cy - u * 0.95, u * 3.4, u * 1.9, 5).stroke();
    doc.roundedRect(cx - u * 1.2, cy - u * 0.5, u * 1.6, u * 1.0, 3).stroke();
    doc.circle(cx + u * 1.1, cy, u * 0.14).fill();
  }
  doc.restore();
}

/* ---------- images ---------- */
const IMAGE_TIMEOUT = 6000;

async function fetchImage(url) {
  if (!url || typeof url !== "string") return null;
  if (/\.svg(\?|$)/i.test(url)) return null; // SVG can't be embedded: the plate draws a glyph instead

  /* a file that ships with the site (the logo, a local upload) */
  if (url.startsWith("/")) {
    try {
      const local = path.join(__dirname, "..", "public", url.replace(/^\/+/, "").split("?")[0]);
      if (!/\.(png|jpe?g)$/i.test(local) || !fs.existsSync(local)) return null;
      return fs.readFileSync(local);
    } catch (e) {
      return null;
    }
  }

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(IMAGE_TIMEOUT) });
    if (!res.ok) return null;
    const type = String(res.headers.get("content-type") || "");
    if (!/image\/(jpeg|jpg|png)/i.test(type)) return null; // webp/gif: the plate gets the drawn glyph instead
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length ? buf : null;
  } catch (e) {
    return null;
  }
}

async function loadImages(products) {
  const wanted = products.filter((p) => p.image).slice(0, 80);
  const out = new Map();
  await Promise.all(wanted.map(async (p) => {
    const buf = await fetchImage(p.image);
    if (buf) out.set(p.id, buf);
  }));
  return out;
}

/* ---------- shared bits ---------- */
function money(n) {
  return Number(n || 0).toLocaleString("en-US");
}

function monthLabel(date) {
  let month = "";
  try {
    month = new Intl.DateTimeFormat("ar-EG", { month: "long" }).format(date);
  } catch (e) {
    month = "";
  }
  return (month ? month + " " : "") + date.getFullYear();
}

function condColors(cond) {
  const n = R.condName(cond);
  if (n === "فرز أول") return { bg: C.gold, fg: C.black };
  if (n === "فرز تاني") return { bg: "#3A2E52", fg: "#DCCBF7" };
  return { bg: "#4A2420", fg: "#F7CFC6" }; // كسر زيرو
}

function newPage(doc, T) {
  doc.addPage({ size: "A4", margin: 0 });
  doc.rect(0, 0, PAGE.w, PAGE.h).fill(C.bg);
  return T;
}

function pageHeader(doc, T, right, left) {
  rule(doc, M, 58, CW, { alpha: 0.22 });
  T.drawLine([right], { x: M, y: 34, width: CW, weight: "bold", size: 10.5, color: C.gold, align: "right" });
  if (left) T.drawLine([left], { x: M, y: 35, width: CW, weight: "reg", size: 9.5, color: C.dim, align: "left" });
}

function pageFooter(doc, T, n, total) {
  rule(doc, M, PAGE.h - 56, CW, { alpha: 0.18 });
  T.drawLine([S.name], { x: M, y: PAGE.h - 46, width: CW, weight: "reg", size: 8.5, color: C.dim, align: "right" });
  T.drawLine([`${n} / ${total}`], { x: M, y: PAGE.h - 46, width: CW, weight: "bold", size: 8.5, color: C.gold, align: "left" });
  T.drawLine([S.deliveryNote], { x: M, y: PAGE.h - 46, width: CW, weight: "reg", size: 8.5, color: C.dim, align: "center" });
}

function sectionTitle(doc, T, y, title, sub) {
  doc.save().rect(M + CW - 4, y + 2, 4, 20).fill(C.gold).restore();
  T.drawLine([title], { x: M, y, width: CW - 14, weight: "black", size: 19, color: C.text, align: "right" });
  let ny = y + 30;
  if (sub) ny = T.text(sub, { x: M, y: ny, width: CW, size: 10.5, color: C.dim });
  return ny + 10;
}

/* ---------- cover ---------- */
function drawCover(doc, T, { logo, month, productCount }) {
  doc.rect(0, 0, PAGE.w, PAGE.h).fill(C.bg);
  panel(doc, M - 10, M - 10, CW + 20, PAGE.h - (M - 10) * 2, { fill: null, stroke: C.gold, lw: 1, r: 20 });
  doc.save().opacity(0.55).lineWidth(0.6).strokeColor(C.gold)
    .roundedRect(M - 3, M - 3, CW + 6, PAGE.h - (M - 3) * 2, 16).stroke().restore();

  /* logo */
  const lw = 92;
  if (logo) {
    doc.save();
    doc.roundedRect((PAGE.w - lw) / 2, 62, lw, lw, 22).clip();
    doc.image(logo, (PAGE.w - lw) / 2, 62, { fit: [lw, lw], align: "center", valign: "center" });
    doc.restore();
    doc.save().opacity(0.5).lineWidth(1).strokeColor(C.gold).roundedRect((PAGE.w - lw) / 2, 62, lw, lw, 22).stroke().restore();
  }

  let y = 172;
  T.drawLine([S.name], { x: M, y, width: CW, weight: "black", size: 27, color: C.gold, align: "center" });
  y += 38;
  y = T.text(S.tagline, { x: M + 40, y, width: CW - 80, size: 12, color: C.muted, align: "center", lineHeight: 1.7 }) + 6;

  rule(doc, PAGE.w / 2 - 60, y + 8, 120, { alpha: 0.55 });
  y += 24;
  pill(doc, T, "كتالوج المنتجات", { x: PAGE.w / 2, y, align: "center", h: 34, size: 13, weight: "black" });
  y += 46;
  T.drawLine([month], { x: M, y, width: CW, weight: "reg", size: 11, color: C.dim, align: "center" });

  /* ---- middle: the WhatsApp number, the thing he wants people to see ---- */
  y = 372;
  T.drawLine(["للطلب والاستفسار على واتساب"], { x: M, y, width: CW, weight: "bold", size: 12, color: C.muted, align: "center" });
  y += 24;
  T.drawLine([S.whatsappDisplay], { x: M, y, width: CW, weight: "black", size: 40, color: C.gold, align: "center" });
  y += 52;
  T.drawLine(["اتصل أو ابعت رسالة على نفس الرقم"], { x: M, y, width: CW, weight: "reg", size: 10.5, color: C.dim, align: "center" });

  /* ---- branches, exactly as he wrote them ---- */
  y = 496;
  doc.save().opacity(0.18).rect(M + 30, y, CW - 60, 1).fill(C.gold).restore();
  y += 18;
  T.drawLine([S.branchesTitle], { x: M, y, width: CW, weight: "black", size: 13.5, color: C.gold, align: "center" });
  y += 26;
  for (const b of config.branches) {
    T.drawLine([b.name], { x: M, y, width: CW, weight: "bold", size: 12, color: C.text, align: "center" });
    y += 19;
    y = T.text(b.address, { x: M + 46, y, width: CW - 92, size: 10.5, color: C.muted, align: "center", lineHeight: 1.65 }) + 8;
  }

  /* ---- bottom ---- */
  y = Math.max(y + 10, 652);
  rule(doc, PAGE.w / 2 - 60, y, 120, { alpha: 0.4 });
  y += 16;
  T.drawLine([`مواعيد العمل: ${S.hours}`], { x: M, y, width: CW, weight: "reg", size: 11, color: C.muted, align: "center" });
  y += 22;
  T.drawLine([S.deliveryNote], { x: M, y, width: CW, weight: "bold", size: 12.5, color: C.gold, align: "center" });
}

/* ---------- about / categories / offers ---------- */
function drawAbout(doc, T) {
  newPage(doc, T);
  pageHeader(doc, T, S.name, "كتالوج المنتجات");

  let y = 92;
  y = sectionTitle(doc, T, y, "عن المعرض");

  const about =
    `${S.nameFull} — فرعين في طوسون بالإسكندرية، وأجهزة كهربائية بحالات مختلفة: فرز أول، فرز تاني، وكسر زيرو. ` +
    `كل جهاز مكتوب عليه حالته وسعره بوضوح، وتقدر تعاينه بنفسك في المعرض قبل الحجز. الطلب والتأكيد على واتساب، ` +
    `والشحن داخل إسكندرية بس.`;
  y = T.text(about, { x: M, y, width: CW, size: 11.5, color: C.muted, lineHeight: 1.95 }) + 22;

  /* categories */
  T.drawLine(["الأقسام"], { x: M, y, width: CW, weight: "black", size: 15, color: C.text, align: "right" });
  y += 26;
  const colW = (CW - 14) / 2;
  CATS.forEach((cat, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = M + (col === 0 ? colW + 14 : 0); // first column on the right
    const cy = y + row * 50;
    panel(doc, x, cy, colW, 43, { fill: C.card, stroke: "#26262A" });
    T.drawLine([cat.name], { x: x + 12, y: cy + 6, width: colW - 24, weight: "bold", size: 11.5, color: C.goldSoft, align: "right" });
    T.drawLine([cat.desc], { x: x + 12, y: cy + 23, width: colW - 24, weight: "reg", size: 9, color: C.dim, align: "right" });
  });
  y += Math.ceil(CATS.length / 2) * 50 + 14;

  /* offers */
  const offers = (S.offers || []).slice(0, 3);
  if (offers.length) {
    T.drawLine(["عروض المعرض"], { x: M, y, width: CW, weight: "black", size: 15, color: C.text, align: "right" });
    y += 26;
    for (const o of offers) {
      panel(doc, M, y, CW, 44, { fill: C.card2, stroke: "#2A2A2E" });
      doc.save().rect(M + CW - 4, y + 9, 3, 26).fill(C.gold).restore();
      T.drawLine([o.title], { x: M + 96, y: y + 7, width: CW - 116, weight: "bold", size: 11.5, color: C.text, align: "right" });
      T.drawLine([o.text], { x: M + 96, y: y + 24, width: CW - 116, weight: "reg", size: 9.5, color: C.muted, align: "right" });
      pill(doc, T, o.tag || "", { x: M + 10, y: y + 11, h: 21, size: 9, bg: "#2A2A2E", fg: C.goldSoft, border: "#3A3A40" });
      y += 50;
    }
    y += 6;
  }

  /* how to buy */
  T.drawLine(["إزاي بتشتري من الآمين"], { x: M, y, width: CW, weight: "black", size: 15, color: C.text, align: "right" });
  y += 28;
  const steps = [
    "اختار الجهاز من الكتالوج واعرف حالته وسعره",
    "كلّمنا على واتساب وأكد السعر والتوفر",
    "تعاين الجهاز بنفسك في أي فرع",
    `الاستلام أو التوصيل — ${S.deliveryNote}`
  ];
  steps.forEach((s, i) => {
    doc.save().circle(M + CW - 11, y + 8, 9).fill(C.gold).restore();
    T.drawLine([String(i + 1)], { x: M + CW - 20, y: y + 1, width: 18, weight: "black", size: 9.5, color: C.black, align: "center" });
    T.drawLine([s], { x: M, y: y + 1, width: CW - 30, weight: "reg", size: 11, color: C.muted, align: "right" });
    y += 22;
  });
}

/* ---------- condition guide ---------- */
function drawConditions(doc, T) {
  newPage(doc, T);
  pageHeader(doc, T, S.name, "كتالوج المنتجات");

  let y = 92;
  y = sectionTitle(doc, T, y, "حالات الأجهزة",
    "كل جهاز بنكتب حالته بوضوح، والسعر بيتحدد على حسب الحالة والملاحظات.");

  const guide = config.conditions.map((c) => [c, config.conditionNotes[c] || ""]);
  /* تلات كروت بس بعد شيل «جديد»: الكارت أطول شوية والمسافة بينهم أكبر، عشان
     الصفحة تتفل بنفس شكل الكروت القديم من غير فراغ كبير تحت. */
  for (const [name, desc] of guide) {
    const cc = condColors(name);
    const h = 98;
    panel(doc, M, y, CW, h, { fill: C.card, stroke: "#26262A" });
    pill(doc, T, name, { x: M + CW - 14, y: y + (h - 26) / 2, h: 26, size: 11, bg: cc.bg, fg: cc.fg, align: "right" });
    const lines = T.lines(desc, { weight: "reg", size: 10.5, width: CW - 160 });
    T.text(desc, { x: M + 16, y: y + (h - lines * 10.5 * 1.75) / 2 + 3, width: CW - 160, size: 10.5, color: C.muted, lineHeight: 1.75, maxLines: 3 });
    y += h + 12;
  }

  y += 6;
  panel(doc, M, y, CW, 96, { fill: C.card2, stroke: "#2E2E33" });
  T.drawLine(["ليه الأسعار مختلفة؟"], { x: M + 16, y: y + 14, width: CW - 32, weight: "black", size: 13, color: C.gold, align: "right" });
  T.text(
    "نفس الجهاز ممكن يكون فرز أول أو فرز تاني أو كسر زيرو، وكل حالة سعرها مختلف. " +
      "السعر المكتوب في الكتالوج هو سعر المعرض، والتأكيد النهائي على واتساب مع التوصيل.",
    { x: M + 16, y: y + 38, width: CW - 32, size: 10.5, color: C.muted, lineHeight: 1.75, maxLines: 3 }
  );

  y += 108;
  panel(doc, M, y, CW, 92, { fill: C.card, stroke: "#26262A" });
  T.drawLine(["الشحن والاستلام"], { x: M + 16, y: y + 14, width: CW - 32, weight: "black", size: 13, color: C.text, align: "right" });
  T.text(
    `${S.deliveryNote}، والتوصيل بيتحدد حسب المكان. وتقدر تستلم من أي فرع في طوسون خلال مواعيد العمل (${S.hours}).`,
    { x: M + 16, y: y + 38, width: CW - 32, size: 10.5, color: C.muted, lineHeight: 1.75, maxLines: 3 }
  );

  /* call to action, under the last panel */
  const cy = y + 110;
  if (cy + 54 < PAGE.h - 70) {
    panel(doc, M, cy, CW, 54, { fill: "#0F0F11", stroke: C.gold, lw: 1, r: 14 });
    T.drawLine(["اسأل عن أي جهاز على واتساب"], { x: M + 20, y: cy + 9, width: CW - 40, weight: "bold", size: 10.5, color: C.muted, align: "right" });
    T.drawLine([S.whatsappDisplay], { x: M + 20, y: cy + 25, width: CW - 40, weight: "black", size: 15, color: C.gold, align: "right" });
  }
}

/* ---------- products ---------- */
function drawProductCard(doc, T, p, images, x, y, w, h) {
  const cat = CATS.find((c) => c.id === p.category) || { name: "", desc: "" };
  panel(doc, x, y, w, h, { fill: C.card, stroke: "#2A2A2E", r: 16 });

  /* image plate on the right */
  const plate = 168;
  const plateH = 184;
  const px = x + w - 22 - plate;
  const py = y + 20;
  doc.save();
  doc.roundedRect(px, py, plate, plateH, 12).fill("#101012");
  doc.restore();
  const buf = images.get(p.id);
  if (buf) {
    doc.save();
    doc.roundedRect(px + 6, py + 6, plate - 12, plateH - 12, 10).clip();
    try {
      doc.image(buf, px + 6, py + 6, { fit: [plate - 12, plateH - 12], align: "center", valign: "center" });
    } catch (e) {
      applianceGlyph(doc, p.category, px, py, plate, plateH, "#3A3A40");
    }
    doc.restore();
  } else {
    applianceGlyph(doc, p.category, px, py, plate, plateH, "#4A4A52");
  }

  /* text column (right-aligned, left of the plate) */
  const tx = x + 20;
  const tw = px - 18 - tx;
  let ty = y + 22;

  const meta = [cat.name, p.brand].filter(Boolean).join(" · ");
  T.drawLine([meta], { x: tx, y: ty, width: tw, weight: "bold", size: 10, color: C.gold, align: "right" });
  ty += 20;

  ty = T.text(p.name, { x: tx, y: ty, width: tw, weight: "black", size: 16, color: C.text, lineHeight: 1.55, maxLines: 2 }) + 8;

  /* badges */
  let bx = tx + tw;
  const cc = condColors(p.condition);
  const bw = pill(doc, T, R.condName(p.condition), { x: bx, y: ty, h: 22, size: 9.5, bg: cc.bg, fg: cc.fg, align: "right" });
  bx -= bw + 6;
  const save = p.old_price && p.old_price > p.price ? Math.round((1 - p.price / p.old_price) * 100) : 0;
  if (save) pill(doc, T, `وفّر ${save}%`, { x: bx, y: ty, h: 22, size: 9.5, bg: "#2A2A2E", fg: C.goldSoft, border: "#3E3E45", align: "right" });
  ty += 34;

  /* price */
  const priceTxt = money(p.price) + " ج.م";
  const pw = T.drawLine([priceTxt], { x: tx, y: ty, width: tw, weight: "black", size: 21, color: C.gold, align: "right" });
  if (p.old_price && p.old_price > p.price) {
    const oldTxt = money(p.old_price) + " ج.م";
    const ow = T.width(oldTxt, "reg", 10.5);
    const ox = tx + tw - pw - 10 - ow;
    T.drawLine([oldTxt], { x: ox, y: ty + 8, width: ow + 1, weight: "reg", size: 10.5, color: C.dim, align: "right" });
    doc.save().opacity(0.75).lineWidth(1).strokeColor(C.dim)
      .moveTo(ox, ty + 15).lineTo(ox + ow, ty + 15).stroke().restore();
  }

  /* description under the price, inside the text column */
  if (p.description) {
    T.text(p.description, { x: tx, y: ty + 34, width: tw, size: 10, color: C.muted, lineHeight: 1.75, maxLines: 3 });
  }

  /* specs across the full width, under the image plate */
  const specs = String(p.specs || "").split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 5)
    .map((l) => l.replace(/\s*:\s*/, ": "));
  if (specs.length) {
    T.text(specs.join("  ·  "), { x: x + 20, y: y + 20 + plateH + 12, width: w - 40, size: 9.5, color: C.dim, lineHeight: 1.7, maxLines: 2 });
  }

  /* whatsapp strip at the bottom of the card */
  const sy = y + h - 34;
  doc.save().roundedRect(x + 1, sy, w - 2, 33, 12).fill("#0F0F11").restore();
  T.drawLine([`اطلب على واتساب ${S.whatsappDisplay}`], { x: x + 18, y: sy + 9, width: w - 36, weight: "bold", size: 10, color: C.goldSoft, align: "right" });
  T.drawLine([cat.name], { x: x + 18, y: sy + 9, width: w - 36, weight: "reg", size: 9, color: C.dim, align: "left" });
}

function drawProducts(doc, T, products, images) {
  newPage(doc, T);
  pageHeader(doc, T, S.name, "كتالوج المنتجات");

  let y = 76;
  T.drawLine(["منتجات المعرض"], { x: M, y, width: CW, weight: "black", size: 17, color: C.text, align: "right" });
  T.drawLine([arCount(products.length, PROD_COUNT)], { x: M, y: y + 3, width: CW, weight: "reg", size: 10, color: C.dim, align: "left" });
  y += 30;

  const cardH = 292;
  const gap = 14;
  let count = 0;
  for (const p of products) {
    if (count > 0 && count % 2 === 0) {
      newPage(doc, T);
      pageHeader(doc, T, S.name, "كتالوج المنتجات");
      y = 76;
    }
    drawProductCard(doc, T, p, images, M, y, CW, cardH);
    y += cardH + gap;
    count++;
  }

  /* a closing block when the last product page has room left */
  if (count % 2 === 1 && y + 92 < PAGE.h - 70) {
    panel(doc, M, y + 6, CW, 88, { fill: "#0F0F11", stroke: C.gold, lw: 1, r: 14 });
    T.drawLine(["عايز تعرف المتوفر دلوقتي أو تحجز جهاز؟"], { x: M + 20, y: y + 22, width: CW - 40, weight: "bold", size: 11, color: C.muted, align: "right" });
    T.drawLine([`واتساب ${S.whatsappDisplay}`], { x: M + 20, y: y + 44, width: CW - 40, weight: "black", size: 19, color: C.gold, align: "right" });
    T.drawLine([S.deliveryNote], { x: M + 20, y: y + 70, width: CW - 40, weight: "reg", size: 9.5, color: C.dim, align: "right" });
    y += 110;

    if (y + 150 < PAGE.h - 70) {
      T.drawLine(["الأقسام"], { x: M, y: y + 6, width: CW, weight: "black", size: 14, color: C.text, align: "right" });
      y += 34;
      const cw = (CW - 24) / 3;
      CATS.forEach((cat, i) => {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const x = M + (2 - col) * (cw + 12);
        const cy = y + row * 50;
        panel(doc, x, cy, cw, 42, { fill: C.card, stroke: "#26262A", r: 10 });
        T.drawLine([cat.name], { x: x + 10, y: cy + 10, width: cw - 20, weight: "bold", size: 10.5, color: C.goldSoft, align: "right" });
      });
    }
  }
}

/* ---------- branches ---------- */
function drawBranches(doc, T, { logo }) {
  newPage(doc, T);
  pageHeader(doc, T, S.name, "كتالوج المنتجات");

  let y = 92;
  y = sectionTitle(doc, T, y, S.branchesTitle, S.contactTitle);

  for (const b of config.branches) {
    panel(doc, M, y, CW, 108, { fill: C.card, stroke: "#2A2A2E" });
    doc.save().circle(M + CW - 26, y + 30, 15).fill("#1B1B1E").restore();
    doc.save().lineWidth(1.6).strokeColor(C.gold);
    doc.moveTo(M + CW - 32, y + 31).lineTo(M + CW - 26, y + 24).lineTo(M + CW - 20, y + 31).stroke();
    doc.rect(M + CW - 30, y + 31, 8, 7).stroke();
    doc.restore();
    T.drawLine([b.name], { x: M + 18, y: y + 16, width: CW - 76, weight: "black", size: 13.5, color: C.text, align: "right" });
    T.text(b.address, { x: M + 18, y: y + 40, width: CW - 76, size: 10.5, color: C.muted, lineHeight: 1.7, maxLines: 2 });
    T.drawLine([`${b.phoneLabel}: ${b.phone}`], { x: M + 18, y: y + 78, width: CW - 76, weight: "bold", size: 11, color: C.gold, align: "right" });
    y += 120;
  }

  y += 4;
  panel(doc, M, y, CW, 104, { fill: C.card2, stroke: "#2E2E33" });
  T.drawLine(["واتساب"], { x: M + 18, y: y + 14, width: CW - 36, weight: "bold", size: 10.5, color: C.dim, align: "right" });
  T.drawLine([S.whatsappDisplay], { x: M + 18, y: y + 34, width: CW - 36, weight: "black", size: 26, color: C.gold, align: "right" });
  T.drawLine(["للطلب والاستفسار والحجز"], { x: M + 18, y: y + 72, width: CW - 36, weight: "reg", size: 10, color: C.muted, align: "right" });
  y += 118;

  panel(doc, M, y, CW, 92, { fill: C.card, stroke: "#2A2A2E" });
  T.drawLine(["مواعيد العمل"], { x: M + 18, y: y + 14, width: CW - 36, weight: "bold", size: 10.5, color: C.dim, align: "right" });
  T.drawLine([S.hours], { x: M + 18, y: y + 34, width: CW - 36, weight: "black", size: 15, color: C.text, align: "right" });
  T.drawLine([S.deliveryNote], { x: M + 18, y: y + 62, width: CW - 36, weight: "bold", size: 11, color: C.gold, align: "right" });
  y += 106;

  if (y < PAGE.h - 150) {
    const lw = 58;
    if (logo) {
      doc.save().roundedRect(PAGE.w / 2 - lw / 2, y + 10, lw, lw, 14).clip();
      doc.image(logo, PAGE.w / 2 - lw / 2, y + 10, { fit: [lw, lw], align: "center", valign: "center" });
      doc.restore();
    }
    T.drawLine(["شكراً لتعاملكم مع " + S.name], { x: M, y: y + 80, width: CW, weight: "bold", size: 11, color: C.muted, align: "center" });
  }
}

/* ---------- empty catalog ---------- */
function drawEmpty(doc, T) {
  newPage(doc, T);
  pageHeader(doc, T, S.name, "كتالوج المنتجات");
  let y = 150;
  panel(doc, M, y, CW, 190, { fill: C.card, stroke: "#2A2A2E" });
  T.drawLine(["المنتجات بتتحدّث دلوقتي"], { x: M + 24, y: y + 50, width: CW - 48, weight: "black", size: 18, color: C.gold, align: "center" });
  T.text(
    "الكتالوج بيتبني من المنتجات اللي في المتجر. أول ما تتضاف منتجات من لوحة التحكم، بتنزل هنا تلقائياً — " +
      "صور وأسعار وخصومات. اسأل على واتساب عن المتوفر دلوقتي.",
    { x: M + 40, y: y + 92, width: CW - 80, size: 11, color: C.muted, align: "center", lineHeight: 1.85 }
  );
}

/* ---------- the whole document ---------- */
async function buildCatalogPdf(products, { now = new Date() } = {}) {
  /* grouped by the shop's own category order, the same order the page uses */
  const rank = new Map(CATS.map((c, i) => [c.id, i]));
  const list = (products || [])
    .filter((p) => p && p.visible !== false)
    .sort((a, b) => (rank.has(a.category) ? rank.get(a.category) : 99) - (rank.has(b.category) ? rank.get(b.category) : 99));
  const images = await loadImages(list);

  let logo = null;
  try {
    logo = fs.readFileSync(path.join(__dirname, "..", "public", "img", "logo-512.png"));
  } catch (e) {
    logo = null;
  }

  const doc = new PDFDocument({
    size: "A4",
    margin: 0,
    bufferPages: true,
    /* start on Cairo, never on pdfkit's built-in Helvetica: those built-in
       font files are loaded through a dynamic require that serverless bundlers
       leave out, and this catalogue only ever draws with Cairo anyway. */
    font: fontFile("Cairo-Regular.ttf"),
    info: {
      Title: `كتالوج ${S.name}`,
      Author: S.nameFull,
      Subject: "كتالوج المنتجات",
      Creator: "alamin-showroom"
    }
  });
  registerFonts(doc);
  const T = new TextEngine(doc, { reg: "reg", bold: "bold", black: "black" });

  const chunks = [];
  doc.on("data", (c) => chunks.push(c));
  const finished = new Promise((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  drawCover(doc, T, { logo, month: monthLabel(now), productCount: list.length });
  drawAbout(doc, T);
  drawConditions(doc, T);
  if (list.length) drawProducts(doc, T, list, images);
  else drawEmpty(doc, T);
  drawBranches(doc, T, { logo });

  /* page numbers, once the page count is known */
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    if (i > 0) pageFooter(doc, T, i + 1, range.count);
  }
  doc.flushPages();

  doc.end();
  return finished;
}

module.exports = { buildCatalogPdf };
