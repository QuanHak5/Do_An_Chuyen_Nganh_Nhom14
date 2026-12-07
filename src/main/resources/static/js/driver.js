/**
 * driver.js
 * Logic cho driver.html (Phase 5 - Driver App, mobile-first).
 * Yêu cầu js/auth.js đã được load trước file này.
 *
 * LƯU Ý QUAN TRỌNG VỀ BACKEND:
 * - JWT chỉ chứa "sub" (username) và "role", KHÔNG chứa id tài khoản. Backend
 *   cũng không có API "lấy thông tin tài khoản của chính mình" (GET /api/accounts/{id}
 *   chỉ dành cho ADMIN). Vì vậy Frontend không thể biết trực tiếp "id tài xế của tôi".
 * - Giải pháp: Order.driver được Backend serialize đầy đủ (Account, trừ password
 *   WRITE_ONLY), nên mỗi đơn hàng trong GET /api/orders đã có sẵn driver.username
 *   VÀ driver.id. Ta lọc "đơn của tôi" bằng cách so driver.username với username
 *   trong token, và khi cần gọi API xác nhận giao hàng (yêu cầu driverId dạng số),
 *   ta lấy driverId ngay từ order.driver.id của chính đơn đó - không cần tra cứu gì thêm.
 * - OrderService.getAllOrders() hiện truy vấn riêng đơn được phân công cho username
 *   hiện tại khi role là DRIVER. Frontend vẫn lọc lại theo driver.username để chỉ
 *   hiển thị đúng đơn tài xế hiện tại.
 */

const state = {
  orders: [],
  activeTab: "DELIVERING", // "DELIVERING" | "DELIVERED"
  currentUser: null,
};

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

function formatTime(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  return date.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
}

function getApiErrorMessage(response, body) {
  if (response.status === 401 || response.status === 403) return "Tài khoản tài xế không có quyền tải đơn hàng hoặc phiên đăng nhập đã hết hạn.";
  if (response.status >= 500) return "Máy chủ đang gặp lỗi khi tải đơn hàng. Vui lòng thử lại sau.";
  if (typeof body === "string" && body.trim() && !/<[a-z][\s\S]*>/i.test(body) && !/exception|stack trace/i.test(body)) {
    return body.trim().slice(0, 180);
  }
  return `Không tải được đơn hàng (HTTP ${response.status}).`;
}

// ========================================
// TẢI ĐƠN HÀNG - lọc "đơn của tôi" bằng driver.username
// ========================================
async function loadMyOrders() {
  const response = await apiFetch("/orders");
  const body = await readBody(response);
  if (!response.ok) throw new Error(getApiErrorMessage(response, body));
  if (!Array.isArray(body)) throw new Error("API đơn hàng trả dữ liệu sai định dạng; cần một danh sách đơn hàng.");

  state.orders = body.filter(
    (order) => order && order.orderType === "DELIVERY" && order.driver && order.driver.username === state.currentUser.username
  );
}

async function refreshMyOrders() {
  const container = document.getElementById("orderList");
  try {
    await loadMyOrders();
    renderTabs();
    renderOrderList();
  } catch (error) {
    container.innerHTML = `<div class="alert alert-danger m-3">${escapeHtml(error.message || "Không tải được đơn hàng.")}</div>`;
  }
}

function getVisibleOrders() {
  return state.orders
    .filter((o) => o.status === state.activeTab)
    .sort((a, b) => new Date(b.orderTime) - new Date(a.orderTime));
}

// ========================================
// RENDER
// ========================================
function renderTabs() {
  document.getElementById("tabDelivering").classList.toggle("tab-btn--active", state.activeTab === "DELIVERING");
  document.getElementById("tabDelivered").classList.toggle("tab-btn--active", state.activeTab === "DELIVERED");

  const deliveringCount = state.orders.filter((o) => o.status === "DELIVERING").length;
  document.getElementById("deliveringBadge").textContent = deliveringCount;
}

function renderOrderList() {
  const container = document.getElementById("orderList");
  const orders = getVisibleOrders();

  if (orders.length === 0) {
    container.innerHTML = `
      <div class="driver-empty">
        ${state.activeTab === "DELIVERING" ? "Bạn chưa được phân công đơn nào để giao." : "Chưa có đơn nào đã hoàn thành."}
      </div>`;
    return;
  }

  container.innerHTML = orders.map((order) => renderOrderCard(order)).join("");

  container.querySelectorAll("[data-toggle-details]").forEach((el) => {
    el.addEventListener("click", () => {
      const body = document.getElementById(`details-${el.dataset.toggleDetails}`);
      body.classList.toggle("d-none");
    });
  });

  container.querySelectorAll("[data-confirm-order]").forEach((btn) => {
    btn.addEventListener("click", () => confirmDelivered(Number(btn.dataset.confirmOrder)));
  });
}

function parseDeliveryLocation(rawAddress) {
  if (!rawAddress) return { displayAddress: "Không có địa chỉ", coords: null };
  const match = rawAddress.match(/\[GPS:\s*(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)\]/i);
  if (!match) return { displayAddress: rawAddress, coords: null };
  const coords = `${match[1]},${match[2]}`;
  const displayAddress = rawAddress.replace(match[0], "").trim() || coords;
  return { displayAddress, coords };
}

function renderOrderCard(order) {
  const itemsHtml = (order.orderDetails || [])
    .map(
      (d) => `
      <div class="d-flex justify-content-between small py-1">
        <span>${escapeHtml(d.product?.name ?? "Món đã xoá")} × ${d.quantity}</span>
        <span>${formatMoney(d.price * d.quantity)}</span>
      </div>`
    )
    .join("");

  const { displayAddress, coords } = parseDeliveryLocation(order.deliveryAddress);
  const mapsUrl = coords
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coords)}`
    : order.deliveryAddress
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(displayAddress)}`
    : null;

  return `
    <div class="driver-card">
      <div class="d-flex justify-content-between align-items-start" data-toggle-details="${order.id}">
        <div>
          <span class="driver-card-id">Đơn #${order.id}</span>
          <span class="driver-card-time">${formatTime(order.orderTime)}</span>
        </div>
        <span class="fw-bold">${formatMoney(order.totalPrice)}</span>
      </div>

      <div class="driver-card-address mt-2">
        <div class="d-flex justify-content-between align-items-center gap-2">
          <div class="fw-semibold">${escapeHtml(order.customerName || "Khách hàng")}</div>
          ${coords ? `<span class="badge rounded-pill text-bg-success" style="font-size:0.7rem;"><i class="bi bi-geo-alt-fill me-1"></i>Có ghim GPS</span>` : ""}
        </div>
        <div class="text-muted small mt-1">${escapeHtml(displayAddress)}</div>
        ${order.note ? `<div class="small mt-1 fw-medium" style="color:var(--ember-dark);">${escapeHtml(order.note)}</div>` : ""}
      </div>

      <div class="d-flex gap-2 mt-3">
        <a href="tel:${escapeHtml(order.customerPhone || "")}" class="btn btn-outline-secondary btn-sm flex-fill">
          Gọi ${escapeHtml(order.customerPhone || "")}
        </a>
        ${
          mapsUrl
            ? `<a href="${mapsUrl}" target="_blank" rel="noopener" class="btn btn-outline-secondary btn-sm flex-fill">Chỉ đường</a>`
            : ""
        }
        <a href="/chat?orderId=${order.id}" target="_blank" class="btn btn-outline-secondary btn-sm flex-fill">Chat</a>
      </div>

      <button type="button" class="btn-link-details mt-2" data-toggle-details="${order.id}">
        Xem chi tiết món ăn
      </button>
      <div id="details-${order.id}" class="d-none mt-2 driver-card-details">
        ${itemsHtml || '<div class="small text-muted">Không có món nào</div>'}
        ${order.note ? `<div class="small text-muted mt-2">Ghi chú: ${escapeHtml(order.note)}</div>` : ""}
      </div>

      ${
        order.status === "DELIVERING"
          ? `<button type="button" class="btn btn-primary w-100 mt-3" data-confirm-order="${order.id}">
               Xác nhận đã giao
             </button>`
          : `<div class="driver-card-done mt-3">✓ Đã giao thành công</div>`
      }
    </div>
  `;
}

// ========================================
// XÁC NHẬN GIAO HÀNG (PUT /api/orders/{id}/delivered?driverId=...)
// ========================================
async function confirmDelivered(orderId) {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) return;

  if (!confirm(`Xác nhận đã giao thành công đơn #${orderId} cho khách "${order.customerName}"?`)) {
    return;
  }

  try {
    // driverId lấy trực tiếp từ order.driver.id của chính đơn này (xem ghi chú đầu file)
    const response = await apiFetch(`/orders/${orderId}/delivered?driverId=${order.driver.id}`, {
      method: "PUT",
    });
    const body = await readBody(response);

    if (!response.ok) {
      alert(typeof body === "string" ? body : "Xác nhận giao hàng thất bại.");
      return;
    }

    await refreshMyOrders();
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  }
}

// ========================================
// KHỞI ĐỘNG TRANG
// ========================================
(async function init() {
  const currentUser = requireAuth(["DRIVER"]);
  if (!currentUser) return;
  state.currentUser = currentUser;

  document.getElementById("driverNameLabel").textContent = currentUser.username;
  document.getElementById("logoutBtn").addEventListener("click", logout);

  document.getElementById("tabDelivering").addEventListener("click", () => {
    state.activeTab = "DELIVERING";
    renderTabs();
    renderOrderList();
  });
  document.getElementById("tabDelivered").addEventListener("click", () => {
    state.activeTab = "DELIVERED";
    renderTabs();
    renderOrderList();
  });
  document.getElementById("refreshBtn").addEventListener("click", async () => {
    await refreshMyOrders();
  });

  await refreshMyOrders();
})();
