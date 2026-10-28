// Dữ liệu mẫu (Mock Data) giả lập API trả về từ database
const ordersData = [
    { id: 'ORD-2034', customer: 'Nguyễn Văn A', date: '28/10/2026', total: '1,250,000 đ', status: 'pending' },
    { id: 'ORD-2035', customer: 'Trần Thị Bích', date: '28/10/2026', total: '4,500,000 đ', status: 'completed' },
    { id: 'ORD-2036', customer: 'Lê Hoàng Phong', date: '27/10/2026', total: '850,000 đ', status: 'cancelled' },
    { id: 'ORD-2037', customer: 'Phạm Minh Tâm', date: '26/10/2026', total: '3,200,000 đ', status: 'completed' },
    { id: 'ORD-2038', customer: 'Công ty TNHH ABC', date: '25/10/2026', total: '12,000,000 đ', status: 'pending' }
];

// Hàm format giao diện trạng thái (Badge)
function getStatusBadge(status) {
    switch (status) {
        case 'pending': 
            return '<span class="badge pending">Đang xử lý</span>';
        case 'completed': 
            return '<span class="badge completed">Hoàn thành</span>';
        case 'cancelled': 
            return '<span class="badge cancelled">Đã hủy</span>';
        default: 
            return '<span class="badge">Không xác định</span>';
    }
}

// Hàm render dữ liệu ra bảng HTML
function renderTable(data) {
    const tbody = document.getElementById('ordersTableBody');
    tbody.innerHTML = ''; // Xóa sạch dữ liệu cũ trước khi render lại

    if (data.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 30px;">Không tìm thấy đơn hàng nào phù hợp.</td></tr>';
        return;
    }

    data.forEach(order => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${order.id}</strong></td>
            <td>${order.customer}</td>
            <td>${order.date}</td>
            <td><strong>${order.total}</strong></td>
            <td>${getStatusBadge(order.status)}</td>
            <td>
                <button class="btn btn-view" onclick="viewOrderDetails('${order.id}')">Chi tiết</button>
                <button class="btn btn-action" onclick="editOrder('${order.id}')">Sửa</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// Hàm xử lý tìm kiếm (Live Search)
function handleSearch(event) {
    const keyword = event.target.value.toLowerCase().trim();
    
    // Lọc dữ liệu theo Mã Đơn hoặc Tên Khách hàng
    const filteredData = ordersData.filter(order => 
        order.id.toLowerCase().includes(keyword) || 
        order.customer.toLowerCase().includes(keyword)
    );
    
    // Render lại bảng với dữ liệu đã lọc
    renderTable(filteredData);
}

// Các hàm mô phỏng thao tác khi click nút
function viewOrderDetails(id) {
    console.log(`Đang lấy dữ liệu chi tiết cho đơn hàng: ${id}`);
    alert(`Mở popup chi tiết đơn hàng ${id}`);
}

function editOrder(id) {
    console.log(`Chỉnh sửa đơn hàng: ${id}`);
}

// Gắn sự kiện khi cấu trúc DOM đã tải xong
document.addEventListener('DOMContentLoaded', () => {
    // 1. Đổ dữ liệu vào bảng lần đầu tiên
    renderTable(ordersData);

    // 2. Lắng nghe sự kiện gõ phím trên ô tìm kiếm
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.addEventListener('input', handleSearch);
    }
});