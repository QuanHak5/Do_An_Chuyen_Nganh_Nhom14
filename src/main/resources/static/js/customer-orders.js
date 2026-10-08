let myOrdersData = [];

function formatMoney(value) {
    return Number(value || 0).toLocaleString("vi-VN") + " đ";
}

function formatDateTime(isoString) {
    if (!isoString) return "";
    const d = new Date(isoString);
    return d.toLocaleString("vi-VN", {
        day: "2-digit", month: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit"
    });
}

function escapeHtml(str) {
    if (str == null) return "";
    return String(str).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

// Gọi API lấy danh sách đơn của khách
async function loadMyOrders() {
    const container = document.getElementById("myOrdersList");
    try {
        console.log("Đang gọi API lấy danh sách đơn hàng...");
        
        // CHÚ Ý: Đường dẫn này phải khớp chính xác với OrderController
        const response = await apiFetch("/orders/customer");
        const orders = await readBody(response);

        if (!response.ok) {
            console.error("Lỗi từ Backend:", orders);
            container.innerHTML = `<div class="col-12 alert alert-danger">Lỗi Backend: ${typeof orders === 'string' ? orders : 'Không xác định'}</div>`;
            return;
        }

        console.log("Dữ liệu nhận được:", orders);

        if (!orders || orders.length === 0) {
            container.innerHTML = `<div class="col-12 text-center text-muted py-5">
                <h5>Bạn chưa có đơn hàng nào.</h5>
                <p>Hãy ra trang chủ và đặt thử một món nhé!</p>
                <a href="/" class="btn btn-primary mt-2">Đặt món ngay</a>
            </div>`;
            return;
        }

        // Sắp xếp đơn mới nhất lên đầu
        myOrdersData = orders.sort((a, b) => new Date(b.orderTime) - new Date(a.orderTime));

        container.innerHTML = myOrdersData.map(order => {
            // Kiểm tra xem đơn đã kết thúc chưa
            const isCompleted = order.status === 'DELIVERED' || order.status === 'CANCELLED';
            const chatBtnClass = isCompleted ? 'btn-outline-secondary' : 'btn-success text-white';
            const chatBtnText = isCompleted ? 'Xem tin nhắn' : '💬 Chat ngay';

            return `
            <div class="col-md-6 col-lg-4 mb-3">
                <div class="card shadow-sm h-100 border-0" style="box-shadow: 0 4px 6px rgba(0,0,0,0.1) !important;">
                    <div class="card-header d-flex justify-content-between align-items-center bg-white border-bottom-0 pt-3">
                        <span class="fw-bold fs-5 text-primary">#${order.id}</span>
                        <span class="badge bg-secondary fs-6">${order.status}</span>
                    </div>
                    <div class="card-body">
                        <div class="small text-muted mb-2">🕒 ${formatDateTime(order.orderTime)}</div>
                        <div class="small fw-bold text-danger mb-3 fs-6">Tổng: ${formatMoney(order.totalPrice)}</div>
                        
                        <!-- CHIA LÀM 2 NÚT BẤM -->
                        <div class="d-flex gap-2">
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
        container.innerHTML = `<div class="col-12 alert alert-danger">Lỗi kết nối: ${err.message}</div>`;
    }
}

// Hiển thị Modal chi tiết
function showOrderDetail(orderId) {
    const order = myOrdersData.find(o => o.id === orderId);
    if (!order) return;

    document.getElementById('modalOrderId').textContent = `#${order.id}`;
    document.getElementById('modalOrderTime').textContent = formatDateTime(order.orderTime);
    document.getElementById('modalOrderStatus').textContent = order.status;
    document.getElementById('modalOrderType').textContent = order.orderType === 'DELIVERY' ? 'Giao hàng' : 'Tại bàn';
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
let stompClient = null;
function connectWebSocket() {
    const socket = new SockJS('/ws');
    stompClient = Stomp.over(socket);
    stompClient.debug = null; 
    const token = localStorage.getItem("restaurant_token"); 

    stompClient.connect({ 'Authorization': 'Bearer ' + token }, function () {
        stompClient.subscribe('/topic/orders', function (message) {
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

    await loadMyOrders();
    connectWebSocket(); 
})();