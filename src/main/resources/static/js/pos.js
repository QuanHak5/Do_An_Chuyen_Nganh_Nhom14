/**
 * pos.js
 * Logic cho pos.html (Phase 2). Yêu cầu js/auth.js đã được load trước file này.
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
};

const ACTIVE_ORDER_STATUSES = ["PENDING", "COOKING", "SERVED"];
const ACTIVE_DELIVERY_STATUSES = ["PENDING", "COOKING", "SERVED", "PAID", "DELIVERING"];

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

function findActiveOrderForTable(tableId) {
  return state.orders.find(
    (o) =>
      o.diningTable &&
      o.diningTable.id === tableId &&
      ACTIVE_ORDER_STATUSES.includes(o.status)
  );
}

async function loadAllData() {
  const [tablesRes, categoriesRes, productsRes, ordersRes, driversRes] = await Promise.all([
    apiFetch("/tables"),
    apiFetch("/categories"),
    apiFetch("/products"),
    apiFetch("/orders"),
    apiFetch("/accounts") // Thay đổi nếu bạn có API /accounts/drivers riêng
  ]);

  state.tables = await readBody(tablesRes);
  state.categories = await readBody(categoriesRes);
  state.products = await readBody(productsRes);
  state.orders = await readBody(ordersRes);
  
  // Lọc lấy danh sách tài xế từ bảng accounts
  const allAccounts = await readBody(driversRes);
  state.drivers = Array.isArray(allAccounts) ? allAccounts.filter(acc => acc.role === 'DRIVER') : [];
}

async function refreshOrdersAndTables() {
  const [tablesRes, ordersRes] = await Promise.all([apiFetch("/tables"), apiFetch("/orders")]);
  state.tables = await readBody(tablesRes);
  state.orders = await readBody(ordersRes);
}

// ========================================
// RENDER SƠ ĐỒ BÀN & ĐƠN DELIVERY
// ========================================
function renderTables() {
  renderDeliveryOrders(); 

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

    const card = document.createElement("button");
    card.type = "button";
    card.className =
      "table-card" +
      (activeOrder ? " table-card--busy" : " table-card--free") +
      (isSelected ? " table-card--selected" : "");
    card.innerHTML = `
      <span class="table-card-name">${escapeHtml(table.name)}</span>
      <span class="table-card-capacity">${capacity} chỗ</span>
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
// CHỌN BÀN & LÊN ĐƠN
// ========================================
function selectTable(tableId) {
  state.selectedTableId = tableId;
  state.cart = [];
  state.selectedCategoryId = "ALL";
  renderTables();
  renderOrderPanel();
}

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
        <span class="fw-bold fs-5 text-danger" id="cartSubtotal">0 đ</span>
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
    <div class="existing-order-box mb-3 bg-light p-3 rounded border">
      <div class="d-flex justify-content-between align-items-center mb-2 border-bottom pb-2">
        <span class="small text-muted fw-bold">Món đã gửi bếp trước đó</span>
        <button class="btn btn-sm btn-outline-primary py-0" onclick="showOrderDetail(${order.id})">Chi tiết đơn</button>
      </div>
      
      ${rows || '<div class="small text-muted">Chưa có món nào</div>'}
      
      <div class="d-flex justify-content-between fw-bold small pt-2 mt-2 border-top">
        <span>Tổng hiện tại</span>
        <span class="text-danger">${formatMoney(order.totalPrice)}</span>
      </div>
    </div>
  `;
}

// ========================================
// THANH TOÁN
// ========================================
function renderPaymentSection(order) {
  return `
    <div class="payment-section mb-4 p-3 bg-white rounded border border-warning">
      <h3 class="h6 mb-2 text-warning fw-bold">Thanh toán</h3>
      <div class="d-flex gap-2">
        <button type="button" class="btn btn-outline-primary btn-sm flex-fill fw-bold" id="payVnpayBtn">
          VNPay
        </button>
        <button type="button" class="btn btn-success btn-sm flex-fill fw-bold" id="payCashBtn">
          Thu Tiền mặt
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

async function markPaidCash(orderId, totalPrice) {
  if (!confirm(`Xác nhận đã thu đủ ${formatMoney(totalPrice)} tiền mặt cho đơn #${orderId}?`)) {
    return;
  }

  try {
    // Lưu ý: Đảm bảo API này tồn tại bên OrderController của bạn
    const response = await apiFetch(`/orders/${orderId}/pay-cash`, { method: "PUT" });
    const body = await readBody(response);

    if (!response.ok) {
      alert(typeof body === "string" ? body : "Cập nhật trạng thái thanh toán thất bại.");
      return;
    }

    await refreshOrdersAndTables();
    renderTables();
    
    // Xóa lựa chọn bàn sau khi đã thanh toán xong
    state.selectedTableId = null;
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
// MENU & CART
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
// HIỂN THỊ MODAL CHI TIẾT ĐƠN HÀNG
// ========================================
function showOrderDetail(orderId) {
  const order = state.orders.find(o => o.id === orderId);
  if (!order) return;

  document.getElementById('modalOrderId').textContent = `#${order.id}`;
  document.getElementById('modalOrderStatus').textContent = order.status;
  document.getElementById('modalOrderType').textContent = order.orderType === 'DELIVERY' ? 'Giao hàng' : 'Tại bàn';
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

  const token = getToken(); // Đã dùng getToken() thay vì localStorage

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

    await loadAllData();
    renderTables();
    renderOrderPanel();

    connectWebSocket();

  } catch (err) {
    console.error("Lỗi khởi động POS:", err);
    document.getElementById("tableGrid").innerHTML =
      `<div class="alert alert-danger">Không tải được dữ liệu: ${err.message}</div>`;
  }
})();