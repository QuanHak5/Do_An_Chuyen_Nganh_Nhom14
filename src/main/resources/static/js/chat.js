/**
 * chat.js - logic cho chat.html
 * Yêu cầu đã load trước: js/auth.js, SockJS, stomp.js (xem chat.html).
 *
 * "Phòng chat" được xác định theo orderId trên URL (?orderId=5) - khớp đúng
 * "/topic/order.{orderId}" mà Backend (ChatController) dùng để broadcast.
 * Trang này dùng chung cho cả CUSTOMER lẫn ADMIN/STAFF - ai có JWT hợp lệ và
 * biết orderId đều vào chat được (giới hạn đã nêu ở phần Backend).
 */

const CHAT_ORDER_ID = new URLSearchParams(window.location.search).get("orderId");

let stompClient = null;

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
  try {
    return new Date(isoString).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  } catch (err) {
    return "";
  }
}

function setStatus(text, badgeClass) {
  const el = document.getElementById("chatStatus");
  el.textContent = text;
  el.className = "badge " + badgeClass;
}

// ========================================
// RENDER 1 TIN NHẮN LÊN VÙNG HIỂN THỊ
// ========================================
function appendMessage(chatMessage) {
  const container = document.getElementById("chatMessages");
  const myUsername = getCurrentUser()?.username; // từ auth.js - giải mã payload JWT hiện tại
  const isMine = chatMessage.senderUsername === myUsername;

  const bubble = document.createElement("div");
  bubble.className = "chat-bubble " + (isMine ? "chat-bubble--mine" : "chat-bubble--theirs");
  bubble.innerHTML = `
    <div class="chat-bubble-sender">
      ${escapeHtml(chatMessage.senderUsername)} (${escapeHtml(chatMessage.senderRole)})
      <span class="chat-bubble-time">${formatTime(chatMessage.sentAt)}</span>
    </div>
    <div class="chat-bubble-content">${escapeHtml(chatMessage.content)}</div>
  `;
  container.appendChild(bubble);
  container.scrollTop = container.scrollHeight; // tự cuộn xuống tin mới nhất
}

// ========================================
// KẾT NỐI WEBSOCKET (STOMP qua SockJS) - JWT gắn vào connectHeaders
// ========================================
function connectChat() {
  const token = getToken(); // lấy JWT từ localStorage (hàm có sẵn trong auth.js)

  const socket = new SockJS("/ws"); // handshake ban đầu - Backend đã permitAll() cho /ws/**
  stompClient = Stomp.over(socket);
  stompClient.debug = null; // tắt log STOMP ồn ào trong console; bỏ dòng này nếu cần debug

  // connectHeaders: JWT nằm NGAY TRONG frame STOMP CONNECT (không phải HTTP
  // header của request handshake) - StompAuthChannelInterceptor bên Backend
  // đọc đúng header "Authorization" này để xác thực.
  const connectHeaders = { Authorization: "Bearer " + token };

  stompClient.connect(connectHeaders, onConnected, onConnectError);
}

function onConnected() {
  setStatus("Đã kết nối", "text-bg-success");

  // Subscribe vào đúng "phòng chat" của đơn hàng - khớp
  // messagingTemplate.convertAndSend("/topic/order." + orderId, ...) ở Backend
  stompClient.subscribe("/topic/order." + CHAT_ORDER_ID, (message) => {
    appendMessage(JSON.parse(message.body));
  });
}

function onConnectError(error) {
  // Thường do token sai/hết hạn -> StompAuthChannelInterceptor từ chối CONNECT
  setStatus("Mất kết nối / Token không hợp lệ", "text-bg-danger");
  console.error("STOMP connect error:", error);
}

// ========================================
// GỬI TIN NHẮN
// ========================================
function sendMessage() {
  const input = document.getElementById("chatInput");
  const content = input.value.trim();
  if (!content) return;

  if (!stompClient || !stompClient.connected) {
    alert("Chưa kết nối được tới máy chủ chat, vui lòng đợi hoặc tải lại trang.");
    return;
  }

  // Payload chỉ có orderId + content - khớp ChatMessageRequest ở Backend.
  // KHÔNG gửi kèm token/username: Backend đã xác thực Principal lúc CONNECT,
  // mọi frame SEND trong cùng session tự có sẵn Principal đó.
  stompClient.send(
    "/app/chat.send",
    {},
    JSON.stringify({ orderId: Number(CHAT_ORDER_ID), content })
  );

  input.value = "";
}

// ========================================
// KHỞI ĐỘNG TRANG
// ========================================
(function init() {
  const currentUser = requireAuth([]); // chỉ cần đăng nhập, không giới hạn role cụ thể
  if (!currentUser) return;

  document.getElementById("logoutBtn").addEventListener("click", logout);

  if (!CHAT_ORDER_ID) {
    document.getElementById("chatMessages").innerHTML =
      '<p class="text-danger p-2">Thiếu orderId trên URL (ví dụ: /chat?orderId=5).</p>';
    setStatus("Không có đơn hàng", "text-bg-secondary");
    return;
  }

  document.getElementById("chatOrderId").textContent = CHAT_ORDER_ID;
  document.getElementById("chatSendBtn").addEventListener("click", sendMessage);
  document.getElementById("chatInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") sendMessage();
  });

  connectChat();
})();
