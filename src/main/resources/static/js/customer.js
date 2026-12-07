/**
 * customer.js
 * Logic cho index.html (Phase 4 - Khách tự đặt Delivery).
 * Yêu cầu js/auth.js đã được load trước file này.
 *
 * LƯU Ý QUAN TRỌNG VỀ BACKEND:
 * - GET /api/products và /api/categories là public -> khách chưa đăng nhập vẫn
 *   xem được menu bình thường.
 * - POST /api/orders KHÔNG nằm trong danh sách permitAll của SecurityConfig,
 *   nên rơi vào rule .anyRequest().authenticated() -> khách BẮT BUỘC phải đăng
 *   nhập (có tài khoản CUSTOMER) mới đặt hàng được. Vì vậy nút "Đặt hàng" sẽ
 *   kiểm tra đăng nhập trước, nếu chưa có sẽ điều hướng sang login.html rồi
 *   quay lại đúng trang này sau khi đăng nhập thành công (xem postLoginRedirect
 *   trong login.html).
 * - Backend hiện KHÔNG có API "lấy thông tin tài khoản của chính mình", nên
 *   Frontend không thể tự điền sẵn Họ tên/SĐT của khách từ tài khoản đã đăng
 *   nhập - khách phải tự nhập lại ở form giao hàng mỗi lần đặt (có lưu tạm vào
 *   localStorage để lần sau đỡ phải gõ lại).
 */

const CART_KEY = "restaurant_cart";
const CUSTOMER_INFO_KEY = "restaurant_customer_info";

const state = {
  categories: [],
  products: [],
  selectedCategoryId: "ALL",
  searchTerm: "",
  sortOrder: "default",
  cart: [], // { productId, name, price, quantity }
};

let cartOffcanvas;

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

// ========================================
// GIỎ HÀNG - LƯU TẠM Ở localStorage (khác token, khách vẫn giữ giỏ hàng
// kể cả khi bị điều hướng sang trang đăng nhập rồi quay lại)
// ========================================
function loadCartFromStorage() {
  try {
    const raw = localStorage.getItem(CART_KEY);
    const savedCart = raw ? JSON.parse(raw) : [];
    state.cart = Array.isArray(savedCart) ? savedCart.filter((item) => item && item.productId != null &&
      Number.isFinite(Number(item.price)) && Number(item.quantity) > 0)
      .map((item) => ({ ...item, price: Number(item.price), quantity: Number(item.quantity) })) : [];
  } catch (err) {
    state.cart = [];
  }
}

function saveCartToStorage() {
  localStorage.setItem(CART_KEY, JSON.stringify(state.cart));
}

function loadSavedCustomerInfo() {
  try {
    const raw = localStorage.getItem(CUSTOMER_INFO_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (err) {
    return {};
  }
}

function saveCustomerInfo(info) {
  localStorage.setItem(CUSTOMER_INFO_KEY, JSON.stringify(info));
}

// ========================================
// TẢI DỮ LIỆU MENU (PUBLIC - không cần token)
// ========================================
async function loadMenu() {
  const [categoriesRes, productsRes] = await Promise.all([
    fetch(`${CONFIG.API_BASE_URL}/categories`),
    fetch(`${CONFIG.API_BASE_URL}/products`),
  ]);
  if (!categoriesRes.ok || !productsRes.ok) throw new Error("Không tải được thực đơn.");
  const [categories, allProducts] = await Promise.all([
    readBody(categoriesRes),
    readBody(productsRes),
  ]);
  if (!Array.isArray(categories) || !Array.isArray(allProducts)) {
    throw new Error("Dữ liệu thực đơn không hợp lệ.");
  }
  state.categories = categories.filter((category) => category?.id != null);
  // Khách chỉ nên thấy món đang bán
  state.products = Array.isArray(allProducts) ? allProducts.filter((p) => p && p.status === "AVAILABLE") : [];
}

// ========================================
// NAVBAR: hiển thị theo trạng thái đăng nhập
// ========================================
function renderAuthArea() {
  const container = document.getElementById("authArea");
  if (isLoggedIn() && !isTokenExpired()) {
    const user = getCurrentUser();
    container.innerHTML = `
      <span class="home-auth-name" title="${escapeHtml(user.username)}">Chào, ${escapeHtml(user.username)}</span>
      <a href="/customer-orders" class="btn home-btn home-btn-primary">Đơn của tôi</a>
      <button class="btn home-btn home-btn-outline" id="logoutBtn">Đăng xuất</button>
    `;
    document.getElementById("logoutBtn").addEventListener("click", logout);
  } else {
    container.innerHTML = `
      <a href="/login" class="btn home-btn home-btn-outline">Đăng nhập</a>
      <a href="/register" class="btn home-btn home-btn-primary">Đăng ký</a>
    `;
  }
}

// ========================================
// TABS DANH MỤC + LƯỚI MÓN ĂN
// ========================================
function renderCategoryTabs() {
  const container = document.getElementById("categoryTabs");
  const tabs = [{ id: "ALL", name: "Tất cả món ăn" }, ...state.categories];

  container.innerHTML = tabs
    .map(
      (cat) => `
      <button type="button"
        class="category-tab ${state.selectedCategoryId === cat.id ? "category-tab--active" : ""}"
        aria-pressed="${state.selectedCategoryId === cat.id}"
        data-category-id="${escapeHtml(cat.id)}">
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
      container.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  });
}

function renderProductGrid() {
  const container = document.getElementById("productGrid");
  let filtered =
    state.selectedCategoryId === "ALL"
      ? state.products
      : state.products.filter((p) => p.category && String(p.category.id) === String(state.selectedCategoryId));
  if (state.searchTerm) {
    filtered = filtered.filter((p) => String(p.name || "").toLocaleLowerCase("vi").includes(state.searchTerm));
  }
  if (state.sortOrder === "price-asc") filtered = [...filtered].sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
  if (state.sortOrder === "price-desc") filtered = [...filtered].sort((a, b) => Number(b.price || 0) - Number(a.price || 0));

  if (filtered.length === 0) {
    const hasProducts = state.products.length > 0;
    container.innerHTML = `<p class="home-menu-state" role="status">${hasProducts ? "Không tìm thấy món phù hợp với lựa chọn của bạn." : "Hiện chưa có món ăn nào đang được phục vụ."}</p>`;
    return;
  }

  container.innerHTML = filtered
    .map((p) => {
      const inCart = state.cart.find((i) => i.productId === p.id);
      const initials = escapeHtml(p.name.trim().charAt(0).toLocaleUpperCase("vi-VN"));
      const image = typeof p.imageUrl === "string" && /^(https?:\/\/|\/)/i.test(p.imageUrl)
        ? `<img src="${escapeHtml(p.imageUrl)}" alt="" loading="lazy" decoding="async" class="menu-item-img" />`
        : "";
      return `
      <article class="menu-item-card">
        <div class="menu-item-media" aria-hidden="true">
          <div class="menu-item-img menu-item-img--placeholder">${initials}</div>
          ${image}
        </div>
        <div class="menu-item-body">
          ${p.category?.name ? `<span class="menu-item-category">${escapeHtml(p.category.name)}</span>` : ""}
          <h3 class="menu-item-name">${escapeHtml(p.name)}</h3>
          <span class="menu-item-price">${formatMoney(p.price)}</span>
          <button type="button" class="btn home-btn home-btn-outline add-to-cart-btn" data-product-id="${p.id}"
            aria-label="Thêm ${escapeHtml(p.name)} vào giỏ${inCart ? `, đã có ${inCart.quantity}` : ""}">
            ${inCart ? `Thêm vào giỏ (${inCart.quantity})` : "Thêm vào giỏ"}
          </button>
        </div>
      </article>`;
    })
    .join("");

  container.querySelectorAll("img.menu-item-img").forEach((img) => {
    img.addEventListener("error", () => { img.hidden = true; }, { once: true });
    if (img.complete && img.naturalWidth === 0) img.hidden = true;
  });

  container.querySelectorAll(".add-to-cart-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const productId = Number(btn.dataset.productId);
      const product = state.products.find((p) => p.id === productId);
      addToCart(product);
      const currentButton = container.querySelector(`.add-to-cart-btn[data-product-id="${productId}"]`);
      currentButton?.focus({ preventScroll: true });
    });
  });
}

async function renderMenu() {
  const grid = document.getElementById("productGrid");
  grid.setAttribute("aria-busy", "true");
  grid.innerHTML = '<p class="home-menu-state" role="status">Đang tải thực đơn…</p>';
  try {
    await loadMenu();
    renderCategoryTabs();
    renderProductGrid();
    if (reservationModal) {
      renderResCategoryFilter();
      renderResProducts();
    }
  } catch (err) {
    console.error("Không tải được thực đơn:", err);
    grid.innerHTML = `
      <div class="home-menu-state" role="alert">
        <p class="mb-0">Chưa tải được thực đơn. Vui lòng thử lại.</p>
        <button type="button" class="btn home-btn home-btn-outline">Tải lại thực đơn</button>
      </div>`;
    grid.querySelector("button").addEventListener("click", () => {
      document.getElementById("menuTitle").focus({ preventScroll: true });
      renderMenu();
    });
  } finally {
    grid.setAttribute("aria-busy", "false");
  }
}

// ========================================
// GIỎ HÀNG
// ========================================
function addToCart(product) {
  if (!product || product.id == null) return;
  const existing = state.cart.find((i) => i.productId === product.id);
  if (existing) {
    existing.quantity += 1;
  } else {
    state.cart.push({ productId: product.id, name: product.name, price: product.price, quantity: 1 });
  }
  saveCartToStorage();
  renderProductGrid();
  renderCartBadge();
  renderCartDrawer();
  document.getElementById("cartStatus").textContent =
    `Đã thêm ${product.name} vào giỏ. Số lượng: ${existing ? existing.quantity : 1}.`;
}

function changeQuantity(productId, delta) {
  const item = state.cart.find((i) => i.productId === productId);
  if (!item) return;
  item.quantity += delta;
  if (item.quantity <= 0) {
    state.cart = state.cart.filter((i) => i.productId !== productId);
  }
  saveCartToStorage();
  if (state.products.length > 0) renderProductGrid();
  renderCartBadge();
  renderCartDrawer();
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
    list.innerHTML = `<p class="home-drawer-empty">Giỏ hàng đang trống. Hãy chọn món từ thực đơn.</p>`;
  } else {
    list.innerHTML = state.cart
      .map(
        (item) => `
        <div class="cart-line">
          <span class="cart-line-name">${escapeHtml(item.name)}</span>
          <div class="cart-line-qty">
            <button type="button" class="qty-btn" data-action="dec" data-product-id="${item.productId}" aria-label="Giảm số lượng ${escapeHtml(item.name)}">−</button>
            <span aria-live="polite">${item.quantity}</span>
            <button type="button" class="qty-btn" data-action="inc" data-product-id="${item.productId}" aria-label="Tăng số lượng ${escapeHtml(item.name)}">+</button>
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
        const matchingButton = list.querySelector(`[data-product-id="${productId}"][data-action="${btn.dataset.action}"]`);
        const nextFocus = matchingButton || list.querySelector(".qty-btn") ||
          document.querySelector('#cartDrawer [data-bs-dismiss="offcanvas"]');
        nextFocus.focus({ preventScroll: true });
      });
    });
  }

  document.getElementById("cartDrawerSubtotal").textContent = formatMoney(cartSubtotal());
}

// ========================================
// ĐẶT HÀNG (POST /api/orders) - yêu cầu đăng nhập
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

  const customerName = document.getElementById("checkoutName").value.trim();
  const customerPhone = document.getElementById("checkoutPhone").value.trim();
  const deliveryAddress = document.getElementById("checkoutAddress").value.trim();
  const note = document.getElementById("checkoutNote").value.trim();

  if (!customerName || !customerPhone || !deliveryAddress) {
    alert("Vui lòng nhập đầy đủ Họ tên, Số điện thoại và Địa chỉ giao hàng.");
    return;
  }

  saveCustomerInfo({ customerName, customerPhone, deliveryAddress });

  const payload = {
    orderType: "DELIVERY",
    customerName,
    customerPhone,
    deliveryAddress,
    note,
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
    if (state.products.length > 0) renderProductGrid();
    renderCartBadge();
    renderCartDrawer();
    cartOffcanvas.hide();

    // Đơn hàng online CHỈ thanh toán qua VNPay - đơn đã tạo xong (trạng thái
    // PENDING), giờ lấy link VNPay và chuyển hẳn trình duyệt sang đó.
    await redirectToVNPay(body.id);
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Đặt hàng & Thanh toán VNPay";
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

/**
 * Đọc kết quả VNPay redirect về ("/?paymentStatus=success&orderId=5" - do
 * PaymentController.vnpayReturn() ở Backend sendRedirect tới), hiện thành 1
 * banner (thay vì alert()) kèm nút "Chat với nhà hàng" - đây là LỐI VÀO
 * CHÍNH để khách đặt online liên lạc real-time với ADMIN/STAFF và tài xế về
 * đúng đơn hàng đó (dùng chung phòng chat "/topic/order.{orderId}").
 */
function showVNPayResultIfAny() {
  const params = new URLSearchParams(window.location.search);
  const status = params.get("paymentStatus");
  const orderId = params.get("orderId");
  if (!status) return;

  const config = {
    success: { alertClass: "alert-success", text: `Thanh toán VNPay thành công cho đơn #${orderId}!` },
    failed: {
      alertClass: "alert-danger",
      text: `Thanh toán VNPay không thành công cho đơn #${orderId}. Đơn vẫn được giữ lại (chưa thanh toán).`,
    },
    error: { alertClass: "alert-warning", text: `Có lỗi khi xử lý kết quả thanh toán cho đơn #${orderId}.` },
  };
  const { alertClass, text } = config[status] || config.error;

  const banner = document.getElementById("paymentResultBanner");
  banner.innerHTML = `
    <div class="alert ${alertClass} d-flex justify-content-between align-items-center flex-wrap gap-2">
      <span>${escapeHtml(text)}</span>
      <a href="/chat?orderId=${encodeURIComponent(orderId ?? "")}" target="_blank" rel="noopener" class="btn home-btn home-btn-outline">
        Chat với nhà hàng
      </a>
    </div>
  `;

  // Xoá query string khỏi URL để refresh trang không hiện lại banner
  window.history.replaceState({}, "", window.location.pathname);
}

// ========================================
// ĐẶT BÀN ONLINE (RESERVATION)
// ========================================
const resCart = []; // { productId, name, price, quantity }
const resFilter = { categoryId: "ALL", keyword: "" };
let reservationModal = null;

function toDatetimeLocalValue(date) {
  const p = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}`;
}

// Tạo Modal khi cần (tránh lỗi "reading 'backdrop'" nếu trang chưa có #reservationModal)
 
function getReservationModal() {
    const el = document.getElementById("reservationModal");

    if (!el) {
        console.error("LỖI: Không tìm thấy #reservationModal trong index.html");
        alert("Không tìm thấy form đặt bàn. Vui lòng kiểm tra index.html");
        return null;
    }

    if (typeof bootstrap === "undefined" || !bootstrap.Modal) {
        console.error("LỖI: Bootstrap Modal chưa được tải");
        return null;
    }

    reservationModal = bootstrap.Modal.getOrCreateInstance(el);

    return reservationModal;
}


function initReservationModal() {
  const openBtn = document.getElementById("openReservationBtn");
  if (!document.getElementById("reservationModal") || !openBtn) {
    console.warn("index.html thiếu #reservationModal hoặc #openReservationBtn - bỏ qua chức năng đặt bàn.");
    return;
  }

  openBtn.addEventListener("click", openReservationModal);
  document.querySelectorAll("[data-reservation-link]").forEach((link) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      openReservationModal(event);
    });
  });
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
      const buttons = document.getElementById(id);
      const item = `[data-product-id="${btn.dataset.productId}"]`;
      const nextFocus = buttons.querySelector(`${item}[data-res-action="${btn.dataset.resAction}"]`) ||
        buttons.querySelector(item) || document.querySelector(`#resProductList ${item}`) ||
        document.getElementById("resProductSearch");
      nextFocus.focus({ preventScroll: true });
    });
  });
}

function openReservationModal(event) {
  // Bắt đăng nhập ngay từ lúc mở form để khách không điền xong mới bị đá đi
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

  // Điền sẵn tên/SĐT đã lưu từ lần đặt trước (dùng lại hàm có sẵn)
  const saved = loadSavedCustomerInfo();
  document.getElementById("resName").value = saved.customerName || "";
  document.getElementById("resPhone").value = saved.customerPhone || "";
  document.getElementById("resNote").value = "";
  document.getElementById("resProductSearch").value = "";

  const timeInput = document.getElementById("resTime");
  const now = new Date();
  timeInput.min = toDatetimeLocalValue(now);
  timeInput.value = "";

  renderResCategoryFilter();
  renderResProducts();
  renderResCart();
  const modal = getReservationModal();
  if (modal) {
    const trigger = event.currentTarget;
    document.getElementById("reservationModal").addEventListener("hidden.bs.modal", () => {
      trigger.focus({ preventScroll: true });
    }, { once: true });
    modal.show(trigger);
  }
}

function renderResCategoryFilter() {
  const select = document.getElementById("resCategoryFilter");
  select.innerHTML =
    `<option value="ALL">Tất cả danh mục</option>` +
    state.categories.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");
  select.value = resFilter.categoryId;
}

function renderResProducts() {
  const container = document.getElementById("resProductList");
  const products = state.products.filter((p) => {
    if (resFilter.categoryId !== "ALL" && !(p.category && p.category.id === resFilter.categoryId)) return false;
    if (resFilter.keyword && !p.name.toLowerCase().includes(resFilter.keyword)) return false;
    return true;
  });

  if (products.length === 0) {
    container.innerHTML = `<p class="home-help p-3 mb-0" role="status">Không có món phù hợp.</p>`;
    return;
  }

  container.innerHTML = products
    .map((p) => {
      const qty = resCart.find((i) => i.productId === p.id)?.quantity || 0;
      return `
      <div class="home-res-row">
        <div>
          <div class="home-res-row-name">${escapeHtml(p.name)}</div>
          <div class="home-res-row-price">${formatMoney(p.price)}</div>
        </div>
        <div class="home-res-qty">
          ${qty > 0 ? `
            <button type="button" class="qty-btn" data-res-action="dec" data-product-id="${p.id}" aria-label="Giảm số lượng ${escapeHtml(p.name)}">−</button>
            <span>${qty}</span>` : ""}
          <button type="button" class="qty-btn" data-res-action="inc" data-product-id="${p.id}" aria-label="Tăng số lượng ${escapeHtml(p.name)}">+</button>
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
    list.innerHTML = `<p class="home-help mb-0">Bạn có thể gọi món khi đến nhà hàng.</p>`;
    totalEl.textContent = formatMoney(0);
    return;
  }

  list.innerHTML = resCart
    .map(
      (item) => `
      <div class="home-res-row">
        <div>
          <div class="home-res-row-name">${escapeHtml(item.name)}</div>
          <div class="home-res-row-price">${formatMoney(item.price * item.quantity)}</div>
        </div>
        <div class="home-res-qty">
          <button type="button" class="qty-btn" data-res-action="dec" data-product-id="${item.productId}" aria-label="Giảm số lượng ${escapeHtml(item.name)}">−</button>
          <span>${item.quantity}</span>
          <button type="button" class="qty-btn" data-res-action="inc" data-product-id="${item.productId}" aria-label="Tăng số lượng ${escapeHtml(item.name)}">+</button>
        </div>
      </div>`
    )
    .join("");

  totalEl.textContent = formatMoney(resCart.reduce((s, i) => s + i.price * i.quantity, 0));
}

// ========================================
// GỬI ĐẶT BÀN (POST /api/orders, orderType = RESERVATION)
// ========================================
async function submitReservation() {
  if (!isLoggedIn() || isTokenExpired()) {
    sessionStorage.setItem("postLoginRedirect", "/");
    window.location.href = "/login";
    return;
  }

  const customerName = document.getElementById("resName").value.trim();
  const customerPhone = document.getElementById("resPhone").value.trim().replace(/[\s.-]/g, "");
  const reservationTime = document.getElementById("resTime").value; // "YYYY-MM-DDTHH:mm"
  const note = document.getElementById("resNote").value.trim();

  if (!customerName) return alert("Vui lòng nhập họ và tên.");
  if (!/^(0|\+84)\d{9}$/.test(customerPhone)) return alert("Số điện thoại không hợp lệ (VD: 0912345678).");
  if (!reservationTime) return alert("Vui lòng chọn giờ đến.");
  if (new Date(reservationTime) <= new Date()) return alert("Giờ đến phải ở trong tương lai.");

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

    // Nhớ tên/SĐT cho lần sau nhưng KHÔNG làm mất địa chỉ giao hàng đã lưu
    saveCustomerInfo({ ...loadSavedCustomerInfo(), customerName, customerPhone });

    getReservationModal()?.hide();
    resCart.length = 0;

    const when = new Date(reservationTime).toLocaleString("vi-VN", {
      day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
    });
    document.getElementById("paymentResultBanner").innerHTML = `
      <div class="alert alert-success d-flex justify-content-between align-items-center flex-wrap gap-2">
        <span>Đã gửi yêu cầu đặt bàn #${body.id} lúc ${when}. Nhà hàng sẽ liên hệ xác nhận qua số ${escapeHtml(customerPhone)}.</span>
        <a href="/customer-orders" class="btn home-btn home-btn-outline">Xem đơn của tôi</a>
      </div>`;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.querySelector(".home-content").scrollTo({ top: 0, behavior: reduceMotion ? "instant" : "smooth" });
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Gửi yêu cầu đặt bàn";
  }
}

// ========================================
// KHỞI ĐỘNG TRANG (không bắt buộc đăng nhập - khách xem menu tự do)
// ========================================
(function init() {
  loadCartFromStorage();
  renderAuthArea();
  showVNPayResultIfAny();

  cartOffcanvas = new bootstrap.Offcanvas(document.getElementById("cartDrawer"));

  // Điền sẵn thông tin giao hàng đã lưu từ lần đặt trước (nếu có)
  const savedInfo = loadSavedCustomerInfo();
  if (savedInfo.customerName) document.getElementById("checkoutName").value = savedInfo.customerName;
  if (savedInfo.customerPhone) document.getElementById("checkoutPhone").value = savedInfo.customerPhone;
  if (savedInfo.deliveryAddress) document.getElementById("checkoutAddress").value = savedInfo.deliveryAddress;

  document.getElementById("checkoutSubmitBtn").addEventListener("click", submitOrder);
  document.getElementById("productSearch").addEventListener("input", (event) => {
    state.searchTerm = event.target.value.trim().toLocaleLowerCase("vi");
    renderProductGrid();
  });
  document.getElementById("productSort").addEventListener("change", (event) => {
    state.sortOrder = event.target.value;
    renderProductGrid();
  });

  renderCartBadge();
  renderCartDrawer();
  // Giỏ hàng đã lưu vẫn dùng được khi thực đơn tải chậm hoặc gặp lỗi.
  renderMenu();
  try {
    initReservationModal();
  } catch (err) {
    console.error("Không khởi tạo được chức năng đặt bàn:", err);
  }
})();
