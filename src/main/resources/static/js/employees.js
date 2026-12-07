// Phải khớp đúng enum Role bên Backend (accounts.role)
const VALID_ROLES = ["ADMIN", "STAFF", "CUSTOMER", "DRIVER"];
let accounts = [];

function escapeHtml(str) {
  if (str == null) return "";
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function roleBadgeClass(role) {
  switch (role) {
    case "ADMIN": return "text-bg-danger";
    case "STAFF": return "text-bg-primary";
    case "DRIVER": return "text-bg-warning";
    default: return "text-bg-secondary"; // CUSTOMER
  }
}

// ========================================
// TẢI DANH SÁCH TÀI KHOẢN - GET /api/accounts
// ========================================
async function loadAccounts() {
  const tbody = document.getElementById("employeesTableBody");
  const search = document.getElementById("searchEmpInput");
  try {
    const response = await apiFetch("/accounts");
    const data = await readBody(response);
    if (!response.ok || !Array.isArray(data)) throw new Error("Máy chủ không trả về danh sách tài khoản.");
    accounts = data;
    renderAccounts();
    search.disabled = false;
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-danger text-center py-3">Không tải được dữ liệu: ${escapeHtml(err.message)}</td></tr>`;
  }
}

function renderAccounts() {
  const tbody = document.getElementById("employeesTableBody");
  const keyword = document.getElementById("searchEmpInput").value.trim().toLocaleLowerCase("vi-VN");
  const results = accounts.filter(account =>
    [account.username, account.fullName, account.phoneNumber].some(value =>
      (value ?? "").toLocaleLowerCase("vi-VN").includes(keyword)));
  if (!results.length) {
    const message = keyword ? "Không tìm thấy tài khoản phù hợp." : "Chưa có tài khoản nào.";
    tbody.innerHTML = `<tr><td colspan="5" class="text-center text-muted py-3">${message}</td></tr>`;
    return;
  }
  tbody.innerHTML = results
      .map(
        (acc) => `
        <tr>
          <td>${escapeHtml(acc.username)}</td>
          <td>${escapeHtml(acc.fullName || "-")}</td>
          <td>${escapeHtml(acc.phoneNumber || "-")}</td>
          <td><span class="badge ${roleBadgeClass(acc.role)}">${escapeHtml(acc.role)}</span></td>
          <td class="text-end">
            <button
              type="button"
              class="btn btn-sm btn-outline-secondary btn-change-role"
              data-id="${acc.id}"
              data-username="${escapeHtml(acc.username)}"
              data-role="${escapeHtml(acc.role)}"
            >
              Đổi quyền
            </button>
          </td>
        </tr>`
      )
      .join("");

    // Gắn sự kiện cho từng nút vừa render (dùng data-* thay vì onclick inline
    // để tránh vỡ chuỗi khi username có ký tự đặc biệt)
    document.querySelectorAll(".btn-change-role").forEach((btn) => {
      btn.addEventListener("click", () => {
        changeRole(Number(btn.dataset.id), btn.dataset.username, btn.dataset.role);
      });
    });
}

// ========================================
// ĐỔI QUYỀN - dùng prompt() theo đúng yêu cầu
// PUT /api/accounts/{id}/role?newRole=... (query param, không phải JSON body)
// ========================================
async function changeRole(id, username, currentRole) {
  const input = prompt(
    `Nhập quyền mới cho "${username}" (hiện tại: ${currentRole})\nGiá trị hợp lệ: ${VALID_ROLES.join(", ")}`,
    currentRole
  );

  if (input === null) return; // người dùng bấm Huỷ

  const newRole = input.trim().toUpperCase();

  if (!VALID_ROLES.includes(newRole)) {
    alert(`Giá trị không hợp lệ. Chỉ chấp nhận: ${VALID_ROLES.join(", ")}`);
    return;
  }

  if (newRole === currentRole) return; // không đổi gì thì thôi

  // ADMIN là quyền cao nhất hệ thống - xác nhận thêm 1 lần cho chắc chắn
  if (newRole === "ADMIN" && !confirm(`Xác nhận cấp quyền ADMIN cho "${username}"?`)) {
    return;
  }

  try {
    const response = await apiFetch(`/accounts/${id}/role?newRole=${newRole}`, {
      method: "PUT",
    });
    const body = await readBody(response);

    if (!response.ok) {
      alert(typeof body === "string" ? body : "Đổi quyền thất bại.");
      return;
    }

    alert(`Đã đổi quyền "${username}" sang ${newRole}.`);
    window.location.reload();
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  }
}

// ========================================
// KHỞI ĐỘNG TRANG - chỉ ADMIN được vào
// ========================================
const currentUser = requireAuth(["ADMIN"]);
if (currentUser) {
  document.getElementById("currentUserLabel").textContent = `${currentUser.username} (ADMIN)`;
  document.getElementById("logoutBtn").addEventListener("click", logout);
  document.getElementById("searchEmpInput").addEventListener("input", renderAccounts);
  loadAccounts();
}
