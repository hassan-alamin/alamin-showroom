/* ============================================================================
   Arabic text layout for the PDF — lib/pdf-text.js
   ----------------------------------------------------------------------------
   pdfkit shapes one word correctly (the font's GSUB joins the letters), but it
   lays a line out left to right and drops the space where an Arabic word meets
   a number or a Latin word. A price line like "السعر 18,900 ج.م" came out as
   "السعر18,900". So this module places the words itself:

     • every word is measured and drawn on its own, right to left
     • the gap between words is an explicit space width
     • a bracket inside an Arabic word is mirrored, the way bidi would

   Everything else in the catalog PDF (rules, boxes, images, badges) is plain
   pdfkit drawing on top of these helpers.
   ========================================================================== */

const MIRROR = { "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "<": ">", ">": "<", "«": "»", "»": "«" };
const RTL = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

const isRtl = (s) => RTL.test(String(s || ""));

/* A word drawn on its own is reversed by the font shaper, so a bracket has to
   be mirrored first or it points the wrong way. */
function prep(word) {
  const w = String(word);
  return isRtl(w) ? w.replace(/[()[\]{}<>«»]/g, (c) => MIRROR[c] || c) : w;
}

/* a line may arrive as one string or as an array of words: both end up as words */
function asLine(line) {
  if (Array.isArray(line)) return line.flatMap((w) => tokenize(w));
  return tokenize(line);
}

function tokenize(text) {
  return String(text == null ? "" : text).replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
}

/* Keep explicit line breaks the author wrote, then wrap each block. */
function blocks(text) {
  return String(text == null ? "" : text).split(/\n+/).map((s) => s.trim()).filter(Boolean);
}

class TextEngine {
  constructor(doc, fonts) {
    this.doc = doc;
    this.fonts = fonts; // { reg, bold, black }
    this.cache = new Map();
  }

  use(weight = "reg", size = 12, color = "#111111") {
    const name = this.fonts[weight] ? weight : "reg";
    this.doc.font(name).fontSize(size).fillColor(color);
    this._space = null;
    return this;
  }

  width(word, weight, size) {
    const key = weight + "|" + size + "|" + word;
    let w = this.cache.get(key);
    if (w == null) {
      this.doc.font(this.fonts[weight] ? weight : "reg").fontSize(size);
      w = this.doc.widthOfString(prep(word));
      this.cache.set(key, w);
    }
    return w;
  }

  space(weight, size) {
    return this.width(" ", weight, size);
  }

  /* greedy wrap: array of lines, each an array of words */
  wrap(text, { weight = "reg", size = 12, width = 100, maxLines = 0 } = {}) {
    const sp = this.space(weight, size);
    const lines = [];
    for (const block of blocks(text)) {
      let line = [];
      let used = 0;
      for (const word of tokenize(block)) {
        const w = this.width(word, weight, size);
        if (line.length && used + sp + w > width) {
          lines.push(line);
          line = [];
          used = 0;
        }
        used += (line.length ? sp : 0) + w;
        line.push(word);
      }
      if (line.length) lines.push(line);
    }
    if (maxLines && lines.length > maxLines) {
      const kept = lines.slice(0, maxLines);
      const last = kept[kept.length - 1].slice();
      const ell = "…";
      while (last.length > 1 && this.lineWidth(last, weight, size) + this.width(ell, weight, size) > width) last.pop();
      last.push(ell);
      kept[kept.length - 1] = last;
      return kept;
    }
    return lines;
  }

  lineWidth(line, weight, size) {
    line = asLine(line);
    const sp = this.space(weight, size);
    let w = 0;
    line.forEach((word, i) => { w += this.width(word, weight, size) + (i ? sp : 0); });
    return w;
  }

  /* draw one already-wrapped line; returns the width it used.
     Alignment only moves the block. Inside the block the word order is decided
     by the line's own direction: an Arabic line always reads right to left, no
     matter where the block sits, and a Latin line reads left to right. */
  drawLine(line, { x = 0, y = 0, width = 100, weight = "reg", size = 12, color = "#111", align = "right" } = {}) {
    line = asLine(line);
    const doc = this.doc;
    doc.font(this.fonts[weight] ? weight : "reg").fontSize(size).fillColor(color);
    const sp = this.space(weight, size);
    const total = this.lineWidth(line, weight, size);
    const left = align === "right" ? x + width - total : align === "center" ? x + (width - total) / 2 : x;
    if (isRtl(line.join(" "))) {
      /* first word at the right edge of the block, each next word steps left */
      let cursor = left + total;
      for (const word of line) {
        const w = this.width(word, weight, size);
        cursor -= w;
        doc.text(prep(word), cursor, y, { lineBreak: false });
        cursor -= sp;
      }
    } else {
      let cursor = left;
      for (const word of line) {
        const w = this.width(word, weight, size);
        doc.text(prep(word), cursor, y, { lineBreak: false });
        cursor += w + sp;
      }
    }
    return total;
  }

  /* the common case: a paragraph at x/width; returns the y after the last line */
  text(text, { x, y, width, weight = "reg", size = 12, color = "#111", align = "right", lineHeight = 1.7, maxLines = 0 } = {}) {
    const lines = this.wrap(text, { weight, size, width, maxLines });
    const lh = size * lineHeight;
    lines.forEach((line, i) => this.drawLine(line, { x, y: y + i * lh, width, weight, size, color, align }));
    return y + lines.length * lh;
  }

  lines(text, opts) {
    return this.wrap(text, opts).length;
  }
}

/* Arabic counted-noun label: 1 → one, 2 → two, 3-10 → "3 منتجات", 11+ → "15 منتج". */
function arCount(n, f) {
  if (n === 1) return f.one;
  if (n === 2) return f.two;
  return n <= 10 ? `${n} ${f.few}` : `${n} ${f.many}`;
}

module.exports = { TextEngine, tokenize, prep, isRtl, asLine, arCount };
