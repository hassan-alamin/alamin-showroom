/* السلة — بتتخزن في المتصفح (localStorage) ومفيش دفع أونلاين */
(function () {
  const KEY = "alamin_cart_v1";
  const cfgEl = document.getElementById("cart-config");
  const CFG = cfgEl ? JSON.parse(cfgEl.textContent) : {};
  const money = (n) => Number(n).toLocaleString("en-US") + " ج.م";

  const get = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } };
  const set = (items) => { localStorage.setItem(KEY, JSON.stringify(items)); paintBadge(); };
  const count = () => get().reduce((s, i) => s + i.qty, 0);

  function paintBadge() {
    const n = count();
    document.querySelectorAll("[data-cart-count]").forEach((el) => {
      el.textContent = n;
      el.style.display = n ? "grid" : "none";
    });
  }

  let toastTimer;
  function toast(msg) {
    let el = document.querySelector(".toast");
    if (!el) { el = document.createElement("div"); el.className = "toast"; document.body.appendChild(el); }
    el.textContent = msg;
    requestAnimationFrame(() => el.classList.add("show"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
  }

  function add(item, qty) {
    const items = get();
    const line = items.find((i) => String(i.id) === String(item.id));
    if (line) line.qty = Math.min(99, line.qty + qty);
    else items.push({ ...item, qty });
    set(items);
    toast("تمت إضافة المنتج للسلة ✓");
  }

  function setQty(id, qty) {
    const items = get();
    const line = items.find((i) => String(i.id) === String(id));
    if (!line) return;
    line.qty = Math.max(1, Math.min(99, qty));
    set(items);
    render();
  }

  function remove(id) {
    set(get().filter((i) => String(i.id) !== String(id)));
    render();
    toast("تم حذف المنتج من السلة");
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-add]");
    if (!b) return;
    e.preventDefault();
    const qtyEl = document.getElementById("qty-input");
    const qty = b.id === "add-btn" && qtyEl ? Math.max(1, Math.min(99, Number(qtyEl.value || 1))) : 1;
    add({ id: b.dataset.add, name: b.dataset.name, price: Number(b.dataset.price), img: b.dataset.img }, qty);
  });

  document.addEventListener("click", (e) => {
    const q = e.target.closest("[data-qty]");
    if (!q) return;
    const input = document.getElementById("qty-input");
    if (!input) return;
    input.value = Math.max(1, Math.min(99, Number(input.value || 1) + Number(q.dataset.qty)));
  });

  const root = document.getElementById("cart-root");

  function render() {
    if (!root) return;
    const items = get().filter((i) => i && i.name);

    if (!items.length) {
      root.innerHTML = `<div class="cart-empty">
        <b>السلة فاضية</b>
        <p>اختار من الأقسام وابدأ تضيف الأجهزة اللي تعجبك.</p>
        <a class="btn btn-primary" href="/products">اتفرج على المنتجات</a>
      </div>`;
      return;
    }

    const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);

    root.innerHTML = `
      <div class="cart-layout">
        <div class="cart-list">
          ${items.map((i) => `
            <div class="cart-item">
              <a href="/product/${i.id}"><img src="${i.img || "/img/no-image.svg"}" alt="${i.name}"></a>
              <div>
                <div class="cart-item-top">
                  <div><h4><a href="/product/${i.id}">${i.name}</a></h4></div>
                  <button class="remove-btn" data-remove="${i.id}" aria-label="حذف">✕</button>
                </div>
                <div class="cart-item-bottom">
                  <div class="qty">
                    <button type="button" data-step="-1" data-id="${i.id}">−</button>
                    <input type="number" value="${i.qty}" min="1" max="99" data-qty-id="${i.id}" aria-label="الكمية">
                    <button type="button" data-step="1" data-id="${i.id}">+</button>
                  </div>
                  <span class="cart-item-price">${money(i.price * i.qty)}</span>
                </div>
              </div>
            </div>`).join("")}
        </div>
        <div>
          <div class="summary">
            <h3>ملخص الطلب</h3>
            <div class="sum-row"><span>إجمالي المنتجات</span><span>${money(subtotal)}</span></div>
            <div class="sum-row"><span>التوصيل</span><span>${CFG.deliveryFeeLabel || "حسب المكان"}</span></div>
            <div class="sum-row total"><span>الإجمالي</span><span>${money(subtotal)}</span></div>
            <p class="sum-note">الطلب بيتبعت على واتساب المعرض، وبنأكدلك السعر والتوصيل قبل الشحن — ${CFG.deliveryNote || ""}.</p>

            <form id="order-form" class="form-grid" novalidate>
              <div class="field"><label for="f-name">الاسم</label><input id="f-name" required placeholder="اسمك"></div>
              <div class="field"><label for="f-phone">رقم الموبايل</label><input id="f-phone" required inputmode="tel" placeholder="01xxxxxxxxx"></div>
              <div class="field"><label for="f-addr">العنوان</label><textarea id="f-addr" required placeholder="المحافظة — المدينة — الشارع"></textarea></div>
              <div class="field"><label for="f-notes">ملاحظات (اختياري)</label><input id="f-notes" placeholder="وقت التسليم المناسب"></div>
              <button class="btn btn-accent btn-block" type="submit">أكد الطلب على واتساب</button>
            </form>
            <div class="placeholder-note">الطلب بيتم على واتساب المعرض — مفيش دفع أونلاين على الموقع.</div>
          </div>
        </div>
      </div>`;

    root.querySelector("#order-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = root.querySelector("#f-name").value.trim();
      const phone = root.querySelector("#f-phone").value.trim();
      const addr = root.querySelector("#f-addr").value.trim();
      const notes = root.querySelector("#f-notes").value.trim();
      if (!name || !phone || !addr) { toast("كمّل الاسم والموبايل والعنوان"); return; }
      const lines = get().map((i) => `• ${i.name} × ${i.qty} = ${money(i.price * i.qty)}`).join("\n");
      const total = get().reduce((s, i) => s + i.price * i.qty, 0);
      const msg = `السلام عليكم، عايز أطلب من ${CFG.nameFull || "المعرض"}:\n${lines}\n\nالإجمالي: ${money(total)}` +
        `\nالاسم: ${name}\nالموبايل: ${phone}\nالعنوان: ${addr}` + (notes ? `\nملاحظات: ${notes}` : "");
      window.open(`https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent(msg)}`, "_blank");
    });
  }

  if (root) {
    root.addEventListener("click", (e) => {
      const rm = e.target.closest("[data-remove]");
      if (rm) return remove(rm.dataset.remove);
      const st = e.target.closest("[data-step]");
      if (st) {
        const line = get().find((i) => String(i.id) === String(st.dataset.id));
        if (line) setQty(st.dataset.id, line.qty + Number(st.dataset.step));
      }
    });
    root.addEventListener("change", (e) => {
      const inp = e.target.closest("[data-qty-id]");
      if (inp) setQty(inp.dataset.qtyId, Number(inp.value || 1));
    });
    render();
  }

  paintBadge();
})();
