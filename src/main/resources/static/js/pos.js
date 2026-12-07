/**
 * pos.js
 * Logic cho pos.html. 
 * Đã tách luồng và tích hợp hiển thị trạng thái Đặt bàn trước (RESERVATION).
 */

const state = {
  tables: [],
  categories: [],
  products: [],
  orders: [],
  drivers: [],
  selectedTableId: null,
  selectedCategoryId: "ALL",
  cart: [],
  panelMode: "DEFAULT" // "DEFAULT" (Menu chọn), "ADD_ITEM" (Thêm món), "PAYMENT" (Thanh toán)
};

const ACTIVE_ORDER_STATUSES = ["PENDING", "COOKING", "SERVED"];
const ACTIVE_DELIVERY_STATUSES = ["PENDING", "COOKING", "SERVED", "PAID", "DELIVERING"];
const DEFAULT_PRODUCT_IMAGE = "/images/products/product-placeholder.svg";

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

function apiErrorMessage(response, body, label) {
  if (response.status === 401 || response.status === 403) return `${label}: phiên đăng nhập đã hết hạn hoặc tài khoản không có quyền truy cập.`;
  if (response.status >= 500) return `${label}: máy chủ gặp lỗi (HTTP ${response.status}).`;
  if (typeof body === "string" && body.trim() && !/<[a-z][\s\S]*>/i.test(body) && !/exception|stack trace/i.test(body)) return body.trim().slice(0, 180);
  return `${label}: yêu cầu thất bại (HTTP ${response.status}).`;
}

function requireApiList(response, body, label) {
  if (!response.ok) throw new Error(apiErrorMessage(response, body, label));
  if (!Array.isArray(body)) throw new Error(`${label}: API trả dữ liệu sai định dạng, cần danh sách.`);
  return body;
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
// HẰNG SỐ & STATE RIÊNG CỦA ĐẶT BÀN
// ========================================
const ORDER_TYPE_LABELS = {
  DINE_IN: "Tại bàn",
  DELIVERY: "Giao hàng",
  RESERVATION: "Đặt bàn trước",
};

const resState = {
  tableId: null,
  cart: [], // { productId, name, price, quantity }
  categoryId: "ALL",
  keyword: "",
};

let reservationModal = null;

function toDatetimeLocalValue(date) {
  const p = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}`;
}

function formatDateTime(value) {
  if (!value) return "Chưa rõ";
  return new Date(value).toLocaleString("vi-VN", {
    day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  });
}

function isTableFree(table) {
  return !findActiveOrderForTable(table.id) && table.status !== "RESERVED";
}

async function loadAllData() {
  const [tablesRes, categoriesRes, productsRes, ordersRes, driversRes] = await Promise.all([
    apiFetch("/tables"),
    apiFetch("/categories"),
    apiFetch("/products"),
    apiFetch("/orders"),
    apiFetch("/accounts/drivers")
  ]);

  const [tablesBody, categoriesBody, productsBody, ordersBody, driversBody] = await Promise.all([
    readBody(tablesRes), readBody(categoriesRes), readBody(productsRes), readBody(ordersRes), readBody(driversRes)
  ]);
  const tables = requireApiList(tablesRes, tablesBody, "Danh sách bàn");
  const categories = requireApiList(categoriesRes, categoriesBody, "Danh sách danh mục");
  const products = requireApiList(productsRes, productsBody, "Danh sách món ăn");
  const orders = requireApiList(ordersRes, ordersBody, "Danh sách đơn hàng");
  const drivers = requireApiList(driversRes, driversBody, "Danh sách tài xế");

  state.tables = tables;
  state.categories = categories;
  state.products = products;
  state.orders = orders;
  state.drivers = drivers.filter((account) => account && account.role === "DRIVER");
}

async function refreshOrdersAndTables() {
  const [tablesRes, ordersRes] = await Promise.all([apiFetch("/tables"), apiFetch("/orders")]);
  const [tablesBody, ordersBody] = await Promise.all([readBody(tablesRes), readBody(ordersRes)]);
  const tables = requireApiList(tablesRes, tablesBody, "Danh sách bàn");
  const orders = requireApiList(ordersRes, ordersBody, "Danh sách đơn hàng");
  state.tables = tables;
  state.orders = orders;
}

// ========================================
// RENDER SƠ ĐỒ BÀN & ĐƠN DELIVERY
// ========================================
function renderTables() {
  renderDeliveryOrders();
  renderOnlineReservations();

  const grid = document.getElementById("tableGrid");
  if (!grid) return;
  grid.innerHTML = "";

  if (!state.tables || state.tables.length === 0) {
    grid.innerHTML = `<p class="text-muted">Chưa có bàn nào. Vào phần quản trị để tạo bàn.</p>`;
    return;
  }

  state.tables.forEach((table) => {
    const activeOrder = findActiveOrderForTable(table.id);
    const isSelected = state.selectedTableId === table.id;
    const capacity = (table.capacity !== null && table.capacity !== undefined) ? table.capacity : "-";

    // XỬ LÝ TRẠNG THÁI MÀU SẮC CHO BÀN (Trống / Có đơn / Đã đặt trước)
    let cardClass = " table-card--free";
    let statusHtml = `<span class="table-card-status">Trống</span>`;

    if (activeOrder && activeOrder.orderType === 'RESERVATION') {
        cardClass = " table-card--reserved";
        const resTime = activeOrder.reservationTime ? new Date(activeOrder.reservationTime).toLocaleTimeString("vi-VN", {hour: '2-digit', minute: '2-digit'}) : "Chưa rõ";
        statusHtml = `<span class="table-card-status">Khách đến: ${resTime}</span>`;
    } else if (activeOrder) {
        cardClass = " table-card--busy";
        statusHtml = `<span class="table-card-total">${formatMoney(activeOrder.totalPrice)}</span>`;
    } else if (table.status === 'RESERVED') {
        cardClass = " table-card--reserved";
        statusHtml = `<span class="table-card-status">Đã đặt trước</span>`;
    }

    const card = document.createElement("button");
    card.type = "button";
    card.className = "table-card" + cardClass + (isSelected ? " table-card--selected" : "");
    card.innerHTML = `
      <span class="table-card-name">${escapeHtml(table.name)}</span>
      <span class="table-card-capacity">${capacity} chỗ</span>
      ${statusHtml}
    `;
    card.addEventListener("click", () => selectTable(table.id));
    grid.appendChild(card);
  });
}

function renderDeliveryOrders() {
  const container = document.getElementById("deliveryOrderList");
  if (!container) return;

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
      <div class="delivery-order-card mb-2 p-2 border rounded bg-white">
        <div class="d-flex justify-content-between align-items-start">
          <span class="fw-semibold small">#${o.id} - ${escapeHtml(o.customerName || "Khách")}</span>
          <span class="badge text-bg-secondary">${o.status}</span>
        </div>
        <div class="text-muted small">${escapeHtml(o.deliveryAddress || "")}</div>

        ${renderDriverAssignBlock(o)}

        <div class="d-flex justify-content-between align-items-center mt-2 border-top pt-2">
          <span class="small fw-semibold text-danger">${formatMoney(o.totalPrice)}</span>
          <div class="d-flex gap-2">
             <button class="btn btn-outline-info btn-sm py-0" onclick="showOrderDetail(${o.id})">Chi tiết</button>
             <a href="/chat?orderId=${o.id}&status=${o.status}" target="_blank" class="btn btn-outline-secondary btn-sm py-0">Chat</a>
          </div>
        </div>
      </div>`
    )
    .join("");

  container.querySelectorAll("[data-assign-order]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const orderId = Number(btn.dataset.assignOrder);
      const select = container.querySelector(`select[data-driver-select="${orderId}"]`);
      const driverId = Number(select.value);
      if (!driverId) {
        alert("Vui lòng chọn tài xế.");
        return;
      }
      assignDriverToSelectedOrder(orderId, driverId);
    });
  });
}

function renderDriverAssignBlock(order) {
  if (order.driver) {
    return `<div class="mt-2 small text-success fw-bold">
              Tài xế: ${escapeHtml(order.driver.fullName || order.driver.username)}
            </div>`;
  }
  
  const driverOptions = state.drivers
    .map(d => `<option value="${d.id}">${escapeHtml(d.fullName || d.username)}</option>`)
    .join("");

  return `
    <div class="mt-2 d-flex gap-2">
      <select class="form-select form-select-sm" data-driver-select="${order.id}">
        <option value="">-- Chọn tài xế --</option>
        ${driverOptions}
      </select>
      <button class="btn btn-sm btn-primary text-nowrap py-0" data-assign-order="${order.id}">
        Giao việc
      </button>
    </div>
  `;
}

async function assignDriverToSelectedOrder(orderId, driverId) {
  try {
    const response = await apiFetch(`/orders/${orderId}/assign-driver?driverId=${driverId}`, {
      method: "PUT",
    });
    const body = await readBody(response);

    if (!response.ok) {
      alert(typeof body === "string" ? body : "Gán tài xế thất bại.");
      return;
    }

    await refreshOrdersAndTables();
    renderTables();
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  }
}

// ========================================
// ĐIỀU HƯỚNG BẢNG ĐIỀU KHIỂN (PANEL)
// ========================================
function selectTable(tableId) {
  state.selectedTableId = tableId;
  state.cart = [];
  state.selectedCategoryId = "ALL";
  state.panelMode = "DEFAULT"; // Khôi phục về màn hình chọn chức năng
  renderTables();
  renderOrderPanel();
}

function switchPanelMode(mode) {
  state.panelMode = mode;
  renderOrderPanel();
}

function renderOrderPanel() {
  const panel = document.getElementById("orderPanel");
  const table = state.tables.find((t) => t.id === state.selectedTableId);

  if (!table) {
    panel.innerHTML = `<p class="text-muted">Chọn một bàn ở bên trái để bắt đầu.</p>`;
    return;
  }

  // Điều hướng dựa vào trạng thái PanelMode
  if (state.panelMode === "ADD_ITEM") {
    renderAddItemView(panel, table);
  } else if (state.panelMode === "PAYMENT") {
    renderPaymentView(panel, table);
  } else {
    renderTableOverview(panel, table);
  }
}

function renderTableOverview(panel, table) {
  const activeOrder = findActiveOrderForTable(table.id);
  const isReservation = !!activeOrder && activeOrder.orderType === "RESERVATION";
  const canReserve = !activeOrder && table.status !== "RESERVED";
  const staleReserved = !activeOrder && table.status === "RESERVED"; // bàn kẹt trạng thái tím

  const purpleBadge = (text) =>
    `<span class="badge fs-6" style="background-color:#DE741C;color:white;">${text}</span>`;

  let badge;
  if (isReservation) badge = purpleBadge(`Đã đặt trước · #${activeOrder.id}`);
  else if (activeOrder) badge = `<span class="badge text-bg-warning fs-6">Đang có đơn #${activeOrder.id}</span>`;
  else if (staleReserved) badge = purpleBadge("Đã đặt trước");
  else badge = `<span class="badge text-bg-success fs-6">Bàn trống</span>`;

  let buttons;
  if (isReservation) {
    buttons = `
      <button class="btn btn-success flex-fill py-3 fw-bold shadow-sm" onclick="checkInReservation(${activeOrder.id})">
        <i class="bi bi-check-circle me-1"></i>Khách đã đến
      </button>
      <button class="btn btn-primary flex-fill py-3 fw-bold shadow-sm" onclick="switchPanelMode('ADD_ITEM')">
        + Thêm món
      </button>
      <button class="btn btn-outline-danger flex-fill py-3 fw-bold shadow-sm" onclick="cancelReservation(${activeOrder.id})">
        <i class="bi bi-x-circle me-1"></i>Hủy đặt bàn
      </button>`;
  } else {
    buttons = `
      <button class="btn btn-primary flex-fill py-3 fw-bold shadow-sm" onclick="switchPanelMode('ADD_ITEM')">
        + Thêm món
      </button>
      ${canReserve ? `
      <button class="btn flex-fill py-3 fw-bold shadow-sm text-dark" style="background-color:#FEA837;"
              onclick="openReservationModal(${table.id})"><i class="bi bi-calendar-check me-1"></i>Đặt bàn</button>` : ""}
      ${activeOrder ? `
      <button class="btn btn-warning flex-fill py-3 fw-bold shadow-sm" onclick="switchPanelMode('PAYMENT')">
        $ Thanh toán
      </button>` : ""}`;
  }

  let body;
  if (activeOrder) {
    body = (isReservation ? renderReservationInfoBlock(activeOrder) : "") + renderExistingOrderBlock(activeOrder);
  } else if (staleReserved) {
    body = `
      <div class="alert alert-warning">
        Bàn đang ở trạng thái "Đã đặt trước" nhưng không có đơn đặt bàn nào còn hiệu lực.
        <button class="btn btn-sm btn-warning ms-2" onclick="releaseStaleTable(${table.id})">Giải phóng bàn</button>
      </div>`;
  } else {
    body = `<div class="alert alert-light border text-center text-muted">Bàn chưa có đơn hàng nào. Bấm "Thêm món" để tạo đơn hoặc "Đặt bàn" để giữ chỗ.</div>`;
  }

  panel.innerHTML = `
    <div class="d-flex justify-content-between align-items-start mb-4">
      <div>
        <h2 class="h4 mb-1 fw-bold">${escapeHtml(table.name)}</h2>
        <span class="text-muted small">${table.capacity ?? "-"} chỗ ngồi</span>
      </div>
      ${badge}
    </div>
    <div class="d-flex flex-wrap gap-3 mb-4">${buttons}</div>
    ${body}
  `;
}

function renderReservationInfoBlock(order) {
  return `
    <div class="p-3 mb-3 rounded border" style="border-color:#FEA837 !important; background:#fff7ea;">
      <div class="fw-bold mb-2" style="color:#b95a0d;">Thông tin đặt bàn</div>
      <div class="small"><strong>Khách:</strong> ${escapeHtml(order.customerName || "—")}
        &nbsp;|&nbsp; <strong>SĐT:</strong> ${escapeHtml(order.customerPhone || "—")}</div>
      <div class="small"><strong>Giờ hẹn:</strong> ${formatDateTime(order.reservationTime)}</div>
      ${order.note ? `<div class="small"><strong>Ghi chú:</strong> ${escapeHtml(order.note)}</div>` : ""}
    </div>`;
}

// MÀN HÌNH 2: THÊM MÓN
function renderAddItemView(panel, table) {
  const activeOrder = findActiveOrderForTable(table.id);
  
  panel.innerHTML = `
    <div class="d-flex align-items-center mb-3 pb-2 border-bottom">
        <button class="btn btn-sm btn-outline-secondary me-3" onclick="switchPanelMode('DEFAULT')">← Quay lại bàn</button>
        <h2 class="h5 mb-0 fw-bold">${escapeHtml(table.name)} <span class="text-primary">- Thêm món</span></h2>
    </div>

    <div class="mb-3">
      <div id="categoryTabs" class="category-tabs mb-2"></div>
      <div id="productGrid" class="product-grid"></div>
    </div>

    <div class="cart-box">
      <h3 class="h6 mb-2">Giỏ hàng tạm (chưa gửi bếp)</h3>
      <div id="cartList"></div>
      <div class="d-flex justify-content-between align-items-center mt-2 pt-2 cart-total-row">
        <span class="fw-semibold">Tạm tính</span>
        <span class="fw-bold fs-5 text-danger" id="cartSubtotal">0 đ</span>
      </div>
      <button type="button" class="btn btn-primary w-100 mt-3 fw-bold" id="submitOrderBtn">
        Gửi bếp${activeOrder ? " (gộp vào đơn hiện tại)" : ""}
      </button>
    </div>
  `;

  renderCategoryTabs();
  renderProductGrid();
  renderCart();
  document.getElementById("submitOrderBtn").addEventListener("click", submitOrder);
}

// MÀN HÌNH 3: THANH TOÁN
function renderPaymentView(panel, table) {
  const activeOrder = findActiveOrderForTable(table.id);
  if (!activeOrder) {
      switchPanelMode("DEFAULT");
      return;
  }

  panel.innerHTML = `
    <div class="d-flex align-items-center mb-3 pb-2 border-bottom">
        <button class="btn btn-sm btn-outline-secondary me-3" onclick="switchPanelMode('DEFAULT')">← Quay lại bàn</button>
        <h2 class="h5 mb-0 fw-bold">${escapeHtml(table.name)} <span class="text-warning">- Thanh toán</span></h2>
    </div>

    ${renderExistingOrderBlock(activeOrder)}
    
    <div class="payment-section mt-4 p-4 bg-white rounded border border-warning shadow-sm">
      <h3 class="h5 mb-4 text-center text-warning fw-bold">Chọn phương thức thanh toán</h3>
      <div class="d-flex flex-column gap-3">
        <button type="button" class="btn btn-outline-primary py-3 fw-bold fs-6" id="payVnpayBtn">
          Thanh toán qua VNPay
        </button>
        <button type="button" class="btn btn-success py-3 fw-bold fs-6" id="payCashBtn">
          Thu Tiền mặt
        </button>
      </div>
    </div>
  `;

  bindPaymentButtons(activeOrder);
}

// BLOCK HIỂN THỊ ĐƠN HÀNG CHUNG
function renderExistingOrderBlock(order) {
  const rows = (order.orderDetails || [])
    .map(
      (d) => `
      <div class="d-flex justify-content-between small py-2 border-bottom">
        <span>${escapeHtml(d.product?.name ?? "Món đã xoá")} <strong>× ${d.quantity}</strong></span>
        <span>${formatMoney(d.price * d.quantity)}</span>
      </div>`
    )
    .join("");

  return `
    <div class="existing-order-box bg-light p-3 rounded border">
      <div class="d-flex justify-content-between align-items-center mb-2 pb-2">
        <span class="text-muted fw-bold">Danh sách món đã gọi</span>
        <button class="btn btn-sm btn-outline-primary py-0" onclick="showOrderDetail(${order.id})">Chi tiết</button>
      </div>
      
      <div style="max-height: 250px; overflow-y: auto;">
        ${rows || '<div class="small text-muted">Chưa có món nào</div>'}
      </div>
      
      <div class="d-flex justify-content-between fw-bold fs-5 pt-3 mt-2 border-top">
        <span>Tổng cộng</span>
        <span class="text-danger">${formatMoney(order.totalPrice)}</span>
      </div>
    </div>
  `;
}

// ========================================
// THANH TOÁN LOGIC
// ========================================
function bindPaymentButtons(order) {
  const vnpayBtn = document.getElementById("payVnpayBtn");
  const cashBtn = document.getElementById("payCashBtn");
  if (vnpayBtn) vnpayBtn.addEventListener("click", () => payWithVNPay(order.id));
  if (cashBtn) cashBtn.addEventListener("click", () => markPaidCash(order.id, order.totalPrice));
}

async function markPaidCash(orderId, totalPrice) {
  if (!confirm(`Xác nhận đã thu đủ ${formatMoney(totalPrice)} tiền mặt cho đơn #${orderId}?`)) {
    return;
  }

  try {
    const response = await apiFetch(`/orders/${orderId}/pay-cash`, { method: "PUT" });
    const body = await readBody(response);

    if (!response.ok) {
      alert(typeof body === "string" ? body : "Cập nhật trạng thái thanh toán thất bại.");
      return;
    }

    await refreshOrdersAndTables();
    // Quay lại màn hình chính của POS, bỏ chọn bàn
    state.selectedTableId = null;
    state.panelMode = "DEFAULT";
    renderTables();
    renderOrderPanel();
    alert("Thanh toán tiền mặt thành công!");
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  }
}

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
// MENU & CART & HIỂN THỊ ẢNH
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
      const imgUrl = typeof p.imageUrl === "string" && /^(https?:\/\/|\/)/i.test(p.imageUrl)
        ? p.imageUrl
        : DEFAULT_PRODUCT_IMAGE;
      
      return `
      <button type="button"
        class="product-tile ${outOfStock ? "product-tile--disabled" : ""} p-2 d-flex flex-column align-items-center bg-white shadow-sm border"
        data-product-id="${p.id}"
        style="border-radius: 8px; position: relative; overflow: hidden; min-height: 160px;"
        ${outOfStock ? "disabled" : ""}>
        
        <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(p.name)}" data-product-image-url="${escapeHtml(imgUrl)}" style="width: 100%; height: 90px; object-fit: cover; border-radius: 4px;">
        
        <span class="product-tile-name fw-semibold mt-2 text-truncate w-100" style="font-size: 0.9rem;">${escapeHtml(p.name)}</span>
        <span class="product-tile-price text-danger small fw-bold">${formatMoney(p.price)}</span>
        
        ${outOfStock ? '<span class="product-tile-badge badge bg-secondary position-absolute top-0 end-0 m-1">Hết hàng</span>' : ""}
      </button>`;
    })
    .join("");

  container.querySelectorAll("img[data-product-image-url]").forEach((image) => {
    image.addEventListener("error", () => {
      if (image.dataset.fallbackApplied) return;
      console.warn("Không tải được ảnh sản phẩm:", image.dataset.productImageUrl);
      image.dataset.fallbackApplied = "true";
      image.src = DEFAULT_PRODUCT_IMAGE;
    }, { once: true });
  });

  container.querySelectorAll(".product-tile:not(.product-tile--disabled)").forEach((btn) => {
    btn.addEventListener("click", () => {
      const productId = Number(btn.dataset.productId);
      const product = state.products.find((p) => p.id === productId);
      addToCart(product);
    });
  });
}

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
        <span class="cart-line-name fw-semibold">${escapeHtml(item.name)}</span>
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

async function submitOrder() {
  if (state.cart.length === 0) {
    alert("Chưa chọn món nào để gửi.");
    return;
  }

  const submitBtn = document.getElementById("submitOrderBtn");
  submitBtn.disabled = true;
  submitBtn.textContent = "Đang gửi...";

  // Mặc định tạo đơn DINE_IN, nếu bạn mở rộng form đặt bàn có thể thêm trường reservationTime ở đây.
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
    state.panelMode = "DEFAULT"; // Gửi bếp xong tự động quay về màn hình Bàn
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
// HIỂN THỊ MODAL CHI TIẾT ĐƠN HÀNG
// ========================================
function showOrderDetail(orderId) {
  const order = state.orders.find(o => o.id === orderId);
  if (!order) return;

  document.getElementById('modalOrderId').textContent = `#${order.id}`;
  document.getElementById('modalOrderStatus').textContent = order.status;
  document.getElementById('modalOrderType').textContent = ORDER_TYPE_LABELS[order.orderType] || order.orderType;
  document.getElementById('modalCustomerName').textContent = escapeHtml(order.customerName || 'Khách vãng lai');
  document.getElementById('modalCustomerPhone').textContent = escapeHtml(order.customerPhone || 'Không có');
  document.getElementById('modalOrderNote').textContent = escapeHtml(order.note || 'Không có');
  document.getElementById('modalOrderDriver').textContent = order.driver ? escapeHtml(order.driver.fullName || order.driver.username) : 'Chưa phân công';

  let addressInfo = "Không có thông tin";
  if (order.orderType === 'DELIVERY') {
      addressInfo = escapeHtml(order.deliveryAddress || 'Không ghi rõ địa chỉ');
  } else if (order.diningTable) {
      addressInfo = `Bàn: ${escapeHtml(order.diningTable.name)}`;
  }
  document.getElementById('modalOrderAddress').textContent = addressInfo;

  const tbody = document.getElementById('modalOrderItems');
  if (order.orderDetails && order.orderDetails.length > 0) {
      tbody.innerHTML = order.orderDetails.map(d => `
          <tr>
              <td>${escapeHtml(d.product?.name || 'Món đã xóa')}</td>
              <td class="text-center">${d.quantity}</td>
              <td class="text-end">${formatMoney(d.price)}</td>
              <td class="text-end fw-bold text-danger">${formatMoney(d.price * d.quantity)}</td>
          </tr>
      `).join("");
  } else {
      tbody.innerHTML = `<tr><td colspan="4" class="text-center text-muted py-3">Đơn hàng không có món nào.</td></tr>`;
  }

  document.getElementById('modalOrderTotal').textContent = formatMoney(order.totalPrice);

  const modalElement = document.getElementById('orderDetailModal');
  const bsModal = new bootstrap.Modal(modalElement);
  bsModal.show();
}

// ========================================
// WEBSOCKET (STOMP)
// ========================================
let stompClient = null;

function connectWebSocket() {
  const socket = new SockJS('/ws');
  stompClient = Stomp.over(socket);
  stompClient.debug = null; 

  const token = getToken();

  stompClient.connect({ 'Authorization': 'Bearer ' + token }, function (frame) {
    console.log('Đã kết nối WebSocket cập nhật đơn hàng.');

    stompClient.subscribe('/topic/orders', async function (message) {
      if (message.body === "REFRESH") {
        await refreshOrdersAndTables();
        renderTables();
        if (state.selectedTableId) {
            renderOrderPanel();
        }
      }
    });
  }, function(error) {
    console.error("Lỗi WebSocket:", error);
  });
}

// ========================================
// MODAL ĐẶT BÀN TRÊN POS
// ========================================
// Tạo Modal khi cần (tránh lỗi "reading 'backdrop'" nếu trang chưa có #reservationModal)
function getReservationModal() {
  if (reservationModal) return reservationModal;
  const el = document.getElementById("reservationModal");
  if (!el) {
    alert('Trang chưa có form đặt bàn (#reservationModal). Hãy cập nhật file HTML, build lại ứng dụng và tải lại trang (Ctrl+F5).');
    return null;
  }
  reservationModal = new bootstrap.Modal(el);
  return reservationModal;
}

function initReservationModal() {
  if (!document.getElementById("reservationModal")) {
    console.warn("pos.html thiếu #reservationModal - bỏ qua chức năng đặt bàn.");
    return;
  }

  document.getElementById("resSubmitBtn").addEventListener("click", submitReservationFromPOS);

  document.getElementById("resCategoryFilter").addEventListener("change", (e) => {
    resState.categoryId = e.target.value === "ALL" ? "ALL" : Number(e.target.value);
    renderResProducts();
  });
  document.getElementById("resProductSearch").addEventListener("input", (e) => {
    resState.keyword = e.target.value.trim().toLowerCase();
    renderResProducts();
  });

  // Event delegation: +/- trong danh sách món và trong "món đã chọn"
  ["resProductList", "resCartList"].forEach((id) => {
    document.getElementById(id).addEventListener("click", (e) => {
      const btn = e.target.closest("[data-res-action]");
      if (!btn) return;
      changeResQuantity(Number(btn.dataset.productId), btn.dataset.resAction === "inc" ? 1 : -1);
    });
  });
}

function openReservationModal(tableId) {
  const table = state.tables.find((t) => t.id === tableId);
  if (!table) return;

  resState.tableId = tableId;
  resState.cart = [];
  resState.categoryId = "ALL";
  resState.keyword = "";

  document.getElementById("resTableName").textContent = table.name;
  document.getElementById("resName").value = "";
  document.getElementById("resPhone").value = "";
  document.getElementById("resNote").value = "";
  document.getElementById("resProductSearch").value = "";

  const timeInput = document.getElementById("resTime");
  const now = new Date();
  timeInput.min = toDatetimeLocalValue(now);
  timeInput.value = toDatetimeLocalValue(new Date(now.getTime() + 60 * 60 * 1000)); // mặc định +1 giờ

  const select = document.getElementById("resCategoryFilter");
  select.innerHTML =
    `<option value="ALL">Tất cả danh mục</option>` +
    state.categories.map((c) => `<option value="${c.id}">${escapeHtml(c.name)}</option>`).join("");

  renderResProducts();
  renderResCart();
  const modal = getReservationModal();
  if (modal) modal.show();
}

function getResVisibleProducts() {
  return state.products.filter((p) => {
    if (p.status === "OUT_OF_STOCK") return false;
    if (resState.categoryId !== "ALL" && !(p.category && p.category.id === resState.categoryId)) return false;
    if (resState.keyword && !p.name.toLowerCase().includes(resState.keyword)) return false;
    return true;
  });
}

function renderResProducts() {
  const container = document.getElementById("resProductList");
  const products = getResVisibleProducts();

  if (products.length === 0) {
    container.innerHTML = `<p class="text-muted small p-3 mb-0">Không có món phù hợp.</p>`;
    return;
  }

  container.innerHTML = products
    .map((p) => {
      const qty = resState.cart.find((i) => i.productId === p.id)?.quantity || 0;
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
  const existing = resState.cart.find((i) => i.productId === productId);
  if (existing) {
    existing.quantity += delta;
    if (existing.quantity <= 0) {
      resState.cart = resState.cart.filter((i) => i.productId !== productId);
    }
  } else if (delta > 0) {
    const product = state.products.find((p) => p.id === productId);
    if (!product) return;
    resState.cart.push({ productId: product.id, name: product.name, price: product.price, quantity: 1 });
  }
  renderResProducts();
  renderResCart();
}

function renderResCart() {
  const list = document.getElementById("resCartList");
  const totalEl = document.getElementById("resCartTotal");

  if (resState.cart.length === 0) {
    list.innerHTML = `<p class="text-muted small mb-0">Chưa chọn món nào (khách có thể gọi món khi đến).</p>`;
    totalEl.textContent = formatMoney(0);
    return;
  }

  list.innerHTML = resState.cart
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

  totalEl.textContent = formatMoney(resState.cart.reduce((s, i) => s + i.price * i.quantity, 0));
}

async function submitReservationFromPOS() {
  const customerName = document.getElementById("resName").value.trim();
  const customerPhone = document.getElementById("resPhone").value.trim();
  const reservationTime = document.getElementById("resTime").value; // "YYYY-MM-DDTHH:mm"
  const note = document.getElementById("resNote").value.trim();

  if (!customerName) return alert("Vui lòng nhập tên khách.");
  if (!/^(0|\+84)\d{9}$/.test(customerPhone.replace(/[\s.-]/g, ""))) {
    return alert("Số điện thoại không hợp lệ (VD: 0912345678).");
  }
  if (!reservationTime) return alert("Vui lòng chọn giờ hẹn.");
  if (new Date(reservationTime) < new Date()) return alert("Giờ hẹn phải ở trong tương lai.");

  const payload = {
    orderType: "RESERVATION",
    tableId: resState.tableId,
    customerName,
    customerPhone: customerPhone.replace(/[\s.-]/g, ""),
    reservationTime,
    note,
    items: resState.cart.map((i) => ({ productId: i.productId, quantity: i.quantity })),
  };

  const btn = document.getElementById("resSubmitBtn");
  btn.disabled = true;
  btn.textContent = "Đang lưu...";

  try {
    const response = await apiFetch("/orders", { method: "POST", body: JSON.stringify(payload) });
    const body = await readBody(response);

    if (!response.ok) {
      alert(typeof body === "string" ? body : "Đặt bàn thất bại.");
      return;
    }

    getReservationModal()?.hide();
    resState.cart = [];
    state.panelMode = "DEFAULT";
    await refreshOrdersAndTables();
    renderTables();
    renderOrderPanel();
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Xác nhận đặt bàn";
  }
}

// ========================================
// HỦY ĐẶT BÀN / KHÁCH ĐẾN / XẾP BÀN
// ========================================
async function cancelReservation(orderId) {
  const order = state.orders.find((o) => o.id === orderId);
  const who = order && order.customerName ? ` của khách "${order.customerName}"` : "";
  if (!confirm(`Xác nhận HỦY đơn đặt bàn #${orderId}${who}?\nBàn sẽ được giải phóng về trạng thái trống.`)) {
    return;
  }

  try {
    const response = await apiFetch(`/admin/orders/${orderId}/status?status=CANCELLED`, { method: "PUT" });
    const body = await readBody(response);

    if (!response.ok) {
      alert(typeof body === "string" ? body : "Hủy đặt bàn thất bại.");
      return;
    }

    await refreshOrdersAndTables();
    state.selectedTableId = null;
    state.panelMode = "DEFAULT";
    renderTables();
    renderOrderPanel();
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  }
}

async function checkInReservation(orderId) {
  if (!confirm(`Xác nhận khách của đơn #${orderId} đã đến? Đơn sẽ chuyển thành đơn tại bàn.`)) return;

  try {
    const response = await apiFetch(`/admin/orders/${orderId}/check-in`, { method: "PUT" });
    const body = await readBody(response);

    if (!response.ok) {
      alert(typeof body === "string" ? body : "Check-in thất bại.");
      return;
    }

    await refreshOrdersAndTables();
    renderTables();
    renderOrderPanel();
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  }
}

// Bàn kẹt "RESERVED" nhưng không còn đơn nào -> trả về AVAILABLE
async function releaseStaleTable(tableId) {
  const table = state.tables.find((t) => t.id === tableId);
  if (!table) return;
  try {
    const response = await apiFetch(`/tables/${tableId}`, {
      method: "PUT",
      body: JSON.stringify({ name: table.name, capacity: table.capacity, status: "AVAILABLE" }),
    });
    if (!response.ok) {
      alert("Không giải phóng được bàn.");
      return;
    }
    await refreshOrdersAndTables();
    renderTables();
    renderOrderPanel();
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  }
}

// Danh sách đặt bàn ONLINE chưa có bàn -> nhân viên xếp bàn hoặc hủy
function renderOnlineReservations() {
  const container = document.getElementById("onlineReservationList");
  if (!container) return;

  const pending = state.orders
    .filter((o) => o.orderType === "RESERVATION" && o.status === "PENDING" && !o.diningTable)
    .sort((a, b) => new Date(a.reservationTime) - new Date(b.reservationTime));

  if (pending.length === 0) {
    container.innerHTML = `<p class="text-muted small">Không có đơn đặt bàn online nào chờ xếp bàn.</p>`;
    return;
  }

  const freeTables = state.tables.filter(isTableFree);
  const tableOptions = freeTables
    .map((t) => `<option value="${t.id}">${escapeHtml(t.name)} (${t.capacity ?? "-"} chỗ)</option>`)
    .join("");

  container.innerHTML = pending
    .map(
      (o) => `
      <div class="mb-2 p-2 border rounded bg-white" style="border-left:4px solid #FEA837 !important;">
        <div class="d-flex justify-content-between">
          <span class="fw-semibold small">#${o.id} - ${escapeHtml(o.customerName || "Khách")}</span>
          <span class="small fw-bold" style="color:#b95a0d;">${formatDateTime(o.reservationTime)}</span>
        </div>
        <div class="text-muted small">${escapeHtml(o.customerPhone || "")}
          ${(o.orderDetails || []).length ? ` · ${(o.orderDetails || []).length} món đặt trước` : ""}</div>
        ${o.note ? `<div class="small text-danger">${escapeHtml(o.note)}</div>` : ""}
        <div class="mt-2 d-flex gap-2">
          <select class="form-select form-select-sm" data-res-table-select="${o.id}">
            <option value="">-- Chọn bàn --</option>${tableOptions}
          </select>
          <button class="btn btn-sm text-white text-nowrap py-0" style="background-color:#DE741C;"
                  data-res-assign="${o.id}">Xếp bàn</button>
          <button class="btn btn-sm btn-outline-danger text-nowrap py-0" data-res-cancel="${o.id}">Hủy</button>
        </div>
      </div>`
    )
    .join("");

  container.querySelectorAll("[data-res-assign]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const orderId = Number(btn.dataset.resAssign);
      const tableId = Number(container.querySelector(`select[data-res-table-select="${orderId}"]`).value);
      if (!tableId) return alert("Vui lòng chọn bàn.");
      assignTableToReservation(orderId, tableId);
    });
  });
  container.querySelectorAll("[data-res-cancel]").forEach((btn) => {
    btn.addEventListener("click", () => cancelReservation(Number(btn.dataset.resCancel)));
  });
}

async function assignTableToReservation(orderId, tableId) {
  try {
    const response = await apiFetch(`/admin/orders/${orderId}/assign-table?tableId=${tableId}`, { method: "PUT" });
    const body = await readBody(response);

    if (!response.ok) {
      alert(typeof body === "string" ? body : "Xếp bàn thất bại.");
      return;
    }

    await refreshOrdersAndTables();
    renderTables();
    if (state.selectedTableId) renderOrderPanel();
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  }
}

// ========================================
// KHỞI ĐỘNG
// ========================================
(async function init() {
  const currentUser = requireAuth(["ADMIN", "STAFF"]);
  if (!currentUser) return;

  try {
    document.getElementById("currentUserLabel").textContent =
      `${currentUser.username} (${currentUser.role})`;
    document.getElementById("logoutBtn").addEventListener("click", logout);

    if (currentUser.role === "ADMIN") {
      const menuLink = document.getElementById("menuLink");
      if (menuLink) menuLink.classList.remove("d-none");
      
      const employeesLink = document.getElementById("employeesLink");
      if (employeesLink) employeesLink.classList.remove("d-none");
    }

    if (currentUser.role === "ADMIN" || currentUser.role === "STAFF") {
      const ordersLink = document.getElementById("ordersLink");
      if (ordersLink) ordersLink.classList.remove("d-none");
    }

    initReservationModal();
    await loadAllData();
    renderTables();
    renderOrderPanel();

    connectWebSocket();

  } catch (err) {
    console.error("Lỗi khởi động POS:", err);
    document.getElementById("tableGrid").innerHTML =
      `<div class="alert alert-danger">${escapeHtml(`Không tải được dữ liệu: ${err.message || "Vui lòng thử lại sau."}`)}</div>`;
  }
})();
