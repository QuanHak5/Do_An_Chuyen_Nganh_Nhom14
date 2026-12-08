let myOrdersData = [];
let activeOrderFilter = "ALL";

const STATUS_META = {
    PENDING: { label: "Mới đặt", badgeClass: "text-bg-warning" },
    COOKING: { label: "Đang nấu", badgeClass: "text-bg-info" },
    SERVED: { label: "Đã lên món", badgeClass: "text-bg-primary" },
    PAID: { label: "Đã thanh toán", badgeClass: "text-bg-primary" },
    DELIVERING: { label: "Đang giao", badgeClass: "text-bg-warning" },
    DELIVERED: { label: "Đã giao", badgeClass: "text-bg-success" },
    CANCELLED: { label: "Đã hủy", badgeClass: "text-bg-danger" },
};

function renderDeliveryStepper(order) {
    if (order.orderType !== "DELIVERY" || order.status === "CANCELLED") return "";
    const stepMap = { PENDING: 1, PAID: 1, COOKING: 2, SERVED: 2, DELIVERING: 3, DELIVERED: 4 };
    const currentStep = stepMap[order.status] || 1;
    const steps = ["Đã đặt", "Đang làm", "Đang giao", "Hoàn tất"];
    return `
      <div class="order-stepper mb-3">
        ${steps.map((label, idx) => {
            const stepNum = idx + 1;
            const cls = stepNum < currentStep ? "is-done" : stepNum === currentStep ? "is-current" : "";
            return `<div class="order-step ${cls}"><span class="order-step-dot"></span><span class="order-step-label">${label}</span></div>`;
        }).join("")}
      </div>`;
}

function formatMoney(value) {
    return Number(value || 0).toLocaleString("vi-VN") + " đ";
}

function earnedPointsLabel(order) {
    const points = order.loyaltyPointsEarned;
    return order.paid && Number.isInteger(points) && points > 0
        ? `+${points.toLocaleString("vi-VN")} Xu đã nhận` : "";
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

  const timeLine = `<div class="small mb-2" style="color:var(--primary-dark);font-weight:600;">
      <i class="bi bi-calendar-event me-1"></i>Giờ hẹn: ${formatDateTime(order.reservationTime)}
      ${order.diningTable ? ` · ${escapeHtml(order.diningTable.name)}` : " · Chờ nhà hàng xếp bàn"}
    </div>`;

  if (canCancelReservation(order)) {
    return `${timeLine}
      <button class="btn btn-sm btn-outline-danger w-100 fw-bold mb-2" onclick="cancelMyReservation(${order.id})">
        <i class="bi bi-x-circle me-1"></i>Hủy đặt bàn
      </button>`;
  }

  return `${timeLine}
    <button class="btn btn-sm btn-outline-secondary w-100 mb-1" disabled><i class="bi bi-x-circle me-1"></i>Hủy đặt bàn</button>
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
        console.log("Đang gọi API lấy danh sách đơn hàng...");
        
        // CHÚ Ý: Đường dẫn này phải khớp chính xác với OrderController
        const response = await apiFetch("/orders/customer");
        const orders = await readList(response);

        // Sắp xếp đơn mới nhất lên đầu
        myOrdersData = orders.sort((a, b) => parseRestaurantTime(b.orderTime) - parseRestaurantTime(a.orderTime));
        renderMyOrders();

    } catch (err) {
        console.error("Lỗi mạng/Code:", err);
        container.innerHTML = `<div class="col-12 alert alert-danger">Không tải được đơn hàng: ${escapeHtml(err.message)}</div>`;
    }
}

function renderMyOrders() {
    const kpiTotal = document.getElementById("kpiTotalOrders");
    const kpiActive = document.getElementById("kpiActiveOrders");
    const kpiDone = document.getElementById("kpiDoneOrders");
    if (kpiTotal) kpiTotal.textContent = myOrdersData.length;
    if (kpiActive) {
        kpiActive.textContent = myOrdersData.filter((o) =>
            ["PENDING", "COOKING", "SERVED", "PAID", "DELIVERING"].includes(o.status)
        ).length;
    }
    if (kpiDone) {
        kpiDone.textContent = myOrdersData.filter((o) => o.status === "DELIVERED").length;
    }

    const container = document.getElementById("myOrdersList");
    const filtered = myOrdersData.filter((order) => {
        if (activeOrderFilter === "ALL") return true;
        if (activeOrderFilter === "ACTIVE") return ["PENDING", "COOKING", "SERVED", "PAID"].includes(order.status);
        if (activeOrderFilter === "DELIVERING") return order.status === "DELIVERING";
        if (activeOrderFilter === "DONE") return ["DELIVERED", "CANCELLED"].includes(order.status);
        return true;
    });

    if (filtered.length === 0) {
        container.innerHTML = `<div class="col-12"><div class="menu-empty-state">Không có đơn hàng nào trong mục này.</div></div>`;
        return;
    }

    container.innerHTML = filtered.map(order => {
        const isCompleted = order.status === 'DELIVERED' || order.status === 'CANCELLED';
        const chatBtnClass = isCompleted ? 'btn-outline-secondary' : 'btn-success text-white';
        const chatBtnText = isCompleted ? 'Xem tin nhắn' : '<i class="bi bi-chat-dots-fill me-1"></i>Chat ngay';
        const meta = STATUS_META[order.status] || { label: order.status, badgeClass: "text-bg-secondary" };
        const typeLabel = { DELIVERY: "Giao hàng", RESERVATION: "Đặt bàn", DINE_IN: "Tại bàn" }[order.orderType] || order.orderType;
        const { address, coords } = parseDeliveryAddress(order.deliveryAddress);

        return `
        <div class="col-md-6 col-lg-4">
            <div class="card order-history-card h-100">
                <div class="card-header d-flex justify-content-between align-items-center bg-white border-bottom-0 pt-3">
                    <div>
                        <span class="fw-bold fs-5 text-dark">#${order.id}</span>
                        <span class="badge bg-light text-dark border ms-1">${typeLabel}</span>
                    </div>
                    <span class="badge ${meta.badgeClass}">${meta.label}</span>
                </div>
                <div class="card-body d-flex flex-column">
                    <div class="small text-muted mb-2"><i class="bi bi-clock me-1"></i>${formatDateTime(order.orderTime)}</div>
                    ${renderDeliveryStepper(order)}
                    ${order.orderType === 'DELIVERY' ? `<div class="small text-muted mb-2 text-truncate" title="${escapeHtml(address)}"><i class="bi bi-geo-alt-fill me-1 text-danger"></i>${escapeHtml(address)} ${coords ? '<span class="text-success fw-semibold">(GPS)</span>' : ''}</div>` : ''}
                    <div class="fw-bold text-danger mb-2 fs-6" style="font-variant-numeric: tabular-nums;">Tổng: ${formatMoney(order.totalPrice)}</div>
                    ${order.voucherCode ? `<div class="small text-success mb-2"><i class="bi bi-ticket-perforated me-1"></i>Voucher ${escapeHtml(order.voucherCode)} (-${formatMoney(order.discountAmount)})</div>` : ''}
                    ${earnedPointsLabel(order) ? `<div class="small fw-semibold text-success mb-2">${earnedPointsLabel(order)}</div>` : ''}
                    ${order.paymentMethod ? `<div class="small text-muted mb-2"><i class="bi bi-credit-card me-1"></i>${escapeHtml(order.paymentMethod)}</div>` : ''}
                    ${order.orderType === "DELIVERY" ? `<div class="small mb-2 ${order.paid ? "text-success" : "text-muted"}">${order.paid ? "Đã thanh toán" : "Chưa thanh toán"}</div>` : ""}
                    ${order.orderType === "DELIVERY" && !order.paid && order.status !== "CANCELLED" && Number(order.totalPrice) > 0 && !order.paymentMethod?.startsWith("COD")
                        ? `<button type="button" class="btn btn-sm btn-outline-primary mb-2" onclick="payWithVNPay(${order.id})">Thanh toán VNPay</button>` : ""}
                    ${renderReservationBlock(order)}
                    ${receiptActions(order) ? `<div class="d-flex flex-wrap gap-2 mb-2">${receiptActions(order)}</div>` : ""}
                    <div class="d-flex gap-2 mt-auto">
                        <button class="btn btn-sm btn-outline-primary w-100 fw-bold" onclick="showOrderDetail(${order.id})">
                            Chi tiết
                        </button>
                        <a href="/chat?orderId=${order.id}&status=${order.status}" class="btn btn-sm ${chatBtnClass} w-100 fw-bold">
                            ${chatBtnText}
                        </a>
                    </div>
                </div>
            </div>
        </div>
    `}).join("");
}

// Hiển thị Modal chi tiết
function showOrderDetail(orderId) {
    const order = myOrdersData.find(o => o.id === orderId);
    if (!order) return;

    document.getElementById('modalOrderId').textContent = `#${order.id}`;
    document.getElementById('modalOrderTime').textContent = formatDateTime(order.orderTime);
    document.getElementById('modalOrderStatus').textContent = (STATUS_META[order.status]?.label) || order.status;
    document.getElementById('modalOrderType').textContent =
        { DELIVERY: 'Giao hàng', RESERVATION: 'Đặt bàn trước', DINE_IN: 'Tại bàn' }[order.orderType] || order.orderType;
    document.getElementById('modalOrderNote').textContent = order.note || 'Không có';
    
    let addressInfoHtml = "Không có thông tin";
    if (order.orderType === 'DELIVERY') {
        const parsed = parseDeliveryAddress(order.deliveryAddress);
        if (parsed.coords) {
            const gmaps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(parsed.coords)}`;
            addressInfoHtml = `${escapeHtml(parsed.address)} <a href="${gmaps}" target="_blank" rel="noopener" class="ms-1 badge text-bg-success text-decoration-none"><i class="bi bi-geo-alt-fill me-1"></i>Mở Google Maps</a>`;
        } else {
            addressInfoHtml = escapeHtml(parsed.address);
        }
    } else if (order.diningTable) {
        addressInfoHtml = `Bàn: ${escapeHtml(order.diningTable.name)}`;
    }
    document.getElementById('modalOrderAddress').innerHTML = addressInfoHtml;
    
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
    document.getElementById('modalReceiptActions').innerHTML = receiptActions(order);
    const loyalty = document.getElementById('modalOrderLoyalty');
    loyalty.textContent = earnedPointsLabel(order);
    loyalty.classList.toggle('d-none', !loyalty.textContent);

    const modalElement = document.getElementById('orderDetailModal');
    const bsModal = new bootstrap.Modal(modalElement);
    bsModal.show();
}

// Bật bộ đàm lắng nghe real-time
function connectWebSocket() {
    connectRealtime(client => {
        client.subscribe("/topic/orders", message => {
            if (message.body === "REFRESH") {
                loadMyOrders();
            }
        });
    });
}

(async function init() {
    // Chỉ cho phép khách hàng vào trang này
    const currentUser = requireAuth(["CUSTOMER"]);
    if (!currentUser) return;

    document.getElementById("currentUserLabel").textContent = `Xin chào, ${currentUser.username}`;
    document.getElementById("logoutBtn").addEventListener("click", logout);

    document.querySelectorAll("[data-order-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
            activeOrderFilter = btn.dataset.orderFilter;
            document.querySelectorAll("[data-order-filter]").forEach((b) =>
                b.classList.toggle("category-tab--active", b === btn)
            );
            renderMyOrders();
        });
    });

    await loadMyOrders();
    connectWebSocket();
    setInterval(loadMyOrders, 60000); // làm mới để nút Hủy tự khóa khi quá hạn 1 giờ
})();
