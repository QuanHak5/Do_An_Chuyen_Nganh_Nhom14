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
const DEFAULT_PRODUCT_IMAGE = "data:image/svg+xml," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400"><rect width="640" height="400" fill="#faf6f0"/><circle cx="320" cy="200" r="126" fill="#fff" stroke="#e4dccd" stroke-width="12"/><circle cx="320" cy="200" r="92" fill="#f3e8d7"/><path d="M257 216c34-66 85-72 126-29-39 68-88 75-126 29Z" fill="#8d9d65"/><path d="M280 228c33-18 62-34 94-62" fill="none" stroke="#faf6f0" stroke-width="8" stroke-linecap="round"/><circle cx="360" cy="175" r="12" fill="#b3541e"/><circle cx="291" cy="188" r="9" fill="#d8a75d"/></svg>'
);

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
  const categories = await readBody(categoriesRes);
  const allProducts = await readBody(productsRes);
  if (!categoriesRes.ok || !productsRes.ok) throw new Error("Máy chủ chưa thể tải thực đơn.");
  state.categories = Array.isArray(categories) ? categories.filter((c) => c && c.id != null) : [];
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
      <span class="text-light small me-2">Xin chào, ${escapeHtml(user.username)}</span>
      <a href="/customer-orders" class="btn btn-warning btn-sm me-2 fw-bold">Đơn của tôi</a>
      <button class="btn btn-outline-light btn-sm" id="logoutBtn">Đăng xuất</button>
    `;
    document.getElementById("logoutBtn").addEventListener("click", logout);
  } else {
    container.innerHTML = `
      <a href="/login" class="btn btn-outline-light btn-sm me-2">Đăng nhập</a>
      <a href="/register" class="btn btn-light btn-sm">Đăng ký</a>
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
    container.innerHTML = `<p class="text-muted">${hasProducts ? "Không tìm thấy món phù hợp với lựa chọn của bạn." : "Hiện chưa có món ăn nào đang được phục vụ."}</p>`;
    return;
  }

  container.innerHTML = filtered
    .map((p) => {
      const inCart = state.cart.find((i) => i.productId === p.id);
      const safeImageUrl = typeof p.imageUrl === "string" && /^(https?:\/\/|\/)/i.test(p.imageUrl)
        ? p.imageUrl
        : DEFAULT_PRODUCT_IMAGE;
      const imageBlock = `<img src="${escapeHtml(safeImageUrl)}" alt="${escapeHtml(p.name)}" class="menu-item-img" data-product-image-url="${escapeHtml(safeImageUrl)}" />`;
      return `
      <div class="menu-item-card">
        ${imageBlock}
        <div class="menu-item-body">
          <span class="menu-item-name">${escapeHtml(p.name)}</span>
          <span class="menu-item-category">${escapeHtml(p.category?.name ?? "")}</span>
          <div class="d-flex justify-content-between align-items-center mt-2">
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
    });
  });
  container.querySelectorAll("img[data-product-image-url]").forEach((img) => {
    img.addEventListener("error", () => {
      if (img.dataset.fallbackApplied) return;
      console.warn("Không tải được ảnh sản phẩm:", img.dataset.productImageUrl);
      img.dataset.fallbackApplied = "true";
      img.src = DEFAULT_PRODUCT_IMAGE;
    }, { once: true });
  });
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
    list.innerHTML = `<p class="text-muted">Giỏ hàng trống. Hãy chọn vài món ngon nhé!</p>`;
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
      <a href="/chat?orderId=${encodeURIComponent(orderId || "")}" target="_blank" rel="noopener" class="btn btn-sm btn-outline-dark">
        Chat với nhà hàng
      </a>
    </div>
  `;

  // Xoá query string khỏi URL để refresh trang không hiện lại banner
  window.history.replaceState({}, "", window.location.pathname);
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
  document.getElementById("productSearch").addEventListener("input", (event) => {
    state.searchTerm = event.target.value.trim().toLocaleLowerCase("vi");
    renderProductGrid();
  });
  document.getElementById("productSort").addEventListener("change", (event) => {
    state.sortOrder = event.target.value;
    renderProductGrid();
  });

  try {
    await loadMenu();
    renderCategoryTabs();
    renderProductGrid();
    renderCartBadge();
    renderCartDrawer();
  } catch (err) {
    document.getElementById("productGrid").innerHTML =
      `<div class="alert alert-danger">${escapeHtml(`Không tải được thực đơn: ${err.message || "Vui lòng thử lại sau."}`)}</div>`;
  }
})();
