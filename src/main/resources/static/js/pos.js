/**
 * pos.js
 * Logic cho pos.html (Phase 2). Yêu cầu js/auth.js đã được load trước file này.
 */

// ========================================
// STATE
// ========================================
const state = {
  tables: [],
  categories: [],
  products: [],
  orders: [],
  selectedTableId: null,
  selectedCategoryId: "ALL",
  cart: [], // { productId, name, price, quantity }
};

// Các trạng thái đơn được coi là "còn hoạt động / chưa thanh toán"
// (phải khớp với activeStatuses trong OrderService.createOrder ở Backend)
const ACTIVE_ORDER_STATUSES = ["PENDING", "COOKING", "SERVED"];

// ========================================
// TIỆN ÍCH
// ========================================
function formatMoney(value) {
  return Number(value || 0).toLocaleString("vi-VN") + " đ";
}

function findActiveOrderForTable(tableId) {
  return state.orders.find(
    (o) =>
      o.diningTable &&
      o.diningTable.id === tableId &&
      ACTIVE_ORDER_STATUSES.includes(o.status)
  );
}

// ========================================
// TẢI DỮ LIỆU
// ========================================
async function loadAllData() {
  const [tablesRes, categoriesRes, productsRes, ordersRes] = await Promise.all([
    apiFetch("/tables"),
    apiFetch("/categories"),
    apiFetch("/products"),
    apiFetch("/orders"),
  ]);

  state.tables = await readBody(tablesRes);
  state.categories = await readBody(categoriesRes);
  state.products = await readBody(productsRes);
  state.orders = await readBody(ordersRes);
}

async function refreshOrdersAndTables() {
  const [tablesRes, ordersRes] = await Promise.all([apiFetch("/tables"), apiFetch("/orders")]);
  state.tables = await readBody(tablesRes);
  state.orders = await readBody(ordersRes);
}

// ========================================
// RENDER: LƯỚI SƠ ĐỒ BÀN
// ========================================
function renderTables() {
  renderDeliveryOrders(); // độc lập với sơ đồ bàn - luôn cập nhật cùng lúc cho gọn

  const grid = document.getElementById("tableGrid");
  grid.innerHTML = "";

  if (state.tables.length === 0) {
    grid.innerHTML = `<p class="text-muted">Chưa có bàn nào. Vào phần quản trị để tạo bàn.</p>`;
    return;
  }

  state.tables.forEach((table) => {
    const activeOrder = findActiveOrderForTable(table.id);
    const isSelected = state.selectedTableId === table.id;

    const card = document.createElement("button");
    card.type = "button";
    card.className =
      "table-card" +
      (activeOrder ? " table-card--busy" : " table-card--free") +
      (isSelected ? " table-card--selected" : "");
    card.innerHTML = `
      <span class="table-card-name">${escapeHtml(table.name)}</span>
      <span class="table-card-capacity">${table.capacity ?? "-"} chỗ</span>
      ${
        activeOrder
          ? `<span class="table-card-total">${formatMoney(activeOrder.totalPrice)}</span>`
          : `<span class="table-card-status">Trống</span>`
      }
    `;
    card.addEventListener("click", () => selectTable(table.id));
    grid.appendChild(card);
  });
}

// Các trạng thái Delivery còn "đang xử lý" (chưa xong việc, còn cần liên lạc)
const ACTIVE_DELIVERY_STATUSES = ["PENDING", "COOKING", "SERVED", "PAID", "DELIVERING"];

/**
 * Liệt kê đơn DELIVERY đang xử lý cho ADMIN/STAFF - đơn Delivery không gắn
 * với bàn nào nên không thể hiện trong lưới bàn, cần khu vực riêng. Mỗi đơn
 * có nút "Chat" mở phòng chat của đúng đơn đó (/chat?orderId=X) để liên lạc
 * với khách và/hoặc tài xế đang giao đơn này.
 */
function renderDeliveryOrders() {
  const container = document.getElementById("deliveryOrderList");
  if (!container) return; // phòng khi pos.html chưa có khu vực này

  const deliveryOrders = state.orders
    .filter((o) => o.orderType === "DELIVERY" && ACTIVE_DELIVERY_STATUSES.includes(o.status))
    .sort((a, b) => new Date(b.orderTime) - new Date(a.orderTime));

  if (deliveryOrders.length === 0) {
    container.innerHTML = `<p class="text-muted small">Không có đơn Delivery nào đang xử lý.</p>`;
    return;
  }

  container.innerHTML = deliveryOrders
    .map(
      (o) => `
      <div class="delivery-order-card">
        <div class="d-flex justify-content-between align-items-start">
          <span class="fw-semibold small">#${o.id} - ${escapeHtml(o.customerName || "Khách")}</span>
          <span class="badge text-bg-secondary">${o.status}</span>
        </div>
        <div class="text-muted small">${escapeHtml(o.deliveryAddress || "")}</div>
        <div class="d-flex justify-content-between align-items-center mt-2">
          <span class="small fw-semibold">${formatMoney(o.totalPrice)}</span>
          <a href="/chat?orderId=${o.id}" target="_blank" class="btn btn-outline-secondary btn-sm">Chat</a>
        </div>
      </div>`
    )
    .join("");
}

// ========================================
// CHỌN BÀN
// ========================================
function selectTable(tableId) {
  state.selectedTableId = tableId;
  state.cart = [];
  state.selectedCategoryId = "ALL";
  renderTables();
  renderOrderPanel();
}

// ========================================
// RENDER: PANEL ĐẶT MÓN CHO BÀN ĐANG CHỌN
// ========================================
function renderOrderPanel() {
  const panel = document.getElementById("orderPanel");
  const table = state.tables.find((t) => t.id === state.selectedTableId);

  if (!table) {
    panel.innerHTML = `<p class="text-muted">Chọn một bàn ở bên trái để bắt đầu lên đơn.</p>`;
    return;
  }

  const activeOrder = findActiveOrderForTable(table.id);

  panel.innerHTML = `
    <div class="d-flex justify-content-between align-items-start mb-3">
      <div>
        <h2 class="h5 mb-0">${escapeHtml(table.name)}</h2>
        <span class="text-muted small">${table.capacity ?? "-"} chỗ ngồi</span>
      </div>
      ${
        activeOrder
          ? `<span class="badge text-bg-warning">Đang có đơn #${activeOrder.id}</span>`
          : `<span class="badge text-bg-success">Bàn trống</span>`
      }
    </div>

    ${activeOrder ? renderExistingOrderBlock(activeOrder) : ""}
    ${activeOrder ? renderPaymentSection(activeOrder) : ""}

    <div class="mb-3">
      <h3 class="h6 mb-2">Thêm món</h3>
      <div id="categoryTabs" class="category-tabs mb-2"></div>
      <div id="productGrid" class="product-grid"></div>
    </div>

    <div class="cart-box">
      <h3 class="h6 mb-2">Giỏ hàng tạm (chưa gửi)</h3>
      <div id="cartList"></div>
      <div class="d-flex justify-content-between align-items-center mt-2 pt-2 cart-total-row">
        <span class="fw-semibold">Tạm tính</span>
        <span class="fw-bold" id="cartSubtotal">0 đ</span>
      </div>
      <button type="button" class="btn btn-primary w-100 mt-3" id="submitOrderBtn">
        Gửi bếp${activeOrder ? " (gộp vào đơn hiện tại)" : ""}
      </button>
    </div>
  `;

  renderCategoryTabs();
  renderProductGrid();
  renderCart();
  if (activeOrder) bindPaymentButtons(activeOrder);

  document.getElementById("submitOrderBtn").addEventListener("click", submitOrder);
}

function renderExistingOrderBlock(order) {
  const rows = (order.orderDetails || [])
    .map(
      (d) => `
      <div class="d-flex justify-content-between small py-1">
        <span>${escapeHtml(d.product?.name ?? "Món đã xoá")} × ${d.quantity}</span>
        <span>${formatMoney(d.price * d.quantity)}</span>
      </div>`
    )
    .join("");

  return `
    <div class="existing-order-box mb-3">
      <div class="small text-muted mb-1">Món đã gửi bếp trước đó</div>
      ${rows || '<div class="small text-muted">Chưa có món nào</div>'}
      <div class="d-flex justify-content-between fw-semibold small pt-2 mt-1 existing-order-total">
        <span>Tổng hiện tại</span>
        <span>${formatMoney(order.totalPrice)}</span>
      </div>
    </div>
  `;
}

// ========================================
// THANH TOÁN cho đơn đang active của bàn - 2 lựa chọn: VNPay hoặc Tiền mặt.
// Chỉ ADMIN/STAFF (2 role duy nhất được vào trang này - xem requireAuth ở init())
// mới bấm được nút này, vì họ là người thực sự đứng thu tiền tại quầy/bàn.
// ========================================
function renderPaymentSection(order) {
  return `
    <div class="payment-section mb-3">
      <h3 class="h6 mb-2">Thanh toán</h3>
      <div class="d-flex gap-2">
        <button type="button" class="btn btn-outline-primary btn-sm flex-fill" id="payVnpayBtn">
          VNPay
        </button>
        <button type="button" class="btn btn-outline-success btn-sm flex-fill" id="payCashBtn">
          Tiền mặt
        </button>
      </div>
    </div>
  `;
}

function bindPaymentButtons(order) {
  const vnpayBtn = document.getElementById("payVnpayBtn");
  const cashBtn = document.getElementById("payCashBtn");
  if (vnpayBtn) vnpayBtn.addEventListener("click", () => payWithVNPay(order.id));
  if (cashBtn) cashBtn.addEventListener("click", () => markPaidCash(order.id, order.totalPrice));
}

/**
 * Đánh dấu đã thanh toán TIỀN MẶT - gọi lại API PUT /api/orders/{id}/status?status=PAID
 * đã có sẵn trong OrderController (không cần API riêng cho tiền mặt).
 *
 * QUAN TRỌNG: API này BẮT BUỘC phải khoá quyền ADMIN/STAFF trong SecurityConfig
 * (xem ghi chú cuối cuộc trò chuyện) - nếu không, bất kỳ ai đăng nhập (kể cả
 * CUSTOMER) cũng gọi được API này để tự đánh dấu đơn của mình "đã thanh toán"
 * mà không thực sự trả tiền. Nút này hiện chỉ xuất hiện trên pos.html (đã
 * requireAuth ADMIN/STAFF), nhưng đó chỉ là chặn ở giao diện - chặn thật sự
 * phải nằm ở Backend.
 */
async function markPaidCash(orderId, totalPrice) {
  if (!confirm(`Xác nhận đã nhận đủ ${formatMoney(totalPrice)} tiền mặt cho đơn #${orderId}?`)) {
    return;
  }

  try {
    const response = await apiFetch(`/orders/${orderId}/status?status=PAID`, { method: "PUT" });
    const body = await readBody(response);

    if (!response.ok) {
      alert(typeof body === "string" ? body : "Cập nhật trạng thái thất bại.");
      return;
    }

    await refreshOrdersAndTables();
    renderTables();
    renderOrderPanel();
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  }
}

/**
 * Thanh toán VNPay cho đơn hàng tại bàn - dùng lại đúng API create_url đã có.
 */
async function payWithVNPay(orderId) {
  try {
    const response = await apiFetch(`/payment/create_url?orderId=${orderId}`);
    const paymentUrl = await readBody(response);

    if (!response.ok) {
      alert(typeof paymentUrl === "string" ? paymentUrl : "Không tạo được link thanh toán.");
      return;
    }

    window.location.href = paymentUrl;
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  }
}

// ========================================
// TABS DANH MỤC (dùng field product.category do Backend đã sửa - Điểm 4)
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

// ========================================
// LƯỚI MÓN ĂN
// ========================================
function renderProductGrid() {
  const container = document.getElementById("productGrid");
  const filtered =
    state.selectedCategoryId === "ALL"
      ? state.products
      : state.products.filter((p) => p.category && p.category.id === state.selectedCategoryId);

  if (filtered.length === 0) {
    container.innerHTML = `<p class="text-muted small">Không có món nào trong danh mục này.</p>`;
    return;
  }

  container.innerHTML = filtered
    .map((p) => {
      const outOfStock = p.status === "OUT_OF_STOCK";
      return `
      <button type="button"
        class="product-tile ${outOfStock ? "product-tile--disabled" : ""}"
        data-product-id="${p.id}"
        ${outOfStock ? "disabled" : ""}>
        <span class="product-tile-name">${escapeHtml(p.name)}</span>
        <span class="product-tile-price">${formatMoney(p.price)}</span>
        ${outOfStock ? '<span class="product-tile-badge">Hết hàng</span>' : ""}
      </button>`;
    })
    .join("");

  container.querySelectorAll(".product-tile:not(.product-tile--disabled)").forEach((btn) => {
    btn.addEventListener("click", () => {
      const productId = Number(btn.dataset.productId);
      const product = state.products.find((p) => p.id === productId);
      addToCart(product);
    });
  });
}

// ========================================
// GIỎ HÀNG TẠM (chỉ tồn tại trên trình duyệt, chưa gửi API)
// ========================================
function addToCart(product) {
  const existing = state.cart.find((item) => item.productId === product.id);
  if (existing) {
    existing.quantity += 1;
  } else {
    state.cart.push({
      productId: product.id,
      name: product.name,
      price: product.price,
      quantity: 1,
    });
  }
  renderCart();
}

function changeQuantity(productId, delta) {
  const item = state.cart.find((i) => i.productId === productId);
  if (!item) return;
  item.quantity += delta;
  if (item.quantity <= 0) {
    state.cart = state.cart.filter((i) => i.productId !== productId);
  }
  renderCart();
}

function renderCart() {
  const list = document.getElementById("cartList");
  const subtotalEl = document.getElementById("cartSubtotal");

  if (state.cart.length === 0) {
    list.innerHTML = `<p class="text-muted small mb-0">Chưa chọn món nào.</p>`;
    subtotalEl.textContent = formatMoney(0);
    return;
  }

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

  const subtotal = state.cart.reduce((sum, i) => sum + i.price * i.quantity, 0);
  subtotalEl.textContent = formatMoney(subtotal);
}

// ========================================
// GỬI ĐƠN (POST /api/orders) - Backend tự gộp vào đơn PENDING/COOKING/SERVED
// của bàn nếu đã có, hoặc tạo đơn mới nếu bàn trống.
// ========================================
async function submitOrder() {
  if (state.cart.length === 0) {
    alert("Chưa chọn món nào để gửi.");
    return;
  }

  const submitBtn = document.getElementById("submitOrderBtn");
  submitBtn.disabled = true;
  submitBtn.textContent = "Đang gửi...";

  const payload = {
    orderType: "DINE_IN",
    tableId: state.selectedTableId,
    items: state.cart.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
    })),
  };

  try {
    const response = await apiFetch("/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    const body = await readBody(response);

    if (!response.ok) {
      alert(typeof body === "string" ? body : "Gửi đơn thất bại.");
      return;
    }

    state.cart = [];
    await refreshOrdersAndTables();
    renderTables();
    renderOrderPanel();
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Gửi bếp";
  }
}

// ========================================
// TIỆN ÍCH CHỐNG XSS KHI CHÈN TEXT VÀO innerHTML
// ========================================
function escapeHtml(str) {
  if (str == null) return "";
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// ========================================
// KHỞI ĐỘNG TRANG
// ========================================
(async function init() {
  const currentUser = requireAuth(["ADMIN", "STAFF"]);
  if (!currentUser) return;

  try {
    document.getElementById("currentUserLabel").textContent =
      `${currentUser.username} (${currentUser.role})`;
    document.getElementById("logoutBtn").addEventListener("click", logout);

    // Dùng ?. để trang vẫn chạy bình thường dù pos.html chưa có các thẻ link này
    // (ví dụ đang dùng bản pos.html cũ) - trước đây thiếu thẻ là cả trang chết im lặng.
    if (currentUser.role === "ADMIN") {
      document.getElementById("menuLink")?.classList.remove("d-none");
      document.getElementById("employeesLink")?.classList.remove("d-none");
    }

    await loadAllData();
    renderTables();
    renderOrderPanel();
  } catch (err) {
    console.error("Lỗi khởi động POS:", err);
    document.getElementById("tableGrid").innerHTML =
      `<div class="alert alert-danger">Không tải được dữ liệu: ${err.message}</div>`;
  }
})();
