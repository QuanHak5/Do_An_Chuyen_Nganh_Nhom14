/**
 * customer.js
 * Logic cho index.html — Đặt món Delivery (kèm GPS & Bản đồ ghim vị trí) và Đặt bàn online.
 * Yêu cầu js/auth.js đã được load trước file này.
 */

const CART_KEY = "restaurant_cart";
const CUSTOMER_INFO_KEY = "restaurant_customer_info";

const state = {
  categories: [],
  products: [],
  selectedCategoryId: "ALL",
  searchKeyword: "",
  sortBy: "default",
  cart: [], // { productId, name, price, quantity }
  location: null, // { lat, lng, accuracy }
  wallets: [],
  myVouchers: [],
  publicEvents: [],
  appliedVoucher: null, // { code, title, discountAmount }
  selectedPayment: "VNPAY",
  pendingWalletPay: null,
  profile: null,
};

let cartOffcanvas = null;
let dishDetailModal = null;
let locationModal = null;
let activeModalProduct = null;
let activeModalQty = 1;
let toastTimer = null;

// Bản đồ trong drawer giỏ hàng & bản đồ lớn trong modal chọn vị trí
let locationMap = null;
let locationMarker = null;
let modalMap = null;
let modalMarker = null;
let modalDraftLocation = null;

function formatMoney(value) {
  return Number(value || 0).toLocaleString("vi-VN") + " đ";
}

function escapeHtml(str) {
  if (str == null) return "";
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function showToast(message) {
  const el = document.getElementById("cartToast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("is-visible"), 2200);
}

// ========================================
// GIỎ HÀNG - LƯU TẠM Ở localStorage
// ========================================
function loadCartFromStorage() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    const cart = raw ? JSON.parse(raw) : [];
    state.cart = Array.isArray(cart) ? cart.filter(item => item && Number.isInteger(item.productId)
      && Number.isInteger(item.quantity) && item.quantity > 0 && typeof item.name === "string"
      && Number.isFinite(item.price) && item.price > 0) : [];
  } catch (err) {
    state.cart = [];
  }
}

function saveCartToStorage() {
  localStorage.setItem(CART_KEY, JSON.stringify(state.cart));
}

function customerInfoKey() {
  const user = getCurrentUser();
  return user?.username && !isTokenExpired() ? `${CUSTOMER_INFO_KEY}:${user.username}` : null;
}

function loadSavedCustomerInfo() {
  try {
    const key = customerInfoKey();
    const info = key ? JSON.parse(localStorage.getItem(key) || "null") : null;
    return info && typeof info === "object" ? info : {};
  } catch (err) {
    return {};
  }
}

function saveCustomerInfo(info) {
  const key = customerInfoKey();
  if (key) localStorage.setItem(key, JSON.stringify(info));
}

// ========================================
// TẢI DỮ LIỆU MENU (PUBLIC)
// ========================================
async function loadMenu() {
  const [categoriesRes, productsRes] = await Promise.all([
    fetch(`${CONFIG.API_BASE_URL}/categories`),
    fetch(`${CONFIG.API_BASE_URL}/products`),
  ]);
  const [categories, allProducts] = await Promise.all([readList(categoriesRes), readList(productsRes)]);
  state.categories = categories;
  state.products = allProducts.filter((p) => p.status === "AVAILABLE");
}

// ========================================
// NAVBAR: hiển thị theo trạng thái đăng nhập
// ========================================
function renderAuthArea() {
  const container = document.getElementById("authArea");
  if (isLoggedIn() && !isTokenExpired()) {
    const user = getCurrentUser();
    container.innerHTML = `
      <span class="text-light small d-none d-lg-inline me-1">Xin chào, <strong>${escapeHtml(user.username)}</strong></span>
      <a href="/account" class="btn btn-outline-light btn-sm fw-semibold">
        <i class="bi bi-person-circle me-1"></i>Tài khoản
      </a>
      <a href="/customer-orders" class="btn btn-warning btn-sm fw-bold">Đơn của tôi</a>
      <button class="btn btn-outline-light btn-sm" id="logoutBtn">Đăng xuất</button>
    `;
    document.getElementById("logoutBtn").addEventListener("click", logout);
  } else {
    container.innerHTML = `
      <a href="/login" class="btn btn-outline-light btn-sm">Đăng nhập</a>
      <a href="/register" class="btn btn-light btn-sm fw-semibold">Đăng ký</a>
    `;
  }
}

// ========================================
// TABS DANH MỤC + LƯỚI MÓN ĂN + QUICK VIEW
// ========================================
function renderCategoryTabs() {
  const container = document.getElementById("categoryTabs");
  const tabs = [{ id: "ALL", name: "Tất cả" }, ...state.categories];

  container.innerHTML = tabs
    .map(
      (cat) => `
      <button type="button"
        class="category-tab ${state.selectedCategoryId === cat.id ? "category-tab--active" : ""}"
        data-category-id="${cat.id}">
        ${escapeHtml(cat.name)}
      </button>`
    )
    .join("");

  container.querySelectorAll(".category-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      const raw = btn.dataset.categoryId;
      state.selectedCategoryId = raw === "ALL" ? "ALL" : Number(raw);
      renderCategoryTabs();
      renderProductGrid();
    });
  });
}

function getFilteredAndSortedProducts() {
  const keyword = (state.searchKeyword || "").trim().toLowerCase();
  const list = state.products.filter((p) => {
    const matchCategory =
      state.selectedCategoryId === "ALL" || (p.category && p.category.id === state.selectedCategoryId);
    const matchKeyword =
      !keyword ||
      (p.name && p.name.toLowerCase().includes(keyword)) ||
      (p.category && p.category.name && p.category.name.toLowerCase().includes(keyword));
    return matchCategory && matchKeyword;
  });

  if (state.sortBy === "price_asc") {
    return [...list].sort((a, b) => Number(a.price) - Number(b.price));
  }
  if (state.sortBy === "price_desc") {
    return [...list].sort((a, b) => Number(b.price) - Number(a.price));
  }
  if (state.sortBy === "name_asc") {
    return [...list].sort((a, b) => (a.name || "").localeCompare(b.name || "", "vi"));
  }
  return list;
}

function renderProductGrid() {
  const container = document.getElementById("productGrid");
  const filtered = getFilteredAndSortedProducts();

  const countBadge = document.getElementById("menuCountBadge");
  if (countBadge) {
    countBadge.textContent = `${filtered.length} món`;
  }

  if (filtered.length === 0) {
    container.innerHTML = `<div class="menu-empty-state">Không tìm thấy món phù hợp. Thử từ khoá hoặc danh mục khác nhé!</div>`;
    return;
  }

  container.innerHTML = filtered
    .map((p) => {
      const inCart = state.cart.find((i) => i.productId === p.id);
      const initial = escapeHtml((p.name || "?").charAt(0).toUpperCase());
      const imageBlock = p.imageUrl
        ? `<img src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(p.name)}" class="menu-item-img" data-fallback-initial="${initial}" />`
        : `<div class="menu-item-img menu-item-img--placeholder">${initial}</div>`;

      const actionBlock = inCart
        ? `<div class="card-stepper">
             <button type="button" class="qty-btn" data-card-dec="${p.id}" aria-label="Giảm">−</button>
             <span class="card-stepper-qty">${inCart.quantity}</span>
             <button type="button" class="qty-btn" data-card-inc="${p.id}" aria-label="Tăng">+</button>
           </div>`
        : `<button type="button" class="btn btn-sm add-to-cart-btn" data-product-id="${p.id}">
             + Thêm
           </button>`;

      return `
      <div class="menu-item-card">
        <div class="menu-item-media" data-open-dish="${p.id}">
          ${imageBlock}
          ${inCart ? `<span class="menu-item-cart-pill">Trong giỏ ×${inCart.quantity}</span>` : ""}
        </div>
        <div class="menu-item-body">
          <span class="menu-item-name" data-open-dish="${p.id}">${escapeHtml(p.name)}</span>
          <span class="menu-item-category">${escapeHtml(p.category?.name ?? "Món đặc biệt")}</span>
          <div class="menu-item-footer">
            <span class="menu-item-price">${formatMoney(p.price)}</span>
            ${actionBlock}
          </div>
        </div>
      </div>`;
    })
    .join("");

  // Thay ảnh lỗi bằng khung chữ cái đầu thay vì để khoảng trắng
  container.querySelectorAll("img.menu-item-img").forEach((img) => {
    img.addEventListener("error", () => {
      const placeholder = document.createElement("div");
      placeholder.className = "menu-item-img menu-item-img--placeholder";
      placeholder.textContent = img.dataset.fallbackInitial || "B";
      img.replaceWith(placeholder);
    });
  });

  container.querySelectorAll("[data-open-dish]").forEach((el) => {
    el.addEventListener("click", () => openDishDetailModal(Number(el.dataset.openDish)));
  });

  container.querySelectorAll(".add-to-cart-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const product = state.products.find((p) => p.id === Number(btn.dataset.productId));
      if (product) addToCart(product, 1);
    });
  });

  container.querySelectorAll("[data-card-dec]").forEach((btn) => {
    btn.addEventListener("click", () => changeQuantity(Number(btn.dataset.cardDec), -1));
  });

  container.querySelectorAll("[data-card-inc]").forEach((btn) => {
    btn.addEventListener("click", () => changeQuantity(Number(btn.dataset.cardInc), 1));
  });
}

function openDishDetailModal(productId) {
  const product = state.products.find((p) => p.id === productId);
  if (!product) return;

  activeModalProduct = product;
  activeModalQty = 1;

  const mediaBox = document.getElementById("dishModalMedia");
  const initial = escapeHtml((product.name || "?").charAt(0).toUpperCase());
  if (product.imageUrl) {
    mediaBox.innerHTML = `<img src="${escapeHtml(product.imageUrl)}" alt="${escapeHtml(product.name)}" class="dish-modal-img" />`;
    const img = mediaBox.querySelector("img");
    img.addEventListener("error", () => {
      mediaBox.innerHTML = `<div class="dish-modal-placeholder">${initial}</div>`;
    });
  } else {
    mediaBox.innerHTML = `<div class="dish-modal-placeholder">${initial}</div>`;
  }

  document.getElementById("dishModalCategory").textContent = product.category?.name ?? "Thực đơn";
  document.getElementById("dishModalName").textContent = product.name;
  document.getElementById("dishModalPrice").textContent = formatMoney(product.price);
  updateDishModalQtyUI();

  if (!dishDetailModal) {
    dishDetailModal = new bootstrap.Modal(document.getElementById("dishDetailModal"));
  }
  dishDetailModal.show();
}

function updateDishModalQtyUI() {
  if (!activeModalProduct) return;
  document.getElementById("dishModalQty").textContent = activeModalQty;
  document.getElementById("dishModalAddBtn").textContent =
    `Thêm vào giỏ · ${formatMoney(activeModalProduct.price * activeModalQty)}`;
}

// ========================================
// GIỎ HÀNG
// ========================================
function addToCart(product, quantity = 1) {
  const existing = state.cart.find((i) => i.productId === product.id);
  if (existing) {
    existing.quantity += quantity;
  } else {
    state.cart.push({ productId: product.id, name: product.name, price: product.price, quantity });
  }
  saveCartToStorage();
  renderProductGrid();
  renderCartBadge();
  renderCartDrawer();
  if (state.appliedVoucher) {
    applyVoucherCode(state.appliedVoucher.code, true);
  }
  showToast(`✓ Đã thêm "${product.name}" vào giỏ`);
}

function changeQuantity(productId, delta) {
  const item = state.cart.find((i) => i.productId === productId);
  if (!item) return;
  item.quantity += delta;
  if (item.quantity <= 0) {
    state.cart = state.cart.filter((i) => i.productId !== productId);
  }
  saveCartToStorage();
  renderProductGrid();
  renderCartBadge();
  renderCartDrawer();
  if (state.appliedVoucher) {
    applyVoucherCode(state.appliedVoucher.code, true);
  }
}

function cartSubtotal() {
  return state.cart.reduce((sum, i) => sum + i.price * i.quantity, 0);
}

function renderCartBadge() {
  const count = state.cart.reduce((sum, i) => sum + i.quantity, 0);
  document.getElementById("cartCount").textContent = count;
  document.getElementById("cartTotalLabel").textContent = formatMoney(cartSubtotal());
}

function renderCartDrawer() {
  const list = document.getElementById("cartDrawerList");

  if (state.cart.length === 0) {
    list.innerHTML = `<p class="text-muted small mb-0">Giỏ hàng trống. Hãy chọn vài món ngon nhé!</p>`;
  } else {
    list.innerHTML = state.cart
      .map(
        (item) => `
        <div class="cart-line">
          <span class="cart-line-name">${escapeHtml(item.name)}</span>
          <div class="cart-line-qty">
            <button type="button" class="qty-btn" data-action="dec" data-product-id="${item.productId}">−</button>
            <span>${item.quantity}</span>
            <button type="button" class="qty-btn" data-action="inc" data-product-id="${item.productId}">+</button>
          </div>
          <span class="cart-line-price">${formatMoney(item.price * item.quantity)}</span>
        </div>`
      )
      .join("");

    list.querySelectorAll(".qty-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const productId = Number(btn.dataset.productId);
        const delta = btn.dataset.action === "inc" ? 1 : -1;
        changeQuantity(productId, delta);
      });
    });
  }

  const subtotal = cartSubtotal();
  const discount = state.appliedVoucher ? Math.min(subtotal, state.appliedVoucher.discountAmount || 0) : 0;
  const finalTotal = Math.max(0, subtotal - discount);

  document.getElementById("cartDrawerSubtotal").textContent = formatMoney(subtotal);
  const discRow = document.getElementById("cartDiscountRow");
  if (discRow) {
    if (discount > 0 && state.appliedVoucher) {
      discRow.classList.remove("d-none");
      document.getElementById("cartAppliedVoucherTag").textContent = state.appliedVoucher.code;
      document.getElementById("cartDiscountAmount").textContent = "-" + formatMoney(discount);
    } else {
      discRow.classList.add("d-none");
    }
  }
  const finalEl = document.getElementById("cartFinalTotal");
  if (finalEl) finalEl.textContent = formatMoney(finalTotal);
  const estimate = document.getElementById("checkoutLoyaltyEstimate");
  if (estimate) {
    const points = Math.floor(finalTotal / 10000);
    estimate.classList.toggle("d-none", points < 1);
    estimate.textContent = points > 0
      ? `Bạn sẽ nhận khoảng ${points.toLocaleString("vi-VN")} Xu sau khi thanh toán thành công.`
      : "";
  }
}

function getSelectedPaymentInfo() {
  const val = state.selectedPayment || "VNPAY";
  if (val.startsWith("WALLET:")) {
    const id = Number(val.split(":")[1]);
    const w = state.wallets.find((item) => item.id === id);
    if (w) return { mode: "WALLET", wallet: w, label: `${w.methodType} · ${w.providerName}` };
  }
  if (val === "COD") {
    return { mode: "COD", wallet: null, label: "COD" };
  }
  return { mode: "VNPAY", wallet: null, label: "VNPAY" };
}

function updateCheckoutSubmitLabel() {
  const btn = document.getElementById("checkoutSubmitBtn");
  if (!btn) return;
  const info = getSelectedPaymentInfo();
  if (info.mode === "WALLET") {
    btn.textContent = `Đặt hàng & Thanh toán ${info.wallet.providerName}`;
  } else if (info.mode === "COD") {
    btn.textContent = "Đặt hàng (Thanh toán khi nhận)";
  } else {
    btn.textContent = "Đặt hàng & Thanh toán VNPay";
  }
}

function renderCheckoutPaymentOptions() {
  const container = document.getElementById("checkoutPaymentOptions");
  if (!container) return;

  const walletRadios = (state.wallets || []).map((w) => {
    const val = `WALLET:${w.id}`;
    const icon = w.methodType === "BANK" ? "bi-bank2" : "bi-wallet2";
    return `
      <label class="pay-option-item">
        <input type="radio" class="form-check-input mt-0" name="checkoutPayOpt" value="${val}" ${
          state.selectedPayment === val ? "checked" : ""
        } />
        <i class="bi ${icon} text-primary"></i>
        <div class="flex-grow-1 small">
          <div class="fw-semibold">${escapeHtml(w.providerName)} ${w.isDefault ? '<span class="badge text-bg-warning ms-1">Mặc định</span>' : ""}</div>
          <div class="text-muted" style="font-size:0.75rem;">${escapeHtml(w.accountLabel)} · ${escapeHtml(w.maskedNumber)}</div>
        </div>
      </label>`;
  });

  container.innerHTML = [
    ...walletRadios,
    `
      <label class="pay-option-item">
        <input type="radio" class="form-check-input mt-0" name="checkoutPayOpt" value="VNPAY" ${
          state.selectedPayment === "VNPAY" ? "checked" : ""
        } />
        <i class="bi bi-qr-code-scan text-primary"></i>
        <div class="flex-grow-1 small">
          <div class="fw-semibold">Cổng thanh toán VNPay</div>
          <div class="text-muted" style="font-size:0.75rem;">Quét QR, ATM nội địa hoặc thẻ quốc tế</div>
        </div>
      </label>`,
    `
      <label class="pay-option-item">
        <input type="radio" class="form-check-input mt-0" name="checkoutPayOpt" value="COD" ${
          state.selectedPayment === "COD" ? "checked" : ""
        } />
        <i class="bi bi-cash-coin text-success"></i>
        <div class="flex-grow-1 small">
          <div class="fw-semibold">Thanh toán khi nhận hàng (COD)</div>
          <div class="text-muted" style="font-size:0.75rem;">Trả tiền mặt trực tiếp cho tài xế giao hàng</div>
        </div>
      </label>`,
  ].join("");

  container.querySelectorAll("input[name='checkoutPayOpt']").forEach((radio) => {
    radio.addEventListener("change", () => {
      state.selectedPayment = radio.value;
      updateCheckoutSubmitLabel();
    });
  });
  updateCheckoutSubmitLabel();
}

function renderVoucherSelectOptions() {
  const sel = document.getElementById("checkoutVoucherSelect");
  if (!sel) return;
  const unused = (state.myVouchers || []).filter((av) => !av.used);
  if (unused.length === 0) {
    sel.classList.add("d-none");
    return;
  }
  sel.classList.remove("d-none");
  sel.innerHTML =
    `<option value="">-- Chọn voucher từ ví (${unused.length} mã khả dụng) --</option>` +
    unused
      .map((av) => {
        const v = av.voucher;
        const valText = v.discountType === "PERCENT" ? `-${Math.round(v.discountValue)}%` : `-${formatMoney(v.discountValue)}`;
        return `<option value="${escapeHtml(v.code)}">${escapeHtml(v.code)} (${valText} · tối thiểu ${formatMoney(v.minOrderValue)})</option>`;
      })
      .join("");
}

async function applyVoucherCode(code, silent = false) {
  const clean = (code || "").trim().toUpperCase();
  const statusEl = document.getElementById("voucherApplyStatus");
  const clearBtn = document.getElementById("clearVoucherBtn");

  if (!clean) {
    clearAppliedVoucher();
    return;
  }
  if (!isLoggedIn() || isTokenExpired()) {
    if (!silent) {
      statusEl.innerHTML = `<span class="text-danger">Vui lòng đăng nhập để áp dụng mã giảm giá.</span>`;
    }
    return;
  }
  if (cartSubtotal() <= 0) {
    if (!silent) {
      statusEl.innerHTML = `<span class="text-warning">Hãy thêm món vào giỏ trước khi áp dụng voucher.</span>`;
    }
    return;
  }

  try {
    const res = await apiFetch("/vouchers/preview", {
      method: "POST",
      body: JSON.stringify({ code: clean, subtotal: cartSubtotal() }),
    });
    const body = await readBody(res);
    if (!res.ok) {
      state.appliedVoucher = null;
      clearBtn?.classList.add("d-none");
      statusEl.innerHTML = `<span class="text-danger">${escapeHtml(typeof body === "string" ? body : "Mã không hợp lệ.")}</span>`;
      renderCartDrawer();
      return;
    }
    state.appliedVoucher = {
      code: body.code,
      title: body.title,
      discountAmount: Number(body.discountAmount || 0),
    };
    document.getElementById("checkoutVoucherCode").value = body.code;
    const sel = document.getElementById("checkoutVoucherSelect");
    if (sel) sel.value = body.code;
    clearBtn?.classList.remove("d-none");
    statusEl.innerHTML = `<span class="text-success fw-semibold"><i class="bi bi-check-circle-fill me-1"></i>${escapeHtml(body.message)}</span>`;
    renderCartDrawer();
  } catch (err) {
    if (!silent) statusEl.innerHTML = `<span class="text-danger">${escapeHtml(err.message)}</span>`;
  }
}

function clearAppliedVoucher() {
  state.appliedVoucher = null;
  localStorage.removeItem("restaurant_selected_voucher");
  const inp = document.getElementById("checkoutVoucherCode");
  const sel = document.getElementById("checkoutVoucherSelect");
  const statusEl = document.getElementById("voucherApplyStatus");
  const clearBtn = document.getElementById("clearVoucherBtn");
  if (inp) inp.value = "";
  if (sel) sel.value = "";
  if (statusEl) statusEl.textContent = "";
  clearBtn?.classList.add("d-none");
  renderCartDrawer();
}

function renderPromoVoucherStrip() {
  const strip = document.getElementById("promoVoucherStrip");
  if (!strip) return;
  if (!state.publicEvents || state.publicEvents.length === 0) {
    strip.innerHTML = `<div class="small text-muted">Hiện chưa có mã ưu đãi mới.</div>`;
    return;
  }
  const ownedUnused = new Set(
    (state.myVouchers || []).filter((av) => !av.used).map((av) => av.voucher.code)
  );
  strip.innerHTML = state.publicEvents
    .map((v) => {
      const saved = ownedUnused.has(v.code);
      const badge =
        v.discountType === "PERCENT"
          ? `Giảm ${Math.round(v.discountValue)}%`
          : `Giảm ${formatMoney(v.discountValue)}`;
      return `
        <div class="promo-mini-card">
          <div class="min-w-0">
            <div class="small d-flex align-items-center flex-wrap gap-1 mb-1">
              <span class="promo-discount-label">${escapeHtml(badge)}</span>
              <span class="voucher-code-pill">${escapeHtml(v.code)}</span>
            </div>
            <div class="small fw-semibold text-truncate">${escapeHtml(v.title)}</div>
            <div class="text-muted" style="font-size:0.74rem;">Đơn từ ${formatMoney(v.minOrderValue)}</div>
          </div>
          ${
            saved
              ? `<button type="button" class="btn btn-outline-success btn-sm flex-shrink-0" data-use-strip-code="${escapeHtml(v.code)}">Dùng mã</button>`
              : `<button type="button" class="btn btn-primary btn-sm flex-shrink-0" data-claim-strip-code="${escapeHtml(v.code)}">Lưu mã</button>`
          }
        </div>`;
    })
    .join("");
}

function renderDeliveryDefaultsControls() {
  const prof = state.profile;
  const phoneBar = document.getElementById("checkoutPhoneModeBar");
  const addrBar = document.getElementById("checkoutAddressModeBar");
  const modalDefBar = document.getElementById("modalDefaultAddressBar");
  const phoneInput = document.getElementById("checkoutPhone");
  const addrInput = document.getElementById("checkoutAddress");

  if (phoneBar) {
    if (prof && prof.phoneNumber) {
      phoneBar.classList.remove("d-none");
      const isDefault = phoneInput.value.trim() === prof.phoneNumber.trim();
      phoneBar.innerHTML = `
        <div class="delivery-mode-pills">
          <label class="delivery-mode-pill">
            <input type="radio" class="form-check-input mt-0" name="phonePickMode" value="DEFAULT" ${isDefault ? "checked" : ""} />
            <span class="text-truncate">SĐT mặc định (${escapeHtml(prof.phoneNumber)})</span>
          </label>
          <label class="delivery-mode-pill">
            <input type="radio" class="form-check-input mt-0" name="phonePickMode" value="CUSTOM" ${!isDefault ? "checked" : ""} />
            <span>Chỉnh SĐT khác</span>
          </label>
        </div>`;
      phoneBar.querySelectorAll("input[name='phonePickMode']").forEach((r) => {
        r.addEventListener("change", () => {
          if (r.value === "DEFAULT") {
            phoneInput.value = prof.phoneNumber;
          } else {
            phoneInput.focus();
            phoneInput.select();
          }
        });
      });
    } else {
      phoneBar.classList.add("d-none");
    }
  }

  if (addrBar) {
    if (prof && prof.defaultAddress) {
      addrBar.classList.remove("d-none");
      const isDefAddr = addrInput.value.trim() === prof.defaultAddress.trim();
      addrBar.innerHTML = `
        <div class="delivery-mode-pills">
          <label class="delivery-mode-pill" title="${escapeHtml(prof.defaultAddress)}">
            <input type="radio" class="form-check-input mt-0" name="addrPickMode" value="DEFAULT" ${isDefAddr ? "checked" : ""} />
            <span class="text-truncate">Địa chỉ mặc định</span>
          </label>
          <label class="delivery-mode-pill">
            <input type="radio" class="form-check-input mt-0" name="addrPickMode" value="CUSTOM" ${!isDefAddr ? "checked" : ""} />
            <span>Thay đổi địa chỉ khác</span>
          </label>
        </div>`;
      addrBar.querySelectorAll("input[name='addrPickMode']").forEach((r) => {
        r.addEventListener("change", () => {
          if (r.value === "DEFAULT") {
            addrInput.value = prof.defaultAddress;
            if (typeof prof.defaultLat === "number" && typeof prof.defaultLng === "number") {
              state.location = { lat: prof.defaultLat, lng: prof.defaultLng };
              updateLocationStatusUI();
              if (!document.getElementById("locationMapWrap")?.classList.contains("d-none")) {
                renderOrMoveMapPin(prof.defaultLat, prof.defaultLng);
              }
            }
            if (prof.defaultLocationNote && document.getElementById("checkoutLocationNote")) {
              document.getElementById("checkoutLocationNote").value = prof.defaultLocationNote;
            }
            syncHeaderLocationText();
          } else {
            addrInput.focus();
            addrInput.select();
          }
        });
      });
    } else if (prof) {
      addrBar.classList.remove("d-none");
      addrBar.innerHTML = `
        <div class="small text-muted mb-2">
          Chưa có địa chỉ mặc định. <a href="/account?tab=profile" class="fw-semibold text-decoration-none">Thiết lập ngay</a>
        </div>`;
    } else {
      addrBar.classList.add("d-none");
    }
  }

  if (modalDefBar) {
    if (prof && prof.defaultAddress) {
      modalDefBar.classList.remove("d-none");
      modalDefBar.innerHTML = `
        <div class="d-flex justify-content-between align-items-center flex-wrap gap-2">
          <div class="small text-truncate" style="max-width:70%;">
            <i class="bi bi-house-check-fill text-primary me-1"></i>
            <strong>Địa chỉ mặc định:</strong> ${escapeHtml(prof.defaultAddress)}
          </div>
          <button type="button" class="btn btn-sm btn-outline-primary fw-semibold" id="useModalDefaultAddrBtn">
            Dùng địa chỉ này
          </button>
        </div>`;
      document.getElementById("useModalDefaultAddrBtn")?.addEventListener("click", () => {
        document.getElementById("modalAddressInput").value = prof.defaultAddress;
        if (prof.defaultLocationNote) {
          document.getElementById("modalLocationNote").value = prof.defaultLocationNote;
        }
        if (typeof prof.defaultLat === "number" && typeof prof.defaultLng === "number") {
          modalDraftLocation = { lat: prof.defaultLat, lng: prof.defaultLng };
          updateModalMapPin(prof.defaultLat, prof.defaultLng);
        }
        showToast("Đã điền địa chỉ & GPS mặc định");
      });
    } else {
      modalDefBar.classList.add("d-none");
    }
  }
}

async function loadPromoEventsAndCustomerContext() {
  try {
    const res = await fetch(`${CONFIG.API_BASE_URL}/vouchers/events`);
    if (res.ok) state.publicEvents = await readBody(res);
  } catch (e) {}

  if (isLoggedIn() && !isTokenExpired()) {
    try {
      const [profRes, walletRes, hubRes] = await Promise.all([
        apiFetch("/profile/me"),
        apiFetch("/profile/wallets"),
        apiFetch("/vouchers/my"),
      ]);
      if (profRes.ok) {
        const prof = await readBody(profRes);
        state.profile = prof;
        const nameEl = document.getElementById("checkoutName");
        const phoneEl = document.getElementById("checkoutPhone");
        const addrEl = document.getElementById("checkoutAddress");
        if (nameEl && !nameEl.value.trim() && prof.fullName) nameEl.value = prof.fullName;
        if (phoneEl && !phoneEl.value.trim() && prof.phoneNumber) phoneEl.value = prof.phoneNumber;
        if (addrEl && !addrEl.value.trim() && prof.defaultAddress) {
          addrEl.value = prof.defaultAddress;
          if (!state.location && typeof prof.defaultLat === "number" && typeof prof.defaultLng === "number") {
            state.location = { lat: prof.defaultLat, lng: prof.defaultLng };
            updateLocationStatusUI();
          }
          const noteEl = document.getElementById("checkoutLocationNote");
          if (noteEl && !noteEl.value.trim() && prof.defaultLocationNote) {
            noteEl.value = prof.defaultLocationNote;
          }
          syncHeaderLocationText();
        }
      }
      if (walletRes.ok) {
        state.wallets = await readBody(walletRes);
        const defWallet = state.wallets.find((w) => w.isDefault) || state.wallets[0];
        if (defWallet) state.selectedPayment = `WALLET:${defWallet.id}`;
      }
      if (hubRes.ok) {
        const hub = await readBody(hubRes);
        state.myVouchers = hub.myVouchers || [];
      }
    } catch (e) {}
  }

  renderDeliveryDefaultsControls();
  renderPromoVoucherStrip();
  renderVoucherSelectOptions();
  renderCheckoutPaymentOptions();

  const preselectedCode = localStorage.getItem("restaurant_selected_voucher");
  if (preselectedCode) {
    document.getElementById("checkoutVoucherCode").value = preselectedCode;
    if (cartSubtotal() > 0) {
      await applyVoucherCode(preselectedCode, true);
    }
    cartOffcanvas?.show();
  }
}

// ========================================
// ĐẶT HÀNG (POST /api/orders)
// ========================================
async function submitOrder() {
  if (state.cart.length === 0) {
    alert("Giỏ hàng đang trống.");
    return;
  }

  if (!isLoggedIn() || isTokenExpired()) {
    if (
      confirm(
        "Bạn cần đăng nhập để đặt hàng. Chuyển sang trang đăng nhập ngay? (Giỏ hàng của bạn sẽ được giữ nguyên)"
      )
    ) {
      sessionStorage.setItem("postLoginRedirect", "/");
      window.location.href = "/login";
    }
    return;
  }

  const nameInput = document.getElementById("checkoutName");
  const phoneInput = document.getElementById("checkoutPhone");
  const addressInput = document.getElementById("checkoutAddress");
  const customerName = nameInput.value.trim();
  const customerPhone = phoneInput.value.trim();
  const rawAddress = addressInput.value.trim();
  const location = state.location;
  const hasValidPin = Number.isFinite(location?.lat) && Math.abs(location.lat) <= 90
    && Number.isFinite(location?.lng) && Math.abs(location.lng) <= 180;
  const locationNote = document.getElementById("checkoutLocationNote")?.value.trim() || "";
  const foodNote = document.getElementById("checkoutNote").value.trim();

  const missingField = [
    [customerName, nameInput, "Vui lòng nhập họ và tên người nhận."],
    [customerPhone, phoneInput, "Vui lòng nhập số điện thoại người nhận."],
    [rawAddress || hasValidPin, addressInput, "Vui lòng nhập địa chỉ giao hàng hoặc ghim vị trí trên bản đồ."],
  ].find(([filled]) => !filled);
  if (missingField) {
    const [, input, message] = missingField;
    alert(message);
    input.focus();
    return;
  }

  saveCustomerInfo({
    customerName,
    customerPhone,
    deliveryAddress: rawAddress,
    locationNote,
    location: hasValidPin ? location : null,
  });

  // Gắn tọa độ GPS vào cuối deliveryAddress để tài xế mở đúng ghim trên Google Maps
  let deliveryAddress = rawAddress;
  if (hasValidPin) {
    const gpsTag = ` [GPS: ${location.lat.toFixed(5)},${location.lng.toFixed(5)}]`;
    const maxAddrLen = 250 - gpsTag.length;
    const address = rawAddress ? parseDeliveryAddress(rawAddress).address : "Vị trí giao hàng đã ghim";
    deliveryAddress = address.slice(0, maxAddrLen).trim() + gpsTag;
  }

  const noteParts = [];
  if (locationNote) noteParts.push(`Định vị: ${locationNote}`);
  if (foodNote) noteParts.push(`Ghi chú món: ${foodNote}`);
  const note = noteParts.join(" | ").slice(0, 500);

  const payInfo = getSelectedPaymentInfo();
  const payload = {
    orderType: "DELIVERY",
    customerName,
    customerPhone,
    deliveryAddress,
    note,
    voucherCode: state.appliedVoucher ? state.appliedVoucher.code : null,
    paymentMethod: payInfo.mode === "WALLET" ? "VNPay (phương thức đã lưu)" : payInfo.label,
    items: state.cart.map((item) => ({ productId: item.productId, quantity: item.quantity })),
  };

  const submitBtn = document.getElementById("checkoutSubmitBtn");
  submitBtn.disabled = true;
  submitBtn.textContent = "Đang gửi đơn...";

  try {
    const response = await apiFetch("/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const body = await readBody(response);

    if (!response.ok) {
      alert(typeof body === "string" ? body : "Đặt hàng thất bại.");
      return;
    }

    state.cart = [];
    saveCartToStorage();
    clearAppliedVoucher();
    renderProductGrid();
    renderCartBadge();
    renderCartDrawer();
    cartOffcanvas.hide();

    // Reload lại voucher của khách sau khi đã sử dụng
    if (isLoggedIn()) {
      apiFetch("/vouchers/my").then(async (r) => {
        if (r.ok) {
          const hub = await readBody(r);
          state.myVouchers = hub.myVouchers || [];
          renderVoucherSelectOptions();
          renderPromoVoucherStrip();
        }
      });
    }

    if (payInfo.mode === "WALLET" && payInfo.wallet) {
      openWalletPayModal(body, payInfo.wallet);
    } else if (payInfo.mode === "COD") {
      showOrderSuccessBanner(
        `Đặt hàng #${body.id} thành công (Thanh toán khi nhận hàng · Tổng ${formatMoney(body.totalPrice)})!`,
        body.id
      );
    } else {
      await redirectToVNPay(body.id);
    }
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  } finally {
    submitBtn.disabled = false;
    updateCheckoutSubmitLabel();
  }
}

function showOrderSuccessBanner(text, orderId, alertClass = "alert-success") {
  const banner = document.getElementById("paymentResultBanner");
  banner.innerHTML = `
    <div class="alert ${alertClass} d-flex justify-content-between align-items-center flex-wrap gap-2">
      <span>${escapeHtml(text)}</span>
      <div class="d-flex gap-2">
        <a href="/customer-orders" class="btn btn-sm btn-primary">Xem đơn của tôi</a>
        <a href="/chat?orderId=${orderId}" class="btn btn-sm btn-outline-dark">Chat với nhà hàng</a>
      </div>
    </div>`;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function openWalletPayModal(order, wallet) {
  state.pendingWalletPay = { orderId: order.id, walletId: wallet.id, wallet };
  document.getElementById("wpOrderId").textContent = `#${order.id}`;
  document.getElementById("wpProvider").textContent = wallet.providerName;
  document.getElementById("wpDetail").textContent = `${wallet.accountLabel} · ${wallet.maskedNumber}`;
  document.getElementById("wpAmount").textContent = formatMoney(order.totalPrice);
  document.getElementById("wpAlert").classList.add("d-none");
  const el = document.getElementById("walletPayModal");
  if (el && typeof bootstrap !== "undefined") {
    bootstrap.Modal.getOrCreateInstance(el).show();
  }
}

async function redirectToVNPay(orderId) {
  try {
    const response = await apiFetch(`/payment/create_url?orderId=${orderId}`);
    const paymentUrl = await readBody(response);

    if (!response.ok) {
      alert(
        (typeof paymentUrl === "string" ? paymentUrl : "Không tạo được link thanh toán VNPay.") +
          ` Đơn #${orderId} vẫn đã được tạo (chưa thanh toán) - vui lòng thử lại hoặc liên hệ nhà hàng.`
      );
      return;
    }

    window.location.href = paymentUrl;
  } catch (err) {
    alert(`Lỗi kết nối tới VNPay: ${err.message}. Đơn #${orderId} vẫn đã được tạo (chưa thanh toán).`);
  }
}

async function showVNPayResultIfAny() {
  const params = new URLSearchParams(window.location.search);
  const status = params.get("paymentStatus");
  const orderId = params.get("orderId");
  if (!status) return;
  const banner = document.getElementById("paymentResultBanner");
  window.history.replaceState({}, "", window.location.pathname);
  const message = document.createElement("div");
  message.className = "alert alert-warning";
  message.textContent = "Chưa xác nhận được thanh toán. Vui lòng xem trạng thái trong Đơn của tôi hoặc liên hệ nhà hàng.";
  banner.replaceChildren(message);
  if (!orderId || !/^[1-9][0-9]{0,8}$/.test(orderId) || !isLoggedIn() || isTokenExpired()) return;
  try {
    const path = getCurrentUser().role === "CUSTOMER" ? "/orders/customer" : "/orders";
    const response = await apiFetch(path);
    const orders = await readBody(response);
    const order = response.ok && Array.isArray(orders) ? orders.find(o => o.id === Number(orderId)) : null;
    if (!order) return;
    if (order.paid) {
      message.className = "alert alert-success";
      message.textContent = `Đơn #${order.id} đã thanh toán thành công.`;
    } else {
      message.textContent = `Đơn #${order.id} chưa được xác nhận thanh toán. Hệ thống đang chờ kết quả VNPay; xem lại trong Đơn của tôi.`;
    }
    const link = document.createElement("a");
    link.href = `/chat?orderId=${order.id}`;
    link.className = "btn btn-sm btn-outline-dark ms-2";
    link.textContent = "Chat với nhà hàng";
    message.appendChild(link);
  } catch (error) { console.error("Không đọc được trạng thái thanh toán", error); }
}

// ========================================
// ĐẶT BÀN ONLINE (RESERVATION)
// ========================================
const resCart = [];
const resFilter = { categoryId: "ALL", keyword: "" };
let reservationModal = null;

function getReservationModal() {
  const el = document.getElementById("reservationModal");
  if (!el || typeof bootstrap === "undefined" || !bootstrap.Modal) return null;
  reservationModal = bootstrap.Modal.getOrCreateInstance(el);
  return reservationModal;
}

function initReservationModal() {
  const openBtn = document.getElementById("openReservationBtn");
  const openBtn2 = document.getElementById("openReservationBtnSecondary");
  if (!document.getElementById("reservationModal") || !openBtn) return;

  openBtn.addEventListener("click", openReservationModal);
  if (openBtn2) openBtn2.addEventListener("click", openReservationModal);
  document.getElementById("resSubmitBtn").addEventListener("click", submitReservation);

  document.getElementById("resCategoryFilter").addEventListener("change", (e) => {
    resFilter.categoryId = e.target.value === "ALL" ? "ALL" : Number(e.target.value);
    renderResProducts();
  });
  document.getElementById("resProductSearch").addEventListener("input", (e) => {
    resFilter.keyword = e.target.value.trim().toLowerCase();
    renderResProducts();
  });

  ["resProductList", "resCartList"].forEach((id) => {
    document.getElementById(id).addEventListener("click", (e) => {
      const btn = e.target.closest("[data-res-action]");
      if (!btn) return;
      changeResQuantity(Number(btn.dataset.productId), btn.dataset.resAction === "inc" ? 1 : -1);
    });
  });
}

function openReservationModal() {
  if (!isLoggedIn() || isTokenExpired()) {
    if (confirm("Bạn cần đăng nhập để đặt bàn. Chuyển sang trang đăng nhập ngay?")) {
      sessionStorage.setItem("postLoginRedirect", "/");
      window.location.href = "/login";
    }
    return;
  }

  resCart.length = 0;
  resFilter.categoryId = "ALL";
  resFilter.keyword = "";

  const saved = loadSavedCustomerInfo();
  document.getElementById("resName").value = saved.customerName || "";
  document.getElementById("resPhone").value = saved.customerPhone || "";
  document.getElementById("resNote").value = "";
  document.getElementById("resProductSearch").value = "";

  const timeInput = document.getElementById("resTime");
  const now = new Date();
  timeInput.min = toDatetimeLocalValue(now);
  timeInput.value = "";

  document.getElementById("resCategoryFilter").innerHTML =
    `<option value="ALL">Tất cả danh mục</option>` +
    state.categories.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");

  renderResProducts();
  renderResCart();
  const modal = getReservationModal();
  if (modal) modal.show();
}

function renderResProducts() {
  const container = document.getElementById("resProductList");
  const products = state.products.filter((p) => {
    if (resFilter.categoryId !== "ALL" && !(p.category && p.category.id === resFilter.categoryId)) return false;
    if (resFilter.keyword && !p.name.toLowerCase().includes(resFilter.keyword)) return false;
    return true;
  });

  if (products.length === 0) {
    container.innerHTML = `<p class="text-muted small p-3 mb-0">Không có món phù hợp.</p>`;
    return;
  }

  container.innerHTML = products
    .map((p) => {
      const qty = resCart.find((i) => i.productId === p.id)?.quantity || 0;
      return `
      <div class="d-flex align-items-center justify-content-between px-3 py-2 border-bottom">
        <div class="me-2">
          <div class="fw-semibold small">${escapeHtml(p.name)}</div>
          <div class="text-danger small">${formatMoney(p.price)}</div>
        </div>
        <div class="d-flex align-items-center gap-2">
          ${qty > 0 ? `
            <button type="button" class="qty-btn" data-res-action="dec" data-product-id="${p.id}">−</button>
            <span style="min-width:20px;text-align:center;">${qty}</span>` : ""}
          <button type="button" class="qty-btn" data-res-action="inc" data-product-id="${p.id}">+</button>
        </div>
      </div>`;
    })
    .join("");
}

function changeResQuantity(productId, delta) {
  const existing = resCart.find((i) => i.productId === productId);
  if (existing) {
    existing.quantity += delta;
    if (existing.quantity <= 0) {
      resCart.splice(resCart.indexOf(existing), 1);
    }
  } else if (delta > 0) {
    const product = state.products.find((p) => p.id === productId);
    if (!product) return;
    resCart.push({ productId: product.id, name: product.name, price: product.price, quantity: 1 });
  }
  renderResProducts();
  renderResCart();
}

function renderResCart() {
  const list = document.getElementById("resCartList");
  const totalEl = document.getElementById("resCartTotal");

  if (resCart.length === 0) {
    list.innerHTML = `<p class="text-muted small mb-0">Chưa chọn món nào - bạn có thể gọi món khi đến nhà hàng.</p>`;
    totalEl.textContent = formatMoney(0);
    return;
  }

  list.innerHTML = resCart
    .map(
      (item) => `
      <div class="d-flex justify-content-between align-items-center small py-1">
        <span class="fw-semibold">${escapeHtml(item.name)}</span>
        <div class="d-flex align-items-center gap-2">
          <button type="button" class="qty-btn" data-res-action="dec" data-product-id="${item.productId}">−</button>
          <span>${item.quantity}</span>
          <button type="button" class="qty-btn" data-res-action="inc" data-product-id="${item.productId}">+</button>
          <span style="min-width:90px;text-align:right;">${formatMoney(item.price * item.quantity)}</span>
        </div>
      </div>`
    )
    .join("");

  totalEl.textContent = formatMoney(resCart.reduce((s, i) => s + i.price * i.quantity, 0));
}

async function submitReservation() {
  if (!isLoggedIn() || isTokenExpired()) {
    sessionStorage.setItem("postLoginRedirect", "/");
    window.location.href = "/login";
    return;
  }

  const customerName = document.getElementById("resName").value.trim();
  const customerPhone = document.getElementById("resPhone").value.trim().replace(/[\s.-]/g, "");
  const reservationTime = document.getElementById("resTime").value;
  const note = document.getElementById("resNote").value.trim();

  if (!customerName) return alert("Vui lòng nhập họ và tên.");
  if (!/^(0|\+84)\d{9}$/.test(customerPhone)) return alert("Số điện thoại không hợp lệ (VD: 0912345678).");
  if (!reservationTime) return alert("Vui lòng chọn ngày và giờ đến.");
  if (!(parseRestaurantTime(reservationTime) > new Date())) return alert("Giờ đến phải ở trong tương lai.");

  const payload = {
    orderType: "RESERVATION",
    customerName,
    customerPhone,
    reservationTime,
    note,
    items: resCart.map((i) => ({ productId: i.productId, quantity: i.quantity })),
  };

  const btn = document.getElementById("resSubmitBtn");
  btn.disabled = true;
  btn.textContent = "Đang gửi...";

  try {
    const response = await apiFetch("/orders", { method: "POST", body: JSON.stringify(payload) });
    const body = await readBody(response);

    if (!response.ok) {
      alert(typeof body === "string" ? body : "Đặt bàn thất bại, vui lòng thử lại.");
      return;
    }

    saveCustomerInfo({ ...loadSavedCustomerInfo(), customerName, customerPhone });
    getReservationModal()?.hide();
    resCart.length = 0;

    const when = parseRestaurantTime(reservationTime).toLocaleString("vi-VN", { timeZone: RESTAURANT_TIME_ZONE,
      day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
    });
    document.getElementById("paymentResultBanner").innerHTML = `
      <div class="alert alert-success d-flex justify-content-between align-items-center flex-wrap gap-2">
        <span>Đã gửi yêu cầu đặt bàn #${body.id} lúc ${when}. Nhà hàng sẽ liên hệ xác nhận qua số ${escapeHtml(customerPhone)}.</span>
        <a href="/customer-orders" class="btn btn-sm btn-outline-dark">Xem đơn của tôi</a>
      </div>`;
    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Gửi yêu cầu đặt bàn";
  }
}

// ========================================
// ĐỊNH VỊ GPS + TÌM ĐỊA CHỈ + BẢN ĐỒ KÉO GHIM
// ========================================
function syncHeaderLocationText() {
  const labelEl = document.getElementById("headerLocationText");
  const addrInput = document.getElementById("checkoutAddress");
  if (!labelEl) return;
  const addr = addrInput?.value.trim();
  if (addr) {
    labelEl.textContent = addr;
  } else if (state.location) {
    labelEl.textContent = `${state.location.lat.toFixed(4)}, ${state.location.lng.toFixed(4)}`;
  } else {
    labelEl.textContent = "Chọn vị trí giao hàng";
  }
}

function renderLocationStatusInto(el, loc) {
  if (!el) return;
  if (!loc) {
    el.className = "location-status";
    el.innerHTML = `<span class="text-muted">Chưa gắn tọa độ GPS — bấm <strong>Định vị hiện tại</strong> để lấy vị trí chính xác.</span>`;
    return;
  }
  const accText = loc.accuracy ? ` (±${Math.round(loc.accuracy)}m)` : "";
  const mapLink = `https://www.google.com/maps/search/?api=1&query=${loc.lat.toFixed(6)},${loc.lng.toFixed(6)}`;
  el.className = "location-status is-pinned";
  el.innerHTML = `
    <span>✓ Đã ghim tọa độ <strong>${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}</strong>${accText}</span>
    <a href="${mapLink}" target="_blank" rel="noopener" class="location-map-link">Xem Google Maps ↗</a>
  `;
}

function updateLocationStatusUI() {
  renderLocationStatusInto(document.getElementById("locationStatus"), state.location);
  syncHeaderLocationText();
}

async function reverseGeocode(lat, lng) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&accept-language=vi`;
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.address) {
      const a = data.address;
      const roadPart = [a.house_number, a.road || a.pedestrian || a.residential].filter(Boolean).join(" ");
      const wardPart = a.suburb || a.quarter || a.village || a.town || a.city_district;
      const cityPart = a.city || a.state || a.province;
      const compact = [roadPart, wardPart, cityPart].filter(Boolean).join(", ");
      return compact || data.display_name || null;
    }
    return data?.display_name || null;
  } catch {
    return null;
  }
}

async function searchAddressSuggestions(query) {
  const resultsEl = document.getElementById("locSearchResults");
  if (!resultsEl) return;
  if (!query.trim()) {
    resultsEl.classList.add("d-none");
    return;
  }

  resultsEl.classList.remove("d-none");
  resultsEl.innerHTML = `<div class="p-2 small text-muted">Đang tìm kiếm địa chỉ...</div>`;

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=vn&limit=5&accept-language=vi&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    const items = await res.json();
    if (!Array.isArray(items) || items.length === 0) {
      resultsEl.innerHTML = `<div class="p-2 small text-muted">Không tìm thấy địa chỉ phù hợp. Bạn có thể tự nhập hoặc kéo ghim trên bản đồ.</div>`;
      return;
    }
    resultsEl.innerHTML = items
      .map(
        (item) => `
        <button type="button" class="loc-search-item" data-lat="${item.lat}" data-lon="${item.lon}" data-name="${escapeHtml(item.display_name)}">
          <i class="bi bi-geo-alt me-1 text-danger"></i>${escapeHtml(item.display_name)}
        </button>`
      )
      .join("");

    resultsEl.querySelectorAll(".loc-search-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const lat = Number(btn.dataset.lat);
        const lng = Number(btn.dataset.lon);
        modalDraftLocation = { lat, lng, accuracy: null };
        document.getElementById("modalAddressInput").value = btn.dataset.name;
        resultsEl.classList.add("d-none");
        updateModalMapPin(lat, lng);
      });
    });
  } catch {
    resultsEl.innerHTML = `<div class="p-2 small text-danger">Không tra cứu được lúc này. Vui lòng kéo ghim trên bản đồ.</div>`;
  }
}

function renderOrMoveMapPin(lat, lng) {
  const wrap = document.getElementById("locationMapWrap");
  const mapEl = document.getElementById("locationMap");
  if (!wrap || !mapEl) return;

  wrap.classList.remove("d-none");

  if (typeof L === "undefined") {
    mapEl.innerHTML = `<div class="p-3 text-center small text-muted">Tọa độ (${lat.toFixed(5)}, ${lng.toFixed(5)}) đã được lưu để gửi cho tài xế.</div>`;
    return;
  }

  if (!locationMap) {
    locationMap = L.map(mapEl, { zoomControl: true }).setView([lat, lng], 17);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "© OpenStreetMap",
    }).addTo(locationMap);

    locationMarker = L.marker([lat, lng], { draggable: true }).addTo(locationMap);
    locationMarker.on("dragend", async () => {
      const pos = locationMarker.getLatLng();
      state.location = { lat: pos.lat, lng: pos.lng, accuracy: null };
      updateLocationStatusUI();
      const addr = await reverseGeocode(pos.lat, pos.lng);
      if (addr) {
        document.getElementById("checkoutAddress").value = addr;
        syncHeaderLocationText();
      }
    });
  } else {
    locationMap.setView([lat, lng], Math.max(locationMap.getZoom(), 16));
    locationMarker.setLatLng([lat, lng]);
  }

  setTimeout(() => locationMap.invalidateSize(), 180);
}

function updateModalMapPin(lat, lng) {
  const mapEl = document.getElementById("modalMap");
  const coordsLabel = document.getElementById("modalCoordsLabel");
  if (coordsLabel) coordsLabel.textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  renderLocationStatusInto(document.getElementById("modalLocationStatus"), modalDraftLocation);
  if (!mapEl || typeof L === "undefined") return;

  if (!modalMap) {
    modalMap = L.map(mapEl, { zoomControl: true }).setView([lat, lng], 16);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "© OpenStreetMap",
    }).addTo(modalMap);

    modalMarker = L.marker([lat, lng], { draggable: true }).addTo(modalMap);
    const onMove = async (newLat, newLng) => {
      modalDraftLocation = { lat: newLat, lng: newLng, accuracy: null };
      if (coordsLabel) coordsLabel.textContent = `${newLat.toFixed(5)}, ${newLng.toFixed(5)}`;
      renderLocationStatusInto(document.getElementById("modalLocationStatus"), modalDraftLocation);
      const addr = await reverseGeocode(newLat, newLng);
      if (addr) document.getElementById("modalAddressInput").value = addr;
    };

    modalMarker.on("dragend", () => {
      const pos = modalMarker.getLatLng();
      onMove(pos.lat, pos.lng);
    });
    modalMap.on("click", (e) => {
      modalMarker.setLatLng(e.latlng);
      onMove(e.latlng.lat, e.latlng.lng);
    });
  } else {
    modalMap.setView([lat, lng], Math.max(modalMap.getZoom(), 16));
    modalMarker.setLatLng([lat, lng]);
  }

  setTimeout(() => modalMap.invalidateSize(), 180);
}

function requestGpsPosition(btn, statusEl, onSuccess) {
  if (!navigator.geolocation) {
    alert("Trình duyệt trên thiết bị này không hỗ trợ định vị GPS.");
    return;
  }
  if (!window.isSecureContext) {
    alert(
      "Trình duyệt chỉ cho phép bật GPS khi mở qua localhost hoặc HTTPS. Nếu mở qua IP LAN trên điện thoại, hãy dùng HTTPS hoặc kéo ghim trên bản đồ."
    );
    return;
  }

  const originalText = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Đang định vị...';
  if (statusEl) {
    statusEl.className = "location-status";
    statusEl.innerHTML = `<span class="text-muted">Đang lấy tín hiệu GPS chính xác từ thiết bị...</span>`;
  }

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      await onSuccess(position.coords.latitude, position.coords.longitude, position.coords.accuracy);
      btn.disabled = false;
      btn.innerHTML = originalText;
    },
    (err) => {
      btn.disabled = false;
      btn.innerHTML = originalText;
      let msg = "Không lấy được vị trí hiện tại.";
      if (err.code === 1) msg = "Bạn đã từ chối quyền vị trí. Vui lòng bật quyền Vị trí cho trình duyệt rồi thử lại.";
      else if (err.code === 2) msg = "Thiết bị chưa bật GPS hoặc tín hiệu vị trí không khả dụng.";
      else if (err.code === 3) msg = "Hết thời gian chờ tín hiệu GPS. Vui lòng thử lại.";
      if (statusEl) {
        statusEl.className = "location-status is-error";
        statusEl.textContent = msg;
      }
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
  );
}

function openLocationModal() {
  if (!locationModal) {
    locationModal = new bootstrap.Modal(document.getElementById("locationModal"));
  }
  modalDraftLocation = state.location ? { ...state.location } : null;
  document.getElementById("modalAddressInput").value = document.getElementById("checkoutAddress").value || "";
  document.getElementById("modalLocationNote").value = document.getElementById("checkoutLocationNote").value || "";
  document.getElementById("locSearchResults").classList.add("d-none");
  locationModal.show();
}

function initLocationControls() {
  const locateBtn = document.getElementById("locateMeBtn");
  const toggleMapBtn = document.getElementById("toggleMapBtn");
  const clearGpsBtn = document.getElementById("clearLocationBtn");
  const drawerEl = document.getElementById("cartDrawer");
  const headerLocBtn = document.getElementById("headerLocationBtn");
  const openLocFromCartBtn = document.getElementById("openLocationModalFromCartBtn");
  const locModalEl = document.getElementById("locationModal");

  if (locateBtn) {
    locateBtn.addEventListener("click", () => {
      requestGpsPosition(locateBtn, document.getElementById("locationStatus"), async (lat, lng, accuracy) => {
        state.location = { lat, lng, accuracy };
        updateLocationStatusUI();
        renderOrMoveMapPin(lat, lng);
        const addr = await reverseGeocode(lat, lng);
        if (addr) {
          document.getElementById("checkoutAddress").value = addr;
          syncHeaderLocationText();
        }
      });
    });
  }

  if (toggleMapBtn) {
    toggleMapBtn.addEventListener("click", () => {
      const wrap = document.getElementById("locationMapWrap");
      if (!wrap) return;
      if (!wrap.classList.contains("d-none")) {
        wrap.classList.add("d-none");
        return;
      }
      const lat = state.location?.lat ?? 21.028511;
      const lng = state.location?.lng ?? 105.804817;
      renderOrMoveMapPin(lat, lng);
    });
  }

  if (clearGpsBtn) {
    clearGpsBtn.addEventListener("click", () => {
      state.location = null;
      document.getElementById("locationMapWrap")?.classList.add("d-none");
      updateLocationStatusUI();
    });
  }

  if (headerLocBtn) {
    headerLocBtn.addEventListener("click", openLocationModal);
  }

  if (openLocFromCartBtn) {
    openLocFromCartBtn.addEventListener("click", () => {
      cartOffcanvas?.hide();
      setTimeout(openLocationModal, 220);
    });
  }

  if (locModalEl) {
    locModalEl.addEventListener("shown.bs.modal", () => {
      const lat = modalDraftLocation?.lat ?? 21.028511;
      const lng = modalDraftLocation?.lng ?? 105.804817;
      updateModalMapPin(lat, lng);
    });

    document.getElementById("locSearchBtn")?.addEventListener("click", () => {
      searchAddressSuggestions(document.getElementById("locSearchInput").value);
    });
    document.getElementById("locSearchInput")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        searchAddressSuggestions(e.target.value);
      }
    });

    const modalLocateBtn = document.getElementById("modalLocateMeBtn");
    modalLocateBtn?.addEventListener("click", () => {
      requestGpsPosition(modalLocateBtn, document.getElementById("modalLocationStatus"), async (lat, lng, accuracy) => {
        modalDraftLocation = { lat, lng, accuracy };
        updateModalMapPin(lat, lng);
        const addr = await reverseGeocode(lat, lng);
        if (addr) document.getElementById("modalAddressInput").value = addr;
      });
    });

    document.getElementById("confirmLocationBtn")?.addEventListener("click", () => {
      const newAddr = document.getElementById("modalAddressInput").value.trim();
      const newNote = document.getElementById("modalLocationNote").value.trim();
      if (newAddr) document.getElementById("checkoutAddress").value = newAddr;
      document.getElementById("checkoutLocationNote").value = newNote;
      if (modalDraftLocation) {
        state.location = { ...modalDraftLocation };
        renderOrMoveMapPin(state.location.lat, state.location.lng);
      }
      updateLocationStatusUI();
      renderDeliveryDefaultsControls();
      saveCustomerInfo({
        ...loadSavedCustomerInfo(),
        deliveryAddress: document.getElementById("checkoutAddress").value.trim(),
        locationNote: newNote,
        location: state.location,
      });
      locationModal?.hide();
      showToast("Đã cập nhật vị trí giao hàng");
    });
  }

  if (drawerEl) {
    drawerEl.addEventListener("shown.bs.offcanvas", () => {
      if (locationMap && !document.getElementById("locationMapWrap")?.classList.contains("d-none")) {
        locationMap.invalidateSize();
      }
    });
  }

  document.getElementById("checkoutAddress")?.addEventListener("input", () => {
    syncHeaderLocationText();
    if (state.profile?.defaultAddress) {
      const customRadio = document.querySelector("input[name='addrPickMode'][value='CUSTOM']");
      const defRadio = document.querySelector("input[name='addrPickMode'][value='DEFAULT']");
      const isDef = document.getElementById("checkoutAddress").value.trim() === state.profile.defaultAddress.trim();
      if (isDef && defRadio) defRadio.checked = true;
      else if (!isDef && customRadio) customRadio.checked = true;
    }
  });
  document.getElementById("checkoutPhone")?.addEventListener("input", () => {
    if (state.profile?.phoneNumber) {
      const customRadio = document.querySelector("input[name='phonePickMode'][value='CUSTOM']");
      const defRadio = document.querySelector("input[name='phonePickMode'][value='DEFAULT']");
      const isDef = document.getElementById("checkoutPhone").value.trim() === state.profile.phoneNumber.trim();
      if (isDef && defRadio) defRadio.checked = true;
      else if (!isDef && customRadio) customRadio.checked = true;
    }
  });
  updateLocationStatusUI();
}

// ========================================
// KHỞI ĐỘNG TRANG
// ========================================
(async function init() {
  loadCartFromStorage();
  renderAuthArea();
  showVNPayResultIfAny();

  cartOffcanvas = new bootstrap.Offcanvas(document.getElementById("cartDrawer"));

  const savedInfo = loadSavedCustomerInfo();
  if (savedInfo.customerName) document.getElementById("checkoutName").value = savedInfo.customerName;
  if (savedInfo.customerPhone) document.getElementById("checkoutPhone").value = savedInfo.customerPhone;
  if (savedInfo.deliveryAddress) document.getElementById("checkoutAddress").value = savedInfo.deliveryAddress;
  if (savedInfo.locationNote && document.getElementById("checkoutLocationNote")) {
    document.getElementById("checkoutLocationNote").value = savedInfo.locationNote;
  }
  if (savedInfo.location && typeof savedInfo.location.lat === "number") {
    state.location = savedInfo.location;
  }

  initLocationControls();

  document.getElementById("menuSearchInput")?.addEventListener("input", (e) => {
    state.searchKeyword = e.target.value;
    renderProductGrid();
  });

  document.getElementById("menuSortSelect")?.addEventListener("change", (e) => {
    state.sortBy = e.target.value;
    renderProductGrid();
  });

  document.getElementById("dishModalDec")?.addEventListener("click", () => {
    if (activeModalQty > 1) {
      activeModalQty -= 1;
      updateDishModalQtyUI();
    }
  });
  document.getElementById("dishModalInc")?.addEventListener("click", () => {
    activeModalQty += 1;
    updateDishModalQtyUI();
  });
  document.getElementById("dishModalAddBtn")?.addEventListener("click", () => {
    if (activeModalProduct) {
      addToCart(activeModalProduct, activeModalQty);
      dishDetailModal?.hide();
    }
  });

  document.getElementById("checkoutSubmitBtn").addEventListener("click", submitOrder);

  document.getElementById("applyVoucherBtn")?.addEventListener("click", () => {
    applyVoucherCode(document.getElementById("checkoutVoucherCode").value);
  });
  document.getElementById("clearVoucherBtn")?.addEventListener("click", clearAppliedVoucher);
  document.getElementById("checkoutVoucherSelect")?.addEventListener("change", (e) => {
    if (e.target.value) applyVoucherCode(e.target.value);
    else clearAppliedVoucher();
  });

  document.getElementById("promoVoucherStrip")?.addEventListener("click", async (e) => {
    const claimBtn = e.target.closest("[data-claim-strip-code]");
    if (claimBtn) {
      if (!isLoggedIn() || isTokenExpired()) {
        if (confirm("Vui lòng đăng nhập để lưu mã voucher vào ví của bạn!")) {
          sessionStorage.setItem("postLoginRedirect", "/");
          window.location.href = "/login";
        }
        return;
      }
      const code = claimBtn.dataset.claimStripCode;
      const res = await apiFetch(`/vouchers/claim/${encodeURIComponent(code)}`, { method: "POST" });
      const body = await readBody(res);
      if (!res.ok) {
        alert(typeof body === "string" ? body : "Không thể lưu mã.");
        return;
      }
      showToast(`✓ Đã lưu mã ${code} vào ví voucher`);
      const hubRes = await apiFetch("/vouchers/my");
      if (hubRes.ok) {
        const hub = await readBody(hubRes);
        state.myVouchers = hub.myVouchers || [];
        renderPromoVoucherStrip();
        renderVoucherSelectOptions();
      }
      return;
    }

    const useBtn = e.target.closest("[data-use-strip-code]");
    if (useBtn) {
      const code = useBtn.dataset.useStripCode;
      document.getElementById("checkoutVoucherCode").value = code;
      cartOffcanvas?.show();
      applyVoucherCode(code);
    }
  });

  document.getElementById("wpConfirmBtn")?.addEventListener("click", async () => {
    if (!state.pendingWalletPay) return;
    const btn = document.getElementById("wpConfirmBtn");
    const alertEl = document.getElementById("wpAlert");
    btn.disabled = true;
    alertEl.classList.add("d-none");
    try {
      const { orderId, walletId } = state.pendingWalletPay;
      const res = await apiFetch(`/payment/wallet_pay?orderId=${orderId}&walletId=${walletId}`, { method: "POST" });
      const body = await readBody(res);
      if (!res.ok) {
        alertEl.textContent = typeof body === "string" ? body : "Thanh toán thất bại.";
        alertEl.classList.remove("d-none");
        return;
      }
      window.location.href = body;
    } catch (err) {
      alertEl.textContent = err.message;
      alertEl.classList.remove("d-none");
    } finally {
      btn.disabled = false;
    }
  });

  try {
    await loadMenu();
    renderCategoryTabs();
    renderProductGrid();
    renderCartBadge();
    renderCartDrawer();
  } catch (err) {
    document.getElementById("productGrid").innerHTML =
      `<div class="alert alert-danger">Không tải được menu: ${escapeHtml(err.message)}</div>`;
  }

  await loadPromoEventsAndCustomerContext();

  try {
    initReservationModal();
  } catch (err) {
    console.error("Không khởi tạo được chức năng đặt bàn:", err);
  }
})();
