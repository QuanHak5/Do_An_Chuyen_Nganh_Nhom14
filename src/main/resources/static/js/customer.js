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
// TẢI DỮ LIỆU MENU (PUBLIC - không cần token)
// ========================================
async function loadMenu() {
  const [categoriesRes, productsRes] = await Promise.all([
    fetch(`${CONFIG.API_BASE_URL}/categories`),
    fetch(`${CONFIG.API_BASE_URL}/products`),
  ]);
  const [categories, allProducts] = await Promise.all([readList(categoriesRes), readList(productsRes)]);
  state.categories = categories;
  // Khách chỉ nên thấy món đang bán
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
      <span class="bb-user-label">${escapeHtml(user.username)}</span>
      <a href="/customer-orders" class="btn btn-outline-primary btn-sm">Đơn của tôi</a>
      <button type="button" class="btn btn-outline-secondary btn-sm" id="logoutBtn">Đăng xuất</button>
    `;
    document.getElementById("logoutBtn").addEventListener("click", logout);
  } else {
    container.innerHTML = `
      <a href="/login" class="btn btn-outline-primary btn-sm">Đăng nhập</a>
      <a href="/register" class="btn btn-primary btn-sm">Đăng ký</a>
    `;
  }
}

// ========================================
// TABS DANH MỤC + LƯỚI MÓN ĂN
// ========================================
function renderCategoryTabs() {
  const container = document.getElementById("categoryTabs");
  const tabs = [{ id: "ALL", name: "Tất cả" }, ...state.categories];

  container.innerHTML = tabs
    .map(
      (cat) => `
      <button type="button"
        class="category-tab ${state.selectedCategoryId === cat.id ? "category-tab--active" : ""}"
        data-category-id="${cat.id}" aria-pressed="${state.selectedCategoryId === cat.id}">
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

function renderProductGrid() {
  const container = document.getElementById("productGrid");
  const filtered =
    state.selectedCategoryId === "ALL"
      ? state.products
      : state.products.filter((p) => p.category && p.category.id === state.selectedCategoryId);

  if (filtered.length === 0) {
    container.innerHTML = `<p class="bb-empty">Chưa có món nào trong danh mục này.</p>`;
    return;
  }

  container.innerHTML = filtered
    .map((p) => {
      const inCart = state.cart.find((i) => i.productId === p.id);
      const image = p.imageUrl
        ? `<img src="${escapeHtml(p.imageUrl)}" alt="" class="menu-item-img" loading="lazy" onerror="this.hidden=true" />`
        : "";
      return `
      <div class="menu-item-card">
        <div class="bb-menu-image">
          <span class="menu-item-img menu-item-img--placeholder" aria-hidden="true">${escapeHtml(p.name.charAt(0))}</span>
          ${image}
        </div>
        <div class="menu-item-body">
          <span class="menu-item-name">${escapeHtml(p.name)}</span>
          <span class="menu-item-category">${escapeHtml(p.category?.name ?? "")}</span>
          <div class="bb-menu-item-footer">
            <span class="menu-item-price">${formatMoney(p.price)}</span>
            <button type="button" class="btn btn-sm add-to-cart-btn" data-product-id="${p.id}">
              ${inCart ? `Đã thêm (${inCart.quantity})` : "Thêm vào giỏ"}
            </button>
          </div>
        </div>
      </div>`;
    })
    .join("");

  container.querySelectorAll(".add-to-cart-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const productId = Number(btn.dataset.productId);
      const product = state.products.find((p) => p.id === productId);
      addToCart(product);
      if (product && typeof showBbNotice === "function") {
        showBbNotice(`Đã thêm ${product.name} vào giỏ hàng.`);
      }
    });
  });
}

// ========================================
// GIỎ HÀNG
// ========================================
function addToCart(product) {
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
    list.innerHTML = `<p class="bb-empty">Giỏ hàng đang trống.</p>`;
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
    renderProductGrid();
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
const resCart = []; // { productId, name, price, quantity }
const resFilter = { categoryId: "ALL", keyword: "" };
let reservationModal = null;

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

    // Nhớ tên/SĐT cho lần sau nhưng KHÔNG làm mất địa chỉ giao hàng đã lưu
    saveCustomerInfo({ ...loadSavedCustomerInfo(), customerName, customerPhone });

    getReservationModal()?.hide();
    resCart.length = 0;

    const when = parseRestaurantTime(reservationTime).toLocaleString("vi-VN", {
      timeZone: RESTAURANT_TIME_ZONE,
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
// KHỞI ĐỘNG TRANG (không bắt buộc đăng nhập - khách xem menu tự do)
// ========================================
(async function init() {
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

  // Đặt bàn khởi tạo SAU khi tải menu và được bọc try/catch:
  // dù lỗi gì ở phần đặt bàn cũng không được làm hỏng danh sách món ăn.
  try {
    initReservationModal();
  } catch (err) {
    console.error("Không khởi tạo được chức năng đặt bàn:", err);
  }
})();
