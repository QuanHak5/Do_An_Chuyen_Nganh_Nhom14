let myOrdersData = [];

function formatMoney(value) {
    return Number(value || 0).toLocaleString("vi-VN") + " đ";
}

function formatDateTime(isoString) {
    if (!isoString) return "";
    const d = parseRestaurantTime(isoString);
    return d.toLocaleString("vi-VN", {
        timeZone: RESTAURANT_TIME_ZONE,
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit"
    });
}

function escapeHtml(str) {
    if (str == null) return "";
    return String(str).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

const CANCEL_DEADLINE_MINUTES = 60; // phải khớp CUSTOMER_CANCEL_DEADLINE_MINUTES ở backend

function minutesUntil(isoString) {
  return (parseRestaurantTime(isoString).getTime() - Date.now()) / 60000;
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
      <button class="btn btn-sm btn-outline-danger w-100 fw-bold mb-2" onclick="cancelMyReservation(${order.id})">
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

// Gọi API lấy danh sách đơn của khách
async function loadMyOrders() {
    const container = document.getElementById("myOrdersList");
    try {
        
        // CHÚ Ý: Đường dẫn này phải khớp chính xác với OrderController
        const response = await apiFetch("/orders/customer");
        const orders = await readBody(response);

        if (!response.ok) {
            console.error("Lỗi từ Backend:", orders);
            container.innerHTML = `<div class="col-12 alert alert-danger">Không tải được đơn hàng (HTTP ${response.status}).</div>`;
            return;
        }


        if (!orders || orders.length === 0) {
            container.innerHTML = `<div class="col-12"><div class="bb-empty">
                <h5>Bạn chưa có đơn hàng nào.</h5>
                <p>Hãy ra trang chủ và đặt thử một món nhé!</p>
                <a href="/" class="btn btn-primary mt-2">Đặt món ngay</a>
            </div></div>`;
            return;
        }

        // Sắp xếp đơn mới nhất lên đầu
        myOrdersData = orders.sort((a, b) => new Date(b.orderTime) - new Date(a.orderTime));

        container.innerHTML = myOrdersData.map(order => {
            // Kiểm tra xem đơn đã kết thúc chưa
            const isCompleted = order.status === 'DELIVERED' || order.status === 'CANCELLED';
            const chatBtnClass = isCompleted ? 'btn-outline-secondary' : 'btn-success text-white';
            const chatBtnText = isCompleted ? 'Xem tin nhắn' : 'Nhắn tin';

            return `
            <div class="col-md-6 col-lg-4 mb-3">
                <div class="card bb-order-card h-100">
                    <div class="card-header d-flex justify-content-between align-items-center gap-2">
                        <span class="fw-bold fs-5 text-primary">#${order.id}</span>
                        <span class="badge bb-status" data-status="${order.status}">${order.status}</span>
                    </div>
                    <div class="card-body">
                        <div class="small text-muted mb-2">${formatDateTime(order.orderTime)}</div>
                        <div class="small fw-bold text-danger mb-2 fs-6">Tổng: ${formatMoney(order.totalPrice)}</div>
                        <div class="small mb-3 ${order.paid ? 'text-success' : 'text-muted'}">${order.paid ? 'Đã thanh toán' : 'Chưa thanh toán'}</div>
                        ${!order.paid && order.orderType === 'DELIVERY' && order.status !== 'CANCELLED' ? `<button class="btn btn-sm btn-warning w-100 mb-2" onclick="payWithVNPay(${order.id})">Thanh toán VNPay</button>` : ''}
                        ${renderReservationBlock(order)}
                        
                        <!-- CHIA LÀM 2 NÚT BẤM -->
                        <div class="bb-order-card-actions d-flex gap-2">
                            <button class="btn btn-sm btn-outline-primary w-100 fw-bold" onclick="showOrderDetail(${order.id})">
                                Chi tiết
                            </button>
                            <!-- Nút Chat truyền kèm trạng thái đơn hàng trên URL -->
                            <a href="/chat?orderId=${order.id}&status=${order.status}" class="btn btn-sm ${chatBtnClass} w-100 fw-bold">
                                ${chatBtnText}
                            </a>
                        </div>
                    </div>
                </div>
            </div>
        `}).join("");

    } catch (err) {
        console.error("Lỗi mạng/Code:", err);
        container.innerHTML = `<div class="col-12 alert alert-danger">Lỗi kết nối: ${escapeHtml(err.message)}</div>`;
    }
}

// Hiển thị Modal chi tiết
function showOrderDetail(orderId) {
    const order = myOrdersData.find(o => o.id === orderId);
    if (!order) return;

    document.getElementById('modalOrderId').textContent = `#${order.id}`;
    document.getElementById('modalOrderTime').textContent = formatDateTime(order.orderTime);
    document.getElementById('modalOrderStatus').textContent = order.status;
    document.getElementById('modalOrderType').textContent =
        { DELIVERY: 'Giao hàng', RESERVATION: 'Đặt bàn trước', DINE_IN: 'Tại bàn' }[order.orderType] || order.orderType;
    document.getElementById('modalOrderNote').textContent = escapeHtml(order.note || 'Không có');
    
    let addressInfo = "Không có thông tin";
    if (order.orderType === 'DELIVERY') {
        addressInfo = escapeHtml(order.deliveryAddress || 'Không ghi rõ địa chỉ');
    } else if (order.diningTable) {
        addressInfo = `Bàn: ${escapeHtml(order.diningTable.name)}`;
    }
    document.getElementById('modalOrderAddress').textContent = addressInfo;
    
    document.getElementById('modalOrderDriver').textContent = order.driver ? escapeHtml(order.driver.fullName || order.driver.username) : 'Chưa phân công';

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

// Bật bộ đàm lắng nghe real-time
function connectWebSocket() {
    connectRealtime(client => {
        client.subscribe('/topic/orders', function (message) {
            if (message.body === "REFRESH") {
                loadMyOrders(); 
            }
        });
        loadMyOrders();
    });
}

(async function init() {
    // Chỉ cho phép khách hàng vào trang này
    const currentUser = requireAuth(["CUSTOMER"]);
    if (!currentUser) return;

    document.getElementById("currentUserLabel").textContent = `Xin chào, ${currentUser.username}`;
    document.getElementById("logoutBtn").addEventListener("click", logout);

    await loadMyOrders();
    connectWebSocket();
    setInterval(loadMyOrders, 60000); // làm mới để nút Hủy tự khóa khi quá hạn 1 giờ
})();
