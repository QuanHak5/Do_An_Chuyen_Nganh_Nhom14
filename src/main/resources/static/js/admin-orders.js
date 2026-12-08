/**
 * admin-orders.js
 * Logic hiển thị và phân trang toàn bộ đơn hàng cho màn hình Quản trị.
 */

let currentPage = 0;
const pageSize = 10;
let totalPages = 0;
let currentOrders = []; // MỚI: Cần mảng này để lưu dữ liệu đang hiển thị, phục vụ cho nút Chi tiết

// Các trạng thái đơn hàng để hiển thị trên Dropdown
const STATUS_OPTIONS = [
    { value: "PENDING", label: "Mới đặt" },
    { value: "COOKING", label: "Đang nấu" },
    { value: "SERVED", label: "Đã lên món" },
    { value: "DELIVERING", label: "Đang giao" },
    { value: "DELIVERED", label: "Đã giao" },
    { value: "PAID", label: "Đã thanh toán" },
    { value: "CANCELLED", label: "Đã hủy" }
];

// Định dạng tiền tệ
function formatMoney(value) {
    return Number(value || 0).toLocaleString("vi-VN") + " đ";
}

// Định dạng ngày tháng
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

function allowedStatuses(order) {
    const allowed = [order.status];
    if (order.orderType !== "RESERVATION") {
        if (order.status === "PENDING") allowed.push("COOKING");
        if (order.status === "COOKING") allowed.push("SERVED");
        if (!order.paid && order.status !== "CANCELLED" && Number(order.totalPrice) > 0) allowed.push("PAID");
    }
    if (!order.paid && ["PENDING", "COOKING", "SERVED"].includes(order.status)) allowed.push("CANCELLED");
    return STATUS_OPTIONS.filter(option => allowed.includes(option.value));
}

// Tải danh sách đơn hàng có phân trang
async function loadOrders(page = 0) {
    const tbody = document.getElementById("ordersTableBody");
    const search = document.getElementById("searchInput");
    search.disabled = true;
    tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-4">Đang tải dữ liệu...</td></tr>`;

    try {
        const response = await apiFetch(`/admin/orders?page=${page}&size=${pageSize}&sort=orderTime,desc`);
        const pageData = await readBody(response);

        if (!response.ok) {
            tbody.innerHTML = `<tr><td colspan="7" class="text-center text-danger py-4">Không tải được đơn hàng (HTTP ${response.status}).</td></tr>`;
            return;
        }

        currentPage = pageData.number;
        totalPages = pageData.totalPages;
        currentOrders = pageData.content; // Lưu lại để dùng cho Modal

        renderFilteredOrders();
        renderPagination();
        search.disabled = false;
    } catch (err) {
        tbody.innerHTML = `<tr><td colspan="7" class="text-center text-danger py-4">Lỗi kết nối: ${escapeHtml(err.message)}</td></tr>`;
    }
}

function renderFilteredOrders() {
    const keyword = document.getElementById("searchInput").value.trim().toLocaleLowerCase("vi-VN");
    const matches = currentOrders.filter(order =>
        [order.id, order.customerName, order.diningTable?.name].some(value =>
            String(value ?? "").toLocaleLowerCase("vi-VN").includes(keyword)));
    renderTable(matches, keyword);
}

// Render dữ liệu ra bảng
function renderTable(orders, keyword = "") {
    const tbody = document.getElementById("ordersTableBody");

    if (!orders || orders.length === 0) {
        const message = keyword ? "Trang này không có đơn phù hợp." : "Chưa có đơn hàng nào.";
        tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-4">${message}</td></tr>`;
        return;
    }

    tbody.innerHTML = orders.map(order => {
        const typeBadge = order.orderType === "DELIVERY" 
            ? `<span class="badge bg-info text-dark">Giao hàng</span>` 
            : `<span class="badge bg-secondary">${order.orderType === "RESERVATION" ? "Đặt bàn" : "Tại bàn"}</span>`;
            
        const customerInfo = order.orderType === "DELIVERY"
            ? `${escapeHtml(order.customerName || "Khách vô danh")}<br><small class="text-muted">${escapeHtml(order.customerPhone || "")}</small>`
            : `${escapeHtml(order.diningTable?.name || "Bàn trống")}`;

        return `
        <tr>
            <td class="fw-bold">#${order.id}</td>
            <td>${formatDateTime(order.orderTime)}</td>
            <td>${typeBadge}</td>
            <td>${customerInfo}</td>
            <td class="fw-semibold text-danger">${formatMoney(order.totalPrice)}</td>
            <td>
                <select class="form-select form-select-sm status-select" data-order-id="${order.id}">
                    ${allowedStatuses(order).map(opt => `<option value="${opt.value}" ${order.status === opt.value ? "selected" : ""}>${opt.label}</option>`).join("")}
                </select>
                <small class="${order.paid ? "text-success" : "text-muted"}">${order.paid ? "Đã thanh toán" : "Chưa thanh toán"}</small>
            </td>
            <td class="text-end">
                <button class="btn btn-outline-info btn-sm" onclick="showOrderDetail(${order.id})">Chi tiết</button>
                <a href="/chat?orderId=${order.id}" target="_blank" class="btn btn-outline-secondary btn-sm">Chat</a>
            </td>
        </tr>`;
    }).join("");

    // Bắt sự kiện khi đổi trạng thái đơn
    document.querySelectorAll(".status-select").forEach(select => {
        select.addEventListener("change", async (e) => {
            const orderId = e.target.dataset.orderId;
            const newStatus = e.target.value;
            await updateOrderStatus(orderId, newStatus);
        });
    });
}

// Hiển thị Modal Chi tiết đơn hàng
function showOrderDetail(orderId) {
    const order = currentOrders.find(o => o.id === orderId);
    if (!order) return;

    document.getElementById('modalOrderId').textContent = `#${order.id}`;
    document.getElementById('modalOrderStatus').textContent = order.status;
    const typeLabels = { DELIVERY: "Giao hàng", DINE_IN: "Tại bàn", RESERVATION: "Đặt bàn" };
    document.getElementById('modalOrderType').textContent = typeLabels[order.orderType] ?? order.orderType;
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
    if (order.orderType === "RESERVATION") {
        const table = order.diningTable ? `Bàn: ${order.diningTable.name}` : "Chưa xếp bàn";
        addressInfo = `${table} · Giờ hẹn: ${formatDateTime(order.reservationTime) || "Chưa rõ"}`;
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
    document.getElementById('modalReceiptActions').innerHTML = receiptActions(order);

    // Bật Modal
    const modalElement = document.getElementById('orderDetailModal');
    let bsModal = bootstrap.Modal.getInstance(modalElement);
    if (!bsModal) {
        bsModal = new bootstrap.Modal(modalElement);
    }
    bsModal.show();
}

// Cập nhật trạng thái qua API
async function updateOrderStatus(orderId, status) {
    try {
        let path = `/admin/orders/${orderId}/status?status=${status}`;
        if (status === "PAID") {
            const order = currentOrders.find(item => item.id === Number(orderId));
            if (!order || !confirm(`Xác nhận đã thu đủ ${formatMoney(order.totalPrice)} cho đơn #${orderId}?`)) {
                await loadOrders(currentPage);
                return;
            }
            path = `/orders/${orderId}/pay-cash?expectedTotal=${encodeURIComponent(order.totalPrice)}`;
        }
        const response = await apiFetch(path, { method: "PUT" });
        if (!response.ok) {
            if (response.status === 409 && status === "PAID") {
                alert("Tổng tiền đã thay đổi. Hãy kiểm tra đơn trước khi thu tiền.");
                await loadOrders(currentPage);
                return;
            }
            const error = await readBody(response);
            alert("Cập nhật thất bại: " + (typeof error === "string" ? error : "Lỗi không xác định"));
            await loadOrders(currentPage); // reload lại dữ liệu cũ nếu lỗi
            return;
        }
        await loadOrders(currentPage);
    } catch (err) {
        alert("Lỗi kết nối: " + err.message);
        await loadOrders(currentPage);
    }
}

// Render thanh phân trang
function renderPagination() {
    const pagination = document.getElementById("pagination");
    if (totalPages <= 1) {
        pagination.innerHTML = "";
        return;
    }

    let html = `
        <li class="page-item ${currentPage === 0 ? "disabled" : ""}">
            <button class="page-link" onclick="loadOrders(${currentPage - 1})">Trước</button>
        </li>
    `;

    for (let i = 0; i < totalPages; i++) {
        html += `
            <li class="page-item ${i === currentPage ? "active" : ""}">
                <button class="page-link" onclick="loadOrders(${i})">${i + 1}</button>
            </li>
        `;
    }

    html += `
        <li class="page-item ${currentPage === totalPages - 1 ? "disabled" : ""}">
            <button class="page-link" onclick="loadOrders(${currentPage + 1})">Sau</button>
        </li>
    `;

    pagination.innerHTML = html;
}

// Khởi chạy
(async function init() {
    const currentUser = requireAuth(["ADMIN", "STAFF"]);
    if (!currentUser) return;

    document.getElementById("currentUserLabel").textContent = `${currentUser.username} (${currentUser.role})`;
    document.getElementById("logoutBtn").addEventListener("click", logout);
    document.getElementById("refreshBtn").addEventListener("click", () => loadOrders(currentPage));
    document.getElementById("searchInput").addEventListener("input", renderFilteredOrders);

    await loadOrders(0);
})();
