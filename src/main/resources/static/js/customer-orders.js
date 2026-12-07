let myOrdersData = [];
let orderDetailModal;
let stompClient = null;
let ordersLoading = false;
let refreshQueued = false;

const ORDER_STATUS_LABELS = {
    PENDING: "Chờ xử lý",
    COOKING: "Đang chế biến",
    SERVED: "Đã phục vụ",
    PAID: "Đã thanh toán",
    CANCELLED: "Đã hủy",
    DELIVERING: "Đang giao hàng",
    DELIVERED: "Đã giao hàng",
};

function formatMoney(value) {
    const amount = Number(value);
    return Number.isFinite(amount) ? amount.toLocaleString("vi-VN") + " đ" : "—";
}

function formatDateTime(isoString) {
    if (!isoString) return "Chưa có thông tin";
    const date = new Date(isoString);
    return Number.isNaN(date.getTime()) ? "Chưa có thông tin" : date.toLocaleString("vi-VN", {
        day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit"
    });
}

function escapeHtml(value) {
    if (value == null) return "";
    return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

const CANCEL_DEADLINE_MINUTES = 60; // phải khớp CUSTOMER_CANCEL_DEADLINE_MINUTES ở backend

function minutesUntil(isoString) {
  return (new Date(isoString).getTime() - Date.now()) / 60000;
}

function canCancelReservation(order) {
  return (
    order.orderType === "RESERVATION" &&
    order.status === "PENDING" &&
    !!order.reservationTime &&
    minutesUntil(order.reservationTime) >= CANCEL_DEADLINE_MINUTES
  );
}

// Khối hiển thị giờ hẹn + nút hủy (chỉ xuất hiện ở đơn đặt bàn còn đang chờ)
function renderReservationBlock(order) {
  if (order.orderType !== "RESERVATION" || order.status !== "PENDING") return "";

  const timeLine = `<div class="small mb-2" style="color:#8540f5;font-weight:600;">
      📅 Giờ hẹn: ${formatDateTime(order.reservationTime)}
      ${order.diningTable ? ` · ${escapeHtml(order.diningTable.name)}` : " · Chờ nhà hàng xếp bàn"}
    </div>`;

  if (canCancelReservation(order)) {
    return `${timeLine}
      <button type="button" class="btn btn-sm btn-outline-danger w-100 fw-bold mb-2" data-cancel-reservation="${escapeHtml(order.id)}">
        ❌ Hủy đặt bàn
      </button>`;
  }

  return `${timeLine}
    <button class="btn btn-sm btn-outline-secondary w-100 mb-1" disabled>❌ Hủy đặt bàn</button>
    <div class="small text-muted mb-2">Chỉ hủy online được trước giờ hẹn ít nhất 1 giờ. Vui lòng gọi nhà hàng để được hỗ trợ.</div>`;
}

async function cancelMyReservation(orderId) {
  const order = myOrdersData.find((o) => o.id === orderId);
  if (!order) return;

  // Kiểm tra lại ngay lúc bấm (trang có thể đã mở lâu)
  if (!canCancelReservation(order)) {
    alert("Đã quá hạn hủy online (cần hủy trước giờ hẹn ít nhất 1 giờ). Vui lòng gọi nhà hàng.");
    await loadMyOrders();
    return;
  }

  if (!confirm(`Bạn chắc chắn muốn hủy đặt bàn #${orderId} lúc ${formatDateTime(order.reservationTime)}?`)) return;

  try {
    const response = await apiFetch(`/orders/${orderId}/cancel-reservation`, { method: "PUT" });
    const body = await readBody(response);

    if (!response.ok) {
      alert(typeof body === "string" ? body : "Hủy đặt bàn thất bại.");
      await loadMyOrders();
      return;
    }

    alert("Đã hủy đặt bàn thành công.");
    await loadMyOrders();
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  }
}



function statusLabel(status) {
    return ORDER_STATUS_LABELS[status] || "Chưa xác định";
}

function renderOrders() {
    const container = document.getElementById("myOrdersList");
    const statusFilter = document.getElementById("orderStatusFilter").value;
    const orders = statusFilter === "ALL" ? myOrdersData : myOrdersData.filter((order) => order.status === statusFilter);

    if (!myOrdersData.length) {
        container.innerHTML = `<div class="col-12 text-center text-muted py-5"><h5>Bạn chưa có đơn hàng nào.</h5><p>Hãy chọn món yêu thích để đặt hàng nhé.</p><a href="/" class="btn btn-primary mt-2">Đặt món ngay</a></div>`;
        return;
    }
    if (!orders.length) {
        container.innerHTML = `<div class="col-12 text-center text-muted py-5">Không có đơn hàng phù hợp với trạng thái đã chọn.</div>`;
        return;
    }

    container.innerHTML = orders.map((order) => {
        const isCompleted = order.status === "DELIVERED" || order.status === "CANCELLED";
        const chatClass = isCompleted ? "btn-outline-secondary" : "btn-success text-white";
        const chatText = isCompleted ? "Xem tin nhắn" : "Chat ngay";
        const orderId = escapeHtml(order.id);
        return `<div class="col-12 col-md-6 col-lg-4 mb-3">
            <article class="card customer-order-card h-100">
                <div class="card-header d-flex justify-content-between align-items-center bg-white border-bottom-0 pt-3">
                    <span class="fw-bold fs-5">#${orderId}</span>
                    <span class="badge bg-secondary">${escapeHtml(statusLabel(order.status))}</span>
                </div>
                <div class="card-body">
                    <div class="small text-muted mb-2">${escapeHtml(formatDateTime(order.orderTime))}</div>
                    <div class="small fw-bold mb-3 fs-6">Tổng: ${escapeHtml(formatMoney(order.totalPrice))}</div>
                    ${renderReservationBlock(order)}
                    <div class="d-flex gap-2">
                        <button type="button" class="btn btn-sm btn-outline-primary w-100 fw-bold" data-order-detail="${orderId}">Chi tiết</button>
                        <a href="/chat?orderId=${encodeURIComponent(order.id)}&amp;status=${encodeURIComponent(order.status || "")}" class="btn btn-sm ${chatClass} w-100 fw-bold">${chatText}</a>
                    </div>
                </div>
            </article>
        </div>`;
    }).join("");

    container.querySelectorAll("[data-cancel-reservation]").forEach((button) => {
        button.addEventListener("click", () => cancelMyReservation(Number(button.dataset.cancelReservation)));
    });
    container.querySelectorAll("[data-order-detail]").forEach((button) => {
        button.addEventListener("click", () => showOrderDetail(button.dataset.orderDetail));
    });
}

function renderStatusOptions() {
    const select = document.getElementById("orderStatusFilter");
    const currentValue = select.value || "ALL";
    const statuses = [...new Set(myOrdersData.map((order) => order.status).filter(Boolean))];
    select.innerHTML = `<option value="ALL">Tất cả đơn hàng</option>` + statuses
        .map((status) => `<option value="${escapeHtml(status)}">${escapeHtml(statusLabel(status))}</option>`).join("");
    select.value = statuses.includes(currentValue) ? currentValue : "ALL";
}

async function loadMyOrders() {
    if (ordersLoading) {
        refreshQueued = true;
        return;
    }
    ordersLoading = true;
    const container = document.getElementById("myOrdersList");
    try {
        const response = await apiFetch("/orders/customer");
        const orders = await readBody(response);
        if (!response.ok) {
            const message = typeof orders === "string" ? orders : "Vui lòng thử lại sau.";
            container.innerHTML = `<div class="col-12 alert alert-danger">Không tải được đơn hàng: ${escapeHtml(message)}</div>`;
            return;
        }
        myOrdersData = Array.isArray(orders) ? orders.filter((order) => order && order.id != null)
            .sort((a, b) => new Date(b.orderTime || 0) - new Date(a.orderTime || 0)) : [];
        renderStatusOptions();
        renderOrders();
    } catch (error) {
        container.innerHTML = `<div class="col-12 alert alert-danger">Không thể kết nối để tải đơn hàng. Vui lòng thử tải lại trang.</div>`;
    } finally {
        ordersLoading = false;
        if (refreshQueued) {
            refreshQueued = false;
            loadMyOrders();
        }
    }
}

function showOrderDetail(orderId) {
    const order = myOrdersData.find((item) => String(item.id) === String(orderId));
    if (!order) return;

    document.getElementById("modalOrderId").textContent = `#${order.id}`;
    document.getElementById("modalOrderTime").textContent = formatDateTime(order.orderTime);
    const statusElement = document.getElementById("modalOrderStatus");
    statusElement.textContent = statusLabel(order.status);
    statusElement.className = "badge bg-secondary";
    document.getElementById("modalOrderType").textContent = ({ DELIVERY: "Giao hàng", DINE_IN: "Tại bàn", RESERVATION: "Đặt bàn trước" })[order.orderType] || "Chưa có thông tin";
    document.getElementById("modalOrderNote").textContent = order.note || "Không có";

    let addressInfo = "Không có thông tin";
    if (order.orderType === "DELIVERY") addressInfo = order.deliveryAddress || "Chưa ghi rõ địa chỉ";
    else if (["DINE_IN", "RESERVATION"].includes(order.orderType)) addressInfo = order.diningTable?.name ? `Bàn: ${order.diningTable.name}` : "Chưa có thông tin bàn";
    document.getElementById("modalOrderAddress").textContent = addressInfo;
    document.getElementById("modalOrderDriver").textContent = order.driver?.fullName || order.driver?.username || "Chưa phân công";

    const tbody = document.getElementById("modalOrderItems");
    const details = Array.isArray(order.orderDetails) ? order.orderDetails : [];
    if (details.length) {
        tbody.innerHTML = details.map((detail) => {
            const quantity = Number(detail?.quantity);
            const price = Number(detail?.price);
            const safeQuantity = Number.isFinite(quantity) ? quantity : 0;
            const safePrice = Number.isFinite(price) ? price : 0;
            return `<tr><td>${escapeHtml(detail?.product?.name || "Món đã xóa")}</td>
                <td class="text-center">${safeQuantity}</td><td class="text-end">${escapeHtml(formatMoney(safePrice))}</td>
                <td class="text-end fw-bold">${escapeHtml(formatMoney(safePrice * safeQuantity))}</td></tr>`;
        }).join("");
    } else {
        tbody.innerHTML = `<tr><td colspan="4" class="text-center text-muted py-3">Đơn hàng chưa có thông tin món.</td></tr>`;
    }
    document.getElementById("modalOrderTotal").textContent = formatMoney(order.totalPrice);
    orderDetailModal.show();
}

function connectWebSocket() {
    if (stompClient || typeof SockJS === "undefined" || typeof Stomp === "undefined") return;
    const token = getToken();
    if (!token) return;
    try {
        const socket = new SockJS("/ws");
        stompClient = Stomp.over(socket);
        stompClient.debug = null;
        stompClient.reconnect_delay = 5000;
        stompClient.connect({ Authorization: `Bearer ${token}` }, () => {
            stompClient.subscribe("/topic/orders", (message) => {
                if (message.body === "REFRESH") loadMyOrders();
            });
        }, () => {
            // SockJS/STOMP sẽ tự kết nối lại; trang vẫn hoạt động qua API.
        });
    } catch (error) {
        stompClient = null;
    }
}

(async function init() {
    const currentUser = requireAuth(["CUSTOMER"]);
    if (!currentUser) return;
    orderDetailModal = bootstrap.Modal.getOrCreateInstance(document.getElementById("orderDetailModal"));
    document.getElementById("currentUserLabel").textContent = `Xin chào, ${currentUser.username || ""}`;
    document.getElementById("logoutBtn").addEventListener("click", logout);
    document.getElementById("orderStatusFilter").addEventListener("change", renderOrders);
    await loadMyOrders();
    connectWebSocket();
    setInterval(loadMyOrders, 60000); // làm mới để nút Hủy tự khóa khi quá hạn 1 giờ
})();
