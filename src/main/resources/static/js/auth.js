/**
 * auth.js
 * File JS dùng chung cho toàn bộ Frontend (mọi Phase đều import file này).
 * Nhiệm vụ: cấu hình API, lưu/đọc JWT trong localStorage, bảo vệ trang (route guard),
 * và cung cấp hàm apiFetch() để gọi API có tự động gắn header Authorization.
 */

// ========================================
// CẤU HÌNH CHUNG
// ========================================
const CONFIG = {
  // ĐÃ ĐỔI: trước đây phải ghi đủ "http://localhost:8081/api" vì Frontend (port 3000)
  // và Backend (port 8081) là 2 origin khác nhau -> bắt buộc qua CORS.
  // Giờ Thymeleaf phục vụ HTML NGAY TRÊN Spring Boot, cùng origin với API, nên chỉ
  // cần đường dẫn tương đối "/api" - hoạt động đúng ở mọi port/host, kể cả khi deploy.
  API_BASE_URL: "/api",
};

const TOKEN_KEY = "restaurant_token";

// ========================================
// LƯU / ĐỌC TOKEN
// ========================================
function saveToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

function isLoggedIn() {
  return !!getToken();
}

/**
 * Giải mã phần payload của JWT để đọc "sub" (username) và "role".
 * LƯU Ý: đây chỉ là đọc dữ liệu để hiển thị UI, KHÔNG xác thực chữ ký.
 * Việc xác thực chữ ký luôn do Backend (JwtUtil.validateToken) đảm nhiệm.
 * Frontend không được và không thể tự cấp quyền bằng cách sửa token này.
 */
function decodeToken(token) {
  try {
    const payloadBase64 = token.split(".")[1];
    const normalized = payloadBase64.replace(/-/g, "+").replace(/_/g, "/");
    const payloadJson = decodeURIComponent(
      atob(normalized)
        .split("")
        .map((c) => "%" + c.charCodeAt(0).toString(16).padStart(2, "0"))
        .join("")
    );
    return JSON.parse(payloadJson);
  } catch (err) {
    return null;
  }
}

function getCurrentUser() {
  const token = getToken();
  if (!token) return null;
  const payload = decodeToken(token);
  if (!payload) return null;
  return {
    username: payload.sub,
    role: payload.role,
    expiresAt: payload.exp ? payload.exp * 1000 : null,
  };
}

function isTokenExpired() {
  const user = getCurrentUser();
  if (!user || !user.expiresAt) return true;
  return Date.now() >= user.expiresAt;
}

function logout() {
  clearToken();
  window.location.href = "/login";
}

// ========================================
// BẢO VỆ TRANG (Route Guard)
// Gọi ở đầu mỗi trang cần đăng nhập, ví dụ:
//   const currentUser = requireAuth(["ADMIN", "STAFF"]);
// Truyền mảng rỗng [] nếu chỉ cần đăng nhập, không giới hạn role cụ thể.
// ========================================
function requireAuth(allowedRoles = []) {
  if (!isLoggedIn() || isTokenExpired()) {
    clearToken();
    window.location.href = "/login";
    return null;
  }
  const user = getCurrentUser();
  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    alert("Tài khoản của bạn không có quyền truy cập trang này.");
    window.location.href = "/login";
    return null;
  }
  return user;
}

// ========================================
// GỌI API: tự động gắn header Authorization, tự đá về login khi 401/403
// path: ví dụ "/orders" (sẽ tự nối với API_BASE_URL)
// ========================================
async function apiFetch(path, options = {}) {
  const token = getToken();
  const headers = {
    ...(options.body ? { "Content-Type": "application/json" } : {}),
    ...(options.headers || {}),
  };
  if (token) {
    headers["Authorization"] = "Bearer " + token;
  }

  const response = await fetch(CONFIG.API_BASE_URL + path, {
    ...options,
    headers,
  });

  if (response.status === 401 || response.status === 403) {
    clearToken();
    window.location.href = "/login";
    throw new Error("Phiên đăng nhập đã hết hạn hoặc bạn không có quyền truy cập.");
  }

  return response;
}

/**
 * Đọc body của response an toàn cho cả 2 kiểu Backend đang trả về:
 * - Có lúc là JSON (ví dụ Account object khi register thành công)
 * - Có lúc là text thuần (ví dụ token khi login thành công, hoặc message lỗi)
 * Luôn đọc bằng response.text() trước, sau đó thử parse JSON, nếu lỗi thì giữ nguyên text.
 */
async function readBody(response) {
  const raw = await response.text();
  try {
    return JSON.parse(raw);
  } catch (err) {
    return raw;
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

    window.location.href = paymentUrl; // chuyển hẳn trình duyệt sang VNPay
  } catch (err) {
    alert("Lỗi kết nối: " + err.message);
  }
}

// Điều hướng sau khi đăng nhập thành công, theo route Spring Boot (ViewController).
// ĐÃ CẬP NHẬT: trước đây (Phase 1) tạm trỏ hết về "dashboard.html" vì các trang
// đích chưa tồn tại. Giờ đủ 5 Phase, trỏ thẳng về đúng trang chức năng của từng role.
function redirectByRole(role) {
  switch (role) {
    case "ADMIN":
    case "STAFF":
      window.location.href = "/pos";
      break;
    case "DRIVER":
      window.location.href = "/driver";
      break;
    case "CUSTOMER":
    default:
      window.location.href = "/";
      break;
  }
}

