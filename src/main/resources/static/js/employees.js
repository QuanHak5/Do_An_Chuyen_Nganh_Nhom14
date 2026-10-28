// Dữ liệu mẫu ban đầu
let employeesData = [
    { id: 'NV-001', name: 'Trần Đại Nghĩa', role: 'Quản lý', phone: '0987654321', status: 'Đang làm việc' },
    { id: 'TX-002', name: 'Lê Văn Luyện', role: 'Tài xế giao hàng', phone: '0912345678', status: 'Đang làm việc' },
    { id: 'NK-003', name: 'Phạm Thị Mai', role: 'Nhân viên kho', phone: '0909090909', status: 'Nghỉ phép' }
];

// Biến lưu trữ cờ xác định trạng thái form (Thêm mới hay Sửa)
let isEditMode = false;

// Hàm Render Bảng
function renderEmpTable(data) {
    const tbody = document.getElementById('employeesTableBody');
    tbody.innerHTML = ''; 

    data.forEach(emp => {
        // Tùy chỉnh màu sắc badge theo trạng thái
        const statusColor = emp.status === 'Đang làm việc' ? '#50cd89' : '#ffa800';
        const statusBg = emp.status === 'Đang làm việc' ? '#e8fff3' : '#fff4de';

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${emp.id}</strong></td>
            <td>${emp.name}</td>
            <td>${emp.role}</td>
            <td>${emp.phone}</td>
            <td><span style="background:${statusBg}; color:${statusColor}; padding:4px 8px; border-radius:4px; font-size:0.8rem; font-weight:600;">${emp.status}</span></td>
            <td>
                <button class="btn btn-edit" onclick="editEmployee('${emp.id}')">Sửa</button>
                <button class="btn btn-delete" onclick="deleteEmployee('${emp.id}')">Xóa</button>
            </td>
        `;
        tbody.appendChild(tr);
    });
}

// Xử lý Tìm kiếm
document.getElementById('searchEmpInput').addEventListener('input', function(e) {
    const keyword = e.target.value.toLowerCase().trim();
    const filtered = employeesData.filter(emp => 
        emp.name.toLowerCase().includes(keyword) || emp.id.toLowerCase().includes(keyword)
    );
    renderEmpTable(filtered);
});

// Hàm Mở Modal (Cho cả Thêm và Sửa)
function openModal() {
    document.getElementById('empModal').style.display = 'flex';
}

function closeModal() {
    document.getElementById('empModal').style.display = 'none';
    clearForm(); // Reset form khi đóng
}

// Xóa trắng Form
function clearForm() {
    document.getElementById('empId').value = '';
    document.getElementById('empName').value = '';
    document.getElementById('empPhone').value = '';
    document.getElementById('empRole').value = 'Nhân viên kho';
    document.getElementById('empStatus').value = 'Đang làm việc';
    document.getElementById('modalTitle').innerText = 'Thêm Nhân Sự Mới';
    isEditMode = false;
}

// Hàm Xử lý Lưu (Thêm mới hoặc Cập nhật)
function saveEmployee() {
    const idField = document.getElementById('empId').value;
    const name = document.getElementById('empName').value;
    const role = document.getElementById('empRole').value;
    const phone = document.getElementById('empPhone').value;
    const status = document.getElementById('empStatus').value;

    if (!name || !phone) {
        alert("Vui lòng nhập đủ tên và số điện thoại!");
        return;
    }

    if (isEditMode) {
        // Cập nhật nhân viên cũ
        const index = employeesData.findIndex(emp => emp.id === idField);
        if (index !== -1) {
            employeesData[index] = { id: idField, name, role, phone, status };
        }
    } else {
        // Thêm nhân viên mới (Tự động sinh ID)
        const prefix = role === 'Tài xế giao hàng' ? 'TX' : (role === 'Quản lý' ? 'QL' : 'NV');
        const newId = `${prefix}-${Math.floor(Math.random() * 1000).toString().padStart(3, '0')}`;
        employeesData.push({ id: newId, name, role, phone, status });
    }

    closeModal();
    renderEmpTable(employeesData);
}

// Hàm Sửa (Đổ dữ liệu lên form)
function editEmployee(id) {
    const emp = employeesData.find(e => e.id === id);
    if (emp) {
        document.getElementById('empId').value = emp.id;
        document.getElementById('empName').value = emp.name;
        document.getElementById('empRole').value = emp.role;
        document.getElementById('empPhone').value = emp.phone;
        document.getElementById('empStatus').value = emp.status;
        
        document.getElementById('modalTitle').innerText = `Chỉnh sửa: ${emp.name}`;
        isEditMode = true;
        openModal();
    }
}

// Hàm Xóa
function deleteEmployee(id) {
    if (confirm(`Bạn có chắc chắn muốn xóa nhân viên ${id} không?`)) {
        employeesData = employeesData.filter(emp => emp.id !== id);
        renderEmpTable(employeesData);
    }
}

// Khởi tạo bảng khi load xong
document.addEventListener('DOMContentLoaded', () => {
    renderEmpTable(employeesData);
});